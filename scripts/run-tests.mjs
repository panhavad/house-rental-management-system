#!/usr/bin/env node
/**
 * Runs the full verification suite and saves a report inside the project:
 *   - TypeScript type check   (tsc --noEmit)
 *   - ESLint                  (eslint src)
 *   - Unit, integration and security tests (vitest)
 *
 * Writes:
 *   test-reports/TEST_REPORT.md        human-readable report of the latest run
 *   test-reports/vitest-results.json   raw Vitest results
 *   test-reports/history.csv           one line per run (date, commit, totals)
 *
 * Run it every time a feature is added or removed:  npm test
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const reportDir = path.join(root, "test-reports");
mkdirSync(reportDir, { recursive: true });

function run(command, args) {
  const started = Date.now();
  // One command string (not args + shell) so nothing is re-split or re-quoted by the shell.
  const result = spawnSync([command, ...args].join(" "), { cwd: root, encoding: "utf8", shell: true, env: process.env });
  return {
    ok: result.status === 0,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`.trim(),
    seconds: ((Date.now() - started) / 1000).toFixed(1),
  };
}

function git(args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : "";
}

console.log("> Type check...");
const typecheck = run("npx", ["tsc", "--noEmit", "-p", "."]);
console.log(typecheck.ok ? "  passed" : "  FAILED");

console.log("> Lint...");
const lint = run("npx", ["eslint", "src"]);
console.log(lint.ok ? "  passed" : "  FAILED");

console.log("> Tests...");
const jsonFile = path.join(reportDir, "vitest-results.json");
const tests = run("npx", ["vitest", "run", "--reporter=default", "--reporter=json", "--outputFile.json=test-reports/vitest-results.json"]);
console.log(tests.ok ? "  passed" : "  FAILED");

const results = existsSync(jsonFile) ? JSON.parse(readFileSync(jsonFile, "utf8")) : { testResults: [] };
const files = (results.testResults ?? []).map((file) => {
  const assertions = file.assertionResults ?? [];
  return {
    name: path.relative(root, file.name).replace(/\\/g, "/"),
    passed: assertions.filter((a) => a.status === "passed").length,
    failed: assertions.filter((a) => a.status === "failed").length,
    skipped: assertions.filter((a) => a.status !== "passed" && a.status !== "failed").length,
    assertions,
  };
});
const totals = files.reduce(
  (sum, f) => ({ passed: sum.passed + f.passed, failed: sum.failed + f.failed, skipped: sum.skipped + f.skipped }),
  { passed: 0, failed: 0, skipped: 0 }
);

const now = new Date();
const commit = git(["rev-parse", "--short", "HEAD"]) || "unknown";
const dirty = git(["status", "--porcelain"]) ? " (with uncommitted changes)" : "";
const allOk = typecheck.ok && lint.ok && tests.ok && totals.failed === 0;
const mark = (ok) => (ok ? "PASS" : "FAIL");
const lintWarnings = (lint.output.match(/(\d+) warnings?/) ?? [])[1] ?? "0";

const lines = [
  "# Test report",
  "",
  `- **Result:** ${allOk ? "PASS" : "FAIL"}`,
  `- **Date:** ${now.toISOString()}`,
  `- **Commit:** \`${commit}\`${dirty}`,
  `- **Node.js:** ${process.version}`,
  "",
  "## Summary",
  "",
  "| Check | Result | Details | Time (s) |",
  "| --- | --- | --- | --- |",
  `| Type check (\`tsc --noEmit\`) | ${mark(typecheck.ok)} | ${typecheck.ok ? "no errors" : "see below"} | ${typecheck.seconds} |`,
  `| Lint (\`eslint src\`) | ${mark(lint.ok)} | ${lint.ok ? `0 errors, ${lintWarnings} warning(s)` : "see below"} | ${lint.seconds} |`,
  `| Tests (\`vitest\`) | ${mark(tests.ok && totals.failed === 0)} | ${totals.passed} passed, ${totals.failed} failed, ${totals.skipped} skipped | ${tests.seconds} |`,
  "",
  "## Test files",
  "",
  "| File | Passed | Failed |",
  "| --- | --- | --- |",
  ...files.map((f) => `| \`${f.name}\` | ${f.passed} | ${f.failed} |`),
  "",
  "## Test cases",
  "",
];
for (const file of files) {
  lines.push(`### ${file.name}`, "");
  for (const a of file.assertions) {
    lines.push(`- ${a.status === "passed" ? "[pass]" : a.status === "failed" ? "[FAIL]" : "[skip]"} ${a.fullName}`);
  }
  lines.push("");
}
const failures = files.flatMap((f) => f.assertions.filter((a) => a.status === "failed"));
if (failures.length || !typecheck.ok || !lint.ok) {
  lines.push("## Failure details", "");
  if (!typecheck.ok) lines.push("### Type check", "", "```", typecheck.output.slice(0, 8000), "```", "");
  if (!lint.ok) lines.push("### Lint", "", "```", lint.output.slice(0, 8000), "```", "");
  for (const a of failures) lines.push(`### ${a.fullName}`, "", "```", (a.failureMessages ?? []).join("\n").slice(0, 4000), "```", "");
}

writeFileSync(path.join(reportDir, "TEST_REPORT.md"), `${lines.join("\n")}\n`);

const historyFile = path.join(reportDir, "history.csv");
if (!existsSync(historyFile)) writeFileSync(historyFile, "date,commit,result,typecheck,lint,tests_passed,tests_failed\n");
appendFileSync(
  historyFile,
  `${now.toISOString()},${commit}${dirty ? "+dirty" : ""},${allOk ? "PASS" : "FAIL"},${mark(typecheck.ok)},${mark(lint.ok)},${totals.passed},${totals.failed}\n`
);

console.log(`\n${allOk ? "PASS" : "FAIL"}: ${totals.passed} passed, ${totals.failed} failed. Report: test-reports/TEST_REPORT.md`);
process.exit(allOk ? 0 : 1);
