#!/usr/bin/env bun
/// <reference types="bun" />
/**
 * Daily job for the other machines Cameron uses: writes this machine's prompt
 * counts per day to ACTIVITY_COUNTS_DIR, where scripts/build-claude-activity.ts
 * adds them to the chart. Only dates and counts leave the machine.
 */

import { hostname } from "node:os";
import { join } from "node:path";
import { type MachineCounts, readT3 } from "./t3-prompts";

const dir = process.env.ACTIVITY_COUNTS_DIR;
if (!dir)
  throw new Error("Set ACTIVITY_COUNTS_DIR to the shared folder for counts");

const counts: MachineCounts = {
  generatedAt: new Date().toISOString(),
  days: Object.fromEntries([...readT3()].sort()),
};
await Bun.write(join(dir, `${hostname()}.json`), JSON.stringify(counts) + "\n");
