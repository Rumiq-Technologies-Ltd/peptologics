/**
 * Builds the customer items from the orders already in a table, and links every order to its
 * customer (D49, ADR-045, Chat 21). New inquiries do this themselves; this is for the orders that
 * came first. Run with plain Node (it runs TypeScript natively, no build step):
 *
 *   RATE_LIMIT_SALT=<that environment's salt> \
 *   node scripts/backfill-customers.ts --table peptologics-staging            (dry run)
 *   RATE_LIMIT_SALT=... node scripts/backfill-customers.ts --table peptologics-staging --apply
 *
 *   --table <name>   Target table. Required.
 *   --dry-run        The default. Reads and reports; writes nothing.
 *   --apply          Write. Safe to repeat: totals and dates are recomputed from the orders, a
 *                    customer that already exists keeps its tags, notes and version, and an order
 *                    already linked stays linked. Run it again to recalculate every customer.
 *   --allow-prod     Required to target a table whose name contains "prod". The control chat runs
 *                    it on production at release, BEFORE the push to `main`.
 *   --rekey          Instead of the above: move every customer's lookup guard to the key made with
 *                    the CURRENT salt, after `RATE_LIMIT_SALT` was rotated. Needs the previous
 *                    salt in `OLD_RATE_LIMIT_SALT`. Customers and orders are not touched.
 *
 * `RATE_LIMIT_SALT` MUST be the value the app uses for that table's environment (Amplify branch
 * variable, or the local .env.local for the dev table). A different salt would make every customer
 * look new to the app, and the next inquiry from each would create a duplicate.
 *
 * It reads orders with one Scan (no index lists every order): acceptable for a one-off over a
 * small table. Orders whose email is missing or erased are skipped. It prints counts only, never a
 * name, an email, a phone or an address. Uses the AWS default credential chain (AWS_PROFILE).
 * Exit code is 1 if a check fails.
 */

import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";

import { customerEmailKey } from "../src/features/customers/utils/emailKey.ts";
import { normalizeCustomerEmail } from "../src/features/discounts/utils/customerEmail.ts";
import {
  CUSTOMERS_PARTITION,
  ERASED_MARKER,
  buildCustomerItem,
  buildCustomerKeyItem,
  buildCustomerOrderLinkItem,
  customerSortKey,
  keys,
} from "../src/lib/dynamodb/entities.ts";

const AWS_REGION = "us-east-1";
/** Orders per transaction: each adds a link and an order update, so 90 writes at most. */
const ORDERS_PER_TRANSACTION = 45;

type Row = Record<string, unknown>;

function fail(message: string): never {
  console.error(`Error: ${message}`);
  process.exit(2);
}

const { values: args } = parseArgs({
  options: {
    table: { type: "string" },
    "dry-run": { type: "boolean", default: false },
    apply: { type: "boolean", default: false },
    "allow-prod": { type: "boolean", default: false },
    rekey: { type: "boolean", default: false },
  },
  strict: true,
});

const tableName = args.table ?? fail("--table <name> is required.");
if (args.apply && args["dry-run"]) fail("Pass --apply or --dry-run, not both.");
if (/prod/i.test(tableName) && !args["allow-prod"]) {
  fail(`Refusing to target "${tableName}" without --allow-prod.`);
}

const salt =
  process.env.RATE_LIMIT_SALT ?? fail("RATE_LIMIT_SALT is required (that environment's).");
if (salt.length < 16) fail("RATE_LIMIT_SALT looks wrong: it is shorter than 16 characters.");

const apply = args.apply === true;
const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: AWS_REGION }), {
  marshallOptions: { removeUndefinedValues: true },
});

const keyOf = (email: string, withSalt = salt) =>
  customerEmailKey(normalizeCustomerEmail(email), withSalt);

async function queryAll(input: ConstructorParameters<typeof QueryCommand>[0]): Promise<Row[]> {
  const rows: Row[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const page = await client.send(new QueryCommand({ ...input, ExclusiveStartKey: startKey }));
    rows.push(...((page.Items ?? []) as Row[]));
    startKey = page.LastEvaluatedKey;
  } while (startKey);
  return rows;
}

