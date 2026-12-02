/**
 * Copies the seven discount codes that used to live in the code into a table as discount items,
 * so staff manage them at /admin/discounts (D48, ADR-044, Chat 20).
 *
 * Run with plain Node (it runs TypeScript natively, no build step):
 *
 *   node scripts/seed-discounts.ts --table peptologics-dev             (dry run)
 *   node scripts/seed-discounts.ts --table peptologics-dev --apply
 *
 *   --table <name>   Target table. Required.
 *   --dry-run        The default. Reads and reports; writes nothing.
 *   --apply          Write. Safe to repeat: a code already present is skipped, never overwritten.
 *   --allow-prod     Required to target a table whose name contains "prod". The control chat runs
 *                    it on production at release, BEFORE the push to `main`.
 *
 * Each code is one transaction: the discount item and its code guard, both written only if absent,
 * so a repeat run changes nothing and a discount that staff already edited is never touched. It
 * reads only the two keys it is about to write (never a Scan), prints codes and counts only, and
 * uses the AWS default credential chain (AWS_PROFILE). Exit code is 1 if a check fails.
 */

import { parseArgs } from "node:util";

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";

import {
  LEGACY_DISCOUNTS,
  buildLegacyDiscountItems,
} from "../src/features/discounts/seed/legacyDiscounts.ts";
import { keys } from "../src/lib/dynamodb/entities.ts";

const AWS_REGION = "us-east-1";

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
  },
  strict: true,
});

const tableName = args.table ?? fail("--table <name> is required.");
if (args.apply && args["dry-run"]) fail("Pass --apply or --dry-run, not both.");
if (/prod/i.test(tableName) && !args["allow-prod"]) {
  fail(`Refusing to target "${tableName}" without --allow-prod.`);
}

const apply = args.apply === true;

const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: AWS_REGION }), {
  marshallOptions: { removeUndefinedValues: true },
});

async function exists(key: { PK: string; SK: string }): Promise<boolean> {
  const { Item } = await client.send(
    new GetCommand({ TableName: tableName, Key: key, ConsistentRead: true }),
  );
  return Item !== undefined;
}

console.log(`${apply ? "APPLY" : "DRY RUN"} on ${tableName}`);

const createdAt = new Date().toISOString();
let written = 0;
let skipped = 0;

for (const legacy of LEGACY_DISCOUNTS) {
  const present =
    (await exists(keys.discountCode(legacy.code))) || (await exists(keys.discount(legacy.id)));

  if (present) {
    skipped += 1;
    console.log(`Skip ${legacy.code}: already present.`);
    continue;
  }

  if (!apply) {
    console.log(`Would add ${legacy.code} (${legacy.percent}% off the whole order).`);
    continue;
  }

  const { discount, guard } = buildLegacyDiscountItems(legacy, createdAt);

  await client.send(
    new TransactWriteCommand({
      TransactItems: [discount, guard].map((item) => ({
        Put: {
          TableName: tableName,
          Item: item,
          ConditionExpression: "attribute_not_exists(PK)",
        },
      })),
    }),
  );
  written += 1;
  console.log(`Added ${legacy.code}.`);
}

if (apply) {
  let missing = 0;
  for (const legacy of LEGACY_DISCOUNTS) {
    if (!(await exists(keys.discountCode(legacy.code)))) missing += 1;
  }
  console.log(`Added: ${written}; skipped: ${skipped}; codes still missing: ${missing}`);
  if (missing > 0) process.exit(1);
} else {
  console.log(`Would add: ${LEGACY_DISCOUNTS.length - skipped}; already present: ${skipped}`);
}
