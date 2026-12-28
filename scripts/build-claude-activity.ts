#!/usr/bin/env bun
/// <reference types="bun" />
/**
 * Refreshes app/data/claude-activity.json: a GitHub-style 53-week grid of
 * Claude prompts Cameron typed, per local day.
 *
 * Counts come from T3 Code's database. Each day keeps the higher of that and
 * the count already in the file, so days from before T3 Code, and prompts in
 * threads deleted since, stay counted.
 *
 * Runs locally, daily through scripts/publish-claude-activity.ts. Site builds
 * use the committed JSON.
 */

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const T3_DB = process.env.T3_STATE_DB ?? join(homedir(), ".t3", "userdata", "statev2.sqlite");
const OUTPUT = join(import.meta.dir, "..", "app", "data", "claude-activity.json");
const WEEKS = 53;

type Cell = { date: string; count: number; future?: boolean };
type DayCounts = Map<string, number>;

function toLocalDateKey(d: Date): string {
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
function readT3(): DayCounts {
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
  return counts;
}

type Activity = { today: string; firstDate: string; cells: Cell[] };

async function main(): Promise<void> {
  const previous = (await Bun.file(OUTPUT).json()) as Activity;
  const t3 = readT3();
  const t3Start = [...t3.keys()].sort()[0];
  if (!t3Start) throw new Error("T3 Code's database has no Claude prompts");

  // A big drop means the database changed shape, not that threads were deleted.
  const known = previous.cells.filter((c) => c.date >= t3Start && c.date < previous.today);
  const before = known.reduce((a, c) => a + c.count, 0);
  const now = known.reduce((a, c) => a + (t3.get(c.date) ?? 0), 0);
  if (now < before * 0.9) throw new Error(`T3 Code now has ${now} prompts for days that had ${before}`);

  const perDay: DayCounts = new Map(t3);
  for (const { date, count } of previous.cells) {
    if (count > 0) perDay.set(date, Math.max(count, t3.get(date) ?? 0));
  }
  const firstDate = [previous.firstDate, ...perDay.keys()].sort()[0];

  // Grid ends on this Saturday and starts on the Sunday 53 weeks earlier.
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(today);
  end.setDate(end.getDate() + (6 - today.getDay()));
  const start = new Date(end);
  start.setDate(start.getDate() - (WEEKS * 7 - 1));

  const todayKey = toLocalDateKey(today);
  const cells: Cell[] = [];
  let maxDaily = 0;
  let activeDays = 0;
  let streak = 0;
  let longestStreak = 0;

  const cursor = new Date(start);
  for (let i = 0; i < WEEKS * 7; i++) {
    const key = toLocalDateKey(cursor);
    if (key > todayKey) {
      cells.push({ date: key, count: 0, future: true });
    } else {
      const count = perDay.get(key) ?? 0;
      cells.push({ date: key, count });
      maxDaily = Math.max(maxDaily, count);
      if (count > 0) {
        activeDays++;
        streak++;
        longestStreak = Math.max(longestStreak, streak);
      } else {
        streak = 0;
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  const windowPrompts = cells.reduce((a, c) => a + c.count, 0);

  const out = {
    generatedAt: new Date().toISOString(),
    weeks: WEEKS,
    startDate: cells[0].date,
    endDate: cells[cells.length - 1].date,
    today: todayKey,
    firstDate,
    windowPrompts,
    maxDaily,
    activeDays,
    longestStreak,
    cells,
  };

  await Bun.write(OUTPUT, JSON.stringify(out) + "\n");
  console.log(
    `${out.startDate} to ${out.endDate}: ${windowPrompts.toLocaleString("en-US")} prompts, ${activeDays} active days, max ${maxDaily}/day, longest streak ${longestStreak}.`,
  );
}

await main();