async function scanOrders(): Promise<Row[]> {
  const rows: Row[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const page = await client.send(
      new ScanCommand({
        TableName: tableName,
        FilterExpression: "#e = :order",
        ExpressionAttributeNames: { "#e": "entity" },
        ExpressionAttributeValues: { ":order": "order" },
        ExclusiveStartKey: startKey,
      }),
    );
    rows.push(...((page.Items ?? []) as Row[]));
    startKey = page.LastEvaluatedKey;
  } while (startKey);
  return rows;
}

// --- Re-key mode ---------------------------------------------------------------

async function rekey(): Promise<void> {
  const oldSalt = process.env.OLD_RATE_LIMIT_SALT ?? fail("--rekey needs OLD_RATE_LIMIT_SALT.");
  const customers = await queryAll({
    TableName: tableName,
    IndexName: "GSI1",
    KeyConditionExpression: "GSI1PK = :pk",
    ExpressionAttributeValues: { ":pk": CUSTOMERS_PARTITION },
  });

  console.log(`${apply ? "APPLY" : "DRY RUN"} --rekey on ${tableName}`);
  console.log(`Customers: ${customers.length}`);

  let moved = 0;
  for (const customer of customers) {
    const next = keyOf(String(customer.email ?? ""));
    const previous = keyOf(String(customer.email ?? ""), oldSalt);
    if (next === previous) continue;
    moved += 1;
    if (!apply) continue;

    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: tableName,
              Item: buildCustomerKeyItem(next, String(customer.id), new Date().toISOString()),
            },
          },
          { Delete: { TableName: tableName, Key: keys.customerKey(previous) } },
        ],
      }),
    );
  }

  console.log(`${apply ? "Re-keyed" : "Would re-key"}: ${moved}`);
}

// --- Backfill ------------------------------------------------------------------

interface Group {
  key: string;
  orders: Row[];
}

function groupByCustomer(orders: Row[]): { groups: Group[]; skipped: number } {
  const byKey = new Map<string, Row[]>();
  let skipped = 0;

  for (const order of orders) {
    const email = typeof order.email === "string" ? order.email : "";
    if (!email.includes("@") || email === ERASED_MARKER) {
      skipped += 1;
      continue;
    }
    const key = keyOf(email);
    byKey.set(key, [...(byKey.get(key) ?? []), order]);
  }

  return {
    groups: [...byKey.entries()].map(([key, rows]) => ({
      key,
      orders: rows.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))),
    })),
    skipped,
  };
}

/** Counts only visible orders, like the live write path (D49). */
function totals(orders: Row[]) {
  const visible = orders.filter((order) => typeof order.deleted_at !== "string");
  const completed = visible.filter((order) => order.status === "completed");
  const sum = (rows: Row[]) => rows.reduce((cents, row) => cents + Number(row.total_cents ?? 0), 0);

  return {
    inquiry_count: visible.length,
    inquired_cents: sum(visible),
    completed_count: completed.length,
    completed_cents: sum(completed),
  };
}

async function existingCustomerId(key: string): Promise<string | null> {
  const { Item } = await client.send(
    new GetCommand({ TableName: tableName, Key: keys.customerKey(key), ConsistentRead: true }),
  );
  return typeof Item?.customer_id === "string" ? Item.customer_id : null;
}

