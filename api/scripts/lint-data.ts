/**
 * pnpm lint:data: schema check plus the rules a schema cannot express.
 * Errors fail the run; stale or unverified facts are warnings (the loader drops them).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { buildDataset, dataDir, readRaw, type RawFact } from "../src/data";

const dir = dataDir();
const today = new Date(process.env.LINT_TODAY ?? Date.now());
const errors: string[] = [];
const warnings: string[] = [];
const json = (name: string) =>
  JSON.parse(readFileSync(path.join(dir, name), "utf8"));

// 1. JSON Schema.
const AjvClass =
  (Ajv2020 as unknown as { default?: typeof Ajv2020 }).default ?? Ajv2020;
const ajv = new AjvClass({ allErrors: true, strict: false });
(addFormats as unknown as (a: unknown) => void)(ajv);
ajv.addSchema(json("schema/fact.schema.json"));
for (const [file, schema] of [
  ["sportsbooks.json", "schema/sportsbooks.schema.json"],
  ["events.json", "schema/events.schema.json"],
] as const) {
  const validate = ajv.compile(json(schema));
  if (!validate(json(file)))
    for (const e of validate.errors ?? [])
      errors.push(`${file}${e.instancePath}: ${e.message}`);
}

const { sportsbooks, events } = readRaw(dir);

// 2. Facts: shape that the schema allows but the loader would drop.
function walk(
  node: unknown,
  where: string,
  visit: (fact: RawFact, where: string) => void,
) {
  if (!node || typeof node !== "object") return;
  const o = node as Record<string, unknown>;
  if ("value" in o && "checked" in o && "source" in o)
    return visit(o as RawFact, where);
  for (const [k, v] of Object.entries(o)) walk(v, `${where}.${k}`, visit);
}
walk(sportsbooks, "sportsbooks", (fact, where) => {
  if (fact.value !== null && !fact.source)
    errors.push(`${where}: value without source URL`);
});
walk(events, "events", (fact, where) => {
  if (fact.value !== null && !fact.source)
    errors.push(`${where}: value without source URL`);
});

// 3. Identity rules.
const ids = new Set<string>();
for (const op of [...sportsbooks.operators, ...sportsbooks.not_listed]) {
  if (ids.has(op.operator_id))
    errors.push(`duplicate operator_id ${op.operator_id}`);
  ids.add(op.operator_id);
}
const eventIds = new Set<string>();
for (const ev of events.events) {
  if (eventIds.has(ev.event_id))
    errors.push(`duplicate event_id ${ev.event_id}`);
  eventIds.add(ev.event_id);
}

// 4. Offshore brands never in the GB operator list.
const offshorePath = path.join(dir, "..", "docs", "sources", "offshore.json");
let offshore: string[] = [];
try {
  offshore = (
    JSON.parse(readFileSync(offshorePath, "utf8")) as { operator: string }[]
  ).map((o) => o.operator.toLowerCase());
} catch {
  warnings.push("docs/sources/offshore.json not found: offshore check skipped");
}
for (const op of sportsbooks.operators) {
  const names = [op.name, ...op.aliases].map((n) => n.toLowerCase());
  const hit = offshore.find((o) =>
    names.some((n) => n === o || n.includes(`${o}.`)),
  );
  if (hit)
    errors.push(
      `offshore brand ${hit} in operators (${op.operator_id}); move to not_listed`,
    );
  const status = op.licences.GB?.status.value;
  if (status && status !== "active")
    errors.push(`${op.operator_id}: GB status ${status}; move to not_listed`);
}

// 5. Copy rules in user facing strings: no dashes as punctuation.
const DASH = /[—–]/u;
for (const [file, raw] of [
  [
    "sportsbooks.json",
    readFileSync(path.join(dir, "sportsbooks.json"), "utf8"),
  ],
  ["events.json", readFileSync(path.join(dir, "events.json"), "utf8")],
] as const) {
  raw.split("\n").forEach((line, i) => {
    if (DASH.test(line)) errors.push(`${file}:${i + 1}: em or en dash`);
  });
}

// 6. What the loader drops today (warnings).
const data = buildDataset(sportsbooks, events, today);
for (const d of data.dropped) warnings.push(`dropped ${d.path}: ${d.why}`);
if (data.gbOperators.length < 8)
  errors.push(
    `only ${data.gbOperators.length} GB operators survive the loader (need 8+)`,
  );

for (const w of warnings) console.log(`warn  ${w}`);
for (const e of errors) console.log(`ERROR ${e}`);
console.log(
  `lint:data ${errors.length ? "FAILED" : "ok"}: ${data.gbOperators.length} GB operators, ${data.events.length} events, ${data.dropped.length} facts dropped, data_checked ${data.data_checked}`,
);
process.exit(errors.length ? 1 : 0);
