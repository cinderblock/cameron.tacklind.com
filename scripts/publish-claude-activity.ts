#!/usr/bin/env bun
/// <reference types="bun" />
/**
 * Daily job: refreshes the activity counts, then commits and pushes only that
 * file, which deploys the site. Shows a Windows notification if anything fails.
 *
 * Run it from a clone used for nothing else: it discards local changes there.
 * Set ACTIVITY_COUNTS_DIR in that clone's .env.
 */

import { appendFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const LOG = join(ROOT, "..", "publish-activity.log");
const DATA = "app/data/claude-activity.json";
const CHECKS_TIMEOUT_MINUTES = 20;

function log(text: string): void {
  console.log(text);
  appendFileSync(LOG, `${new Date().toISOString()} ${text}\n`);
}

function run(...cmd: string[]): string {
  // A long timeout, for when other work has the machine starved.
  const { exitCode, stdout, stderr } = Bun.spawnSync(cmd, {
    cwd: ROOT,
    timeout: 600_000,
  });
  if (exitCode !== 0) {
    const output = stderr.toString().trim() || `exit ${exitCode}`;
    // Bun prints the source around an uncaught error first.
    const reason = output.match(/^error: (.*)$/m)?.[1] ?? output;
    throw new Error(`${cmd.slice(0, 3).join(" ")} failed: ${reason}`);
  }
  return stdout.toString().trim();
}

type Check = { name: string; status: string; conclusion: string | null };

async function waitForChecks(sha: string): Promise<void> {
  const deadline = Date.now() + CHECKS_TIMEOUT_MINUTES * 60_000;
  while (Date.now() < deadline) {
    await Bun.sleep(30_000);
    const checks = JSON.parse(
      run(
        "gh",
        "api",
        `repos/{owner}/{repo}/commits/${sha}/check-runs`,
        "--jq",
        "[.check_runs[] | {name, status, conclusion}]",
      ),
    ) as Check[];
    if (checks.length === 0 || checks.some((c) => c.status !== "completed"))
      continue;
    const failed = checks.filter(
      (c) => !["success", "neutral", "skipped"].includes(c.conclusion ?? ""),
    );
    if (failed.length > 0)
      throw new Error(`Deploy failed: ${failed.map((c) => c.name).join(", ")}`);
    return;
  }
  throw new Error(
    `Deploy not finished after ${CHECKS_TIMEOUT_MINUTES} minutes`,
  );
}

function notify(message: string): void {
  const script = `
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
    $xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent('ToastText02')
    $text = $xml.GetElementsByTagName('text')
    $text.Item(0).AppendChild($xml.CreateTextNode('Website activity chart not updated')) | Out-Null
    $text.Item(1).AppendChild($xml.CreateTextNode($env:MESSAGE)) | Out-Null
    $app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))`;
  // Windows PowerShell: version 7 can't load these notification types.
  const { exitCode, stderr } = Bun.spawnSync(
    ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
    {
      env: { ...process.env, MESSAGE: message.slice(0, 200) },
    },
  );
  if (exitCode !== 0) log(`Notification failed: ${stderr.toString().trim()}`);
}

try {
  run("git", "fetch", "origin", "master");
  run("git", "switch", "--discard-changes", "--detach", "origin/master");
  log(run("bun", "scripts/build-claude-activity.ts"));
  run("git", "commit", "-m", "Refresh AI activity counts", "--", DATA);
  run("git", "push", "origin", "HEAD:master");
  const sha = run("git", "rev-parse", "HEAD");
  log(`Pushed ${sha}`);
  await waitForChecks(sha);
  log("Deployed");
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  log(`FAILED: ${message}`);
  notify(message);
  process.exit(1);
}
