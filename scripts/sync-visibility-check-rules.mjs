import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const sourcePath = new URL("assets/js/visibility-check-results.mjs", root);
const scriptPath = new URL("automation/visibility-check-access/Code.gs", root);
const source = readFileSync(sourcePath, "utf8");
const script = readFileSync(scriptPath, "utf8");
const begin = "// BEGIN GENERATED RESULT RULES";
const end = "// END GENERATED RESULT RULES";
const start = script.indexOf(begin);
const finish = script.indexOf(end);
if (start < 0 || finish < start || script.indexOf(begin, start + 1) >= 0) {
  throw new Error("Expected one generated-rule section in Code.gs");
}
const rules = source.replaceAll(/^export /gm, "").trimEnd();
const next = script.slice(0, start + begin.length) +
  "\n// Generated from assets/js/visibility-check-results.mjs. Do not edit here.\n" +
  rules + "\n" + script.slice(finish);
if (process.argv.includes("--check")) {
  if (script !== next) throw new Error("Code.gs result rules are out of sync");
} else {
  writeFileSync(scriptPath, next);
}
