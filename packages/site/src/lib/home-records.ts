import type { RecordRow } from "../components/Record.astro";
import core from "../data/core.json";

/** When each call in the record happened. Examples: the run took a second. */
const TIMES = ["15:15:02", "15:15:03", "15:15:04", "15:15:07"];

/**
 * What the config in "How a call is decided" produces, call by call. Not typed
 * here: scripts/core-data.py serves that config with the release named in
 * core.json and stores each verdict it gave. Only the times are examples.
 */
export const PATH_RECORD: RecordRow[] = core.path.map((row, i) => ({
  time: TIMES[i],
  verdict: row.verdict as RecordRow["verdict"],
  call: row.call,
  reason: row.reason,
}));
