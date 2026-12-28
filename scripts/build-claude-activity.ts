#!/usr/bin/env bun
/// <reference types="bun" />
/**
 * Refreshes app/data/claude-activity.json: a GitHub-style 53-week grid of
 * Claude prompts Cameron typed, per local day.
 *
 * Counts come from this machine's T3 Code database, plus the files other
 * machines leave in ACTIVITY_COUNTS_DIR (scripts/export-claude-counts.ts). Each
 * day keeps the higher of that sum and the count already in the file, so days
 * from before T3 Code, and prompts in threads deleted since, stay counted.
 *
 * Runs locally, daily through scripts/publish-claude-activity.ts. Site builds
 * use the committed JSON.
 */

import { readdirSync } from "node:fs";
import { join } from "node:path";
import {
  type DayCounts,
  type MachineCounts,
  readT3,
  toLocalDateKey,
} from "./t3-prompts";

const OUTPUT = join(
  import.meta.dir,
  "..",
  "app",
  "data",
  "claude-activity.json",
);
const WEEKS = 53;

type Cell = { date: string; count: number; future?: boolean };
type Activity = { today: string; firstDate: string; cells: Cell[] };

// Null when the folder can't be reached, such as away from home. The next run
// that reaches it catches up, since each file holds that machine's whole history.
function listOtherMachines(dir: string): string[] | null {
  try {
    return readdirSync(dir).filter((name) => name.endsWith(".json"));
  } catch (error) {
    console.log(
      `Only this machine's prompts counted: ${error instanceof Error ? error.message : error}`,
    );
    return null;
  }
}

async function main(): Promise<void> {
  const dir = process.env.ACTIVITY_COUNTS_DIR;
  if (!dir)
    throw new Error(
      "Set ACTIVITY_COUNTS_DIR to the folder with other machines' counts",
    );

  const previous = (await Bun.file(OUTPUT).json()) as Activity;
  const typed = readT3();
  const t3Start = [...typed.keys()].sort()[0];

  const files = listOtherMachines(dir);
  for (const name of files ?? []) {
    const { generatedAt, days } = (await Bun.file(
      join(dir, name),
    ).json()) as MachineCounts;
    for (const [date, count] of Object.entries(days))
      typed.set(date, (typed.get(date) ?? 0) + count);
    console.log(`Added another machine's counts from ${generatedAt}`);
  }

  // A big drop means a database changed shape, not that threads were deleted.
  // Without the other machines' counts, a drop is expected.
  if (files?.length) {
    const known = previous.cells.filter(
      (c) => c.date >= t3Start && c.date < previous.today,
    );
    const before = known.reduce((a, c) => a + c.count, 0);
    const now = known.reduce((a, c) => a + (typed.get(c.date) ?? 0), 0);
    if (now < before * 0.9)
      throw new Error(
        `T3 Code now has ${now} prompts for days that had ${before}`,
      );
  }

  const perDay: DayCounts = new Map(typed);
  for (const { date, count } of previous.cells) {
    if (count > 0) perDay.set(date, Math.max(count, typed.get(date) ?? 0));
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
