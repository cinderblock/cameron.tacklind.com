/// <reference types="bun" />
/**
 * Claude prompts Cameron typed on this machine, per local day, from T3 Code's
 * database.
 */

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const T3_DB =
  process.env.T3_STATE_DB ??
  join(homedir(), ".t3", "userdata", "statev2.sqlite");

export type DayCounts = Map<string, number>;
/** The file each other machine leaves in ACTIVITY_COUNTS_DIR. */
export type MachineCounts = {
  generatedAt: string;
  days: Record<string, number>;
};

export function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function bump(map: DayCounts, d: Date): void {
  if (Number.isNaN(d.getTime())) return;
  const key = toLocalDateKey(d);
  map.set(key, (map.get(key) ?? 0) + 1);
}

// Prompts typed by the user (not agent-created) in Claude-provider threads.
export function readT3(): DayCounts {
  const counts: DayCounts = new Map();
  if (!existsSync(T3_DB)) throw new Error(`No T3 Code database at ${T3_DB}`);
  const db = new Database(T3_DB, { readonly: true });
  try {
    const rows = db
      .query(
        `SELECT m.created_at AS ts
         FROM orchestration_v2_projection_messages m
         JOIN orchestration_v2_projection_threads t ON t.thread_id = m.thread_id
         LEFT JOIN orchestration_v2_projection_runs r ON r.run_id = m.run_id
         WHERE m.role = 'user'
           AND json_extract(m.payload_json, '$.createdBy') = 'user'
           AND coalesce(r.provider, t.default_provider, '') LIKE 'claude%'`,
      )
      .all() as { ts: string }[];
    for (const { ts } of rows) bump(counts, new Date(ts));
  } finally {
    db.close();
  }
  if (counts.size === 0)
    throw new Error("T3 Code's database has no Claude prompts");
  return counts;
}
