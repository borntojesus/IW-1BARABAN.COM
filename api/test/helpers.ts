import { loadDataset } from "../src/data";

/** Tests pin the date so fact ages do not drift; `pnpm eval` uses the real date. */
export const TODAY = new Date("2026-12-12T12:00:00Z");
export const data = loadDataset(TODAY);