async function writeCustomer(group: Group, existingId: string | null): Promise<void> {
  const id = existingId ?? randomUUID();
  const newest = group.orders.at(-1) as Row;
  const now = new Date().toISOString();
  const counted = totals(group.orders);
  const first = String(group.orders[0]?.created_at);
  const last = String(newest.created_at);

  const contact = {
    name: String(newest.customer_name ?? ""),
    email: String(newest.email),
    phone: String(newest.phone ?? ""),
    address: String(newest.address ?? ""),
    apartment: typeof newest.apartment === "string" ? newest.apartment : undefined,
    city: String(newest.city ?? ""),
    state: String(newest.state ?? ""),
    zip_code: String(newest.zip_code ?? ""),
    country: String(newest.country ?? "US"),
  };

  if (existingId === null) {
    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: tableName,
              Item: buildCustomerKeyItem(group.key, id, now),
              ConditionExpression: "attribute_not_exists(PK)",
            },
          },
          {
            Put: {
              TableName: tableName,
              Item: buildCustomerItem({
                id,
                ...contact,
                first_inquiry_at: first,
                last_inquiry_at: last,
                ...counted,
                created_at: now,
                updated_at: now,
              }),
              ConditionExpression: "attribute_not_exists(PK)",
            },
          },
        ],
      }),
    );
  } else {
    // Totals and dates are recomputed; tags, notes and version stay as staff left them.
    await client.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: tableName,
              Key: keys.customer(id),
              UpdateExpression:
                "SET #n = :n, email = :e, phone = :p, address = :a, city = :c, #st = :st, zip_code = :z, country = :co, first_inquiry_at = :fi, last_inquiry_at = :li, inquiry_count = :ic, inquired_cents = :iq, completed_count = :cc, completed_cents = :cq, GSI1PK = :gp, GSI1SK = :gs, updated_at = :u",
              ConditionExpression: "attribute_exists(PK)",
              ExpressionAttributeNames: { "#n": "name", "#st": "state" },
              ExpressionAttributeValues: {
                ":n": contact.name,
                ":e": contact.email,
                ":p": contact.phone,
                ":a": contact.address,
                ":c": contact.city,
                ":st": contact.state,
                ":z": contact.zip_code,
                ":co": contact.country,
                ":fi": first,
                ":li": last,
                ":ic": counted.inquiry_count,
                ":iq": counted.inquired_cents,
                ":cc": counted.completed_count,
                ":cq": counted.completed_cents,
                ":gp": CUSTOMERS_PARTITION,
                ":gs": customerSortKey(last, id),
                ":u": now,
              },
            },
          },
        ],
      }),
    );
  }

  for (let index = 0; index < group.orders.length; index += ORDERS_PER_TRANSACTION) {
    const chunk = group.orders.slice(index, index + ORDERS_PER_TRANSACTION);
    await client.send(
      new TransactWriteCommand({
        TransactItems: chunk.flatMap((order) => [
          {
            Put: {
              TableName: tableName,
              Item: buildCustomerOrderLinkItem({
                customer_id: id,
                order_id: String(order.id),
                order_number: String(order.order_number),
                created_at: String(order.created_at),
                status: String(order.status ?? "new"),
                total_cents: Number(order.total_cents ?? 0),
                hidden: typeof order.deleted_at === "string",
              }),
            },
          },
          {
            Update: {
              TableName: tableName,
              Key: { PK: String(order.PK), SK: String(order.SK) },
              UpdateExpression: "SET customer_id = :id",
              ConditionExpression:
                "#e = :order AND (attribute_not_exists(customer_id) OR customer_id = :id)",
              ExpressionAttributeNames: { "#e": "entity" },
              ExpressionAttributeValues: { ":id": id, ":order": "order" },
            },
          },
        ]),
      }),
    );
  }
}

async function backfill(): Promise<void> {
  const orders = await scanOrders();
  const { groups, skipped } = groupByCustomer(orders);

  let existing = 0;
  let toLink = 0;
  const known = new Map<string, string | null>();
  for (const group of groups) {
    const id = await existingCustomerId(group.key);
    known.set(group.key, id);
    if (id) existing += 1;
    toLink += group.orders.filter((order) => order.customer_id === undefined).length;
  }

  const hidden = orders.filter((order) => typeof order.deleted_at === "string").length;
  console.log(`${apply ? "APPLY" : "DRY RUN"} on ${tableName}`);
  console.log(`Orders: ${orders.length} (hidden ${hidden}, skipped without an email ${skipped})`);
  console.log(`Distinct customers (one per email, +tag ignored): ${groups.length}`);
  console.log(`Customers to create: ${groups.length - existing}; already there: ${existing}`);
  console.log(`Orders still to link: ${toLink}`);

  if (!apply) return;

  for (const group of groups) await writeCustomer(group, known.get(group.key) ?? null);

  const customers = await queryAll({
    TableName: tableName,
    IndexName: "GSI1",
    KeyConditionExpression: "GSI1PK = :pk",
    ExpressionAttributeValues: { ":pk": CUSTOMERS_PARTITION },
  });
  const count = customers.length;

  const after = await scanOrders();
  const distinct = groupByCustomer(after).groups.length;
  const unlinked = after.filter(
    (order) => order.customer_id === undefined && String(order.email ?? "").includes("@"),
  ).length;

  console.log(`Customers in the table: ${count}; distinct emails in orders: ${distinct}`);
  console.log(`Orders still without a customer: ${unlinked}`);
  if (count < distinct || unlinked > 0) process.exit(1);
}

if (args.rekey) await rekey();
else await backfill();
