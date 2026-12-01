/**
 * Copies every certificate in `src/features/coa/constants/coaReports.ts` into DynamoDB as lab-report
 * items, so `/lab-testing` and `/admin/lab-reports` read them there (D42, Chat 15). Run with plain
 * Node (it runs TypeScript natively, no build step):
 *
 *   node scripts/seed-coa-reports.ts --table peptologics-staging            (dry run)
 *   node scripts/seed-coa-reports.ts --table peptologics-staging --apply
 *
 *   --table <name>   Target table. Required.
 *   --dry-run        The default. Reads and reports; writes nothing.
 *   --apply          Write. Safe to repeat: a report that already exists is skipped.
 *   --allow-prod     Required to target a table whose name contains "prod" (Stage 4 only).
 *
 * Values are copied unchanged (codes as written, files as their `/coa/...` paths), and each product
 * is found by its slug with a Query on GSI2: nothing is scanned. A slug with no product in the table
 * is reported and skipped. A report is skipped when its id exists, or when the product already has
 * the same lab code (so a report added by hand first is never duplicated). Report ids are derived
 * from the slug, so a repeat finds the same keys. Uses the AWS default credential chain
 * (AWS_PROFILE). It prints slugs, lab names and codes: no personal data.
 *
 * Exit code is 1 if any slug is missing or any write fails.
 */

import { parseArgs } from "node:util";

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

import { COA_ENTRIES } from "../src/features/coa/constants/coaReports.ts";
import { buildCoaSeedPlan } from "../src/features/coa/services/coaSeed.ts";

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

/** The product with this slug, by Query on GSI2. Null when the table has none. */
async function findProductId(slug: string): Promise<string | null> {
  const page = await client.send(
    new QueryCommand({
      TableName: tableName,
      IndexName: "GSI2",
      KeyConditionExpression: "GSI2PK = :pk",
      ExpressionAttributeValues: { ":pk": `SLUG#${slug}` },
    }),
  );
  const product = (page.Items ?? []).find((item) => item.entity === "product");
  return typeof product?.id === "string" ? product.id : null;
}

/** `<lab>|<code>` of every lab report a product already has. */
async function existingCodes(productId: string): Promise<{ ids: Set<string>; codes: Set<string> }> {
  const page = await client.send(
    new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
      ExpressionAttributeValues: { ":pk": `PRODUCT#${productId}`, ":sk": "COA#" },
    }),
  );
  const items = page.Items ?? [];
  return {
    ids: new Set(items.map((item) => String(item.id))),
    codes: new Set(
      items.flatMap((item) =>
        item.lab_id && item.report_code ? [`${item.lab_id}|${item.report_code}`] : [],
      ),
    ),
  };
}

const productIds = new Map<string, string>();
for (const slug of Object.keys(COA_ENTRIES)) {
  const id = await findProductId(slug);
  if (id) productIds.set(slug, id);
}

const plan = buildCoaSeedPlan(COA_ENTRIES, productIds, new Date());
console.log(`${apply ? "APPLY" : "DRY RUN"} on ${tableName}`);
console.log(
  `Entries: ${Object.keys(COA_ENTRIES).length}; reports to consider: ${plan.reports.length}`,
);

let written = 0;
let skipped = 0;
let failed = 0;
const existingByProduct = new Map<string, Awaited<ReturnType<typeof existingCodes>>>();

for (const report of plan.reports) {
  const productId = productIds.get(report.slug) as string;
  const existing = existingByProduct.get(productId) ?? (await existingCodes(productId));
  existingByProduct.set(productId, existing);

  const label = `${report.slug}: ${report.labId ?? "other company"} ${report.reportCode ?? "(no code)"}`;
  const code = report.labId && report.reportCode ? `${report.labId}|${report.reportCode}` : null;

  if (existing.ids.has(report.reportId) || (code && existing.codes.has(code))) {
    skipped += 1;
    console.log(`Skip (exists)  ${label}`);
    continue;
  }

  if (!apply) {
    console.log(`Would add      ${label}`);
    continue;
  }

  try {
    await client.send(
      new PutCommand({
        TableName: tableName,
        Item: report.item,
        ConditionExpression: "attribute_not_exists(PK)",
      }),
    );
    written += 1;
    console.log(`Added          ${label}`);
  } catch (error) {
    failed += 1;
    console.error(`Failed         ${label}: ${error instanceof Error ? error.name : "unknown"}`);
  }
}

for (const slug of plan.missingSlugs) console.error(`No product with slug "${slug}": skipped.`);

console.log(
  `${apply ? `Added: ${written}; ` : ""}skipped (already there): ${skipped}; products missing: ${plan.missingSlugs.length}${failed ? `; failed: ${failed}` : ""}`,
);
if (plan.missingSlugs.length > 0 || failed > 0) process.exit(1);
