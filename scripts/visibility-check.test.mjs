import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  areas,
  steps,
  buildResult,
} from "../assets/js/visibility-check-results.mjs";

const all = (status) => Object.fromEntries(areas.map(({ id }) => [id, status]));
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("ten questions cover four steps and each supported answer is specific", () => {
  assert.equal(areas.length, 10);
  assert.deepEqual(
    steps.map(({ title }) => title),
    [
      "Visibility",
      "Working practices",
      "Evidence and value",
      "Management action",
    ],
  );
  assert.deepEqual(
    areas.map(({ step }) => step),
    [0, 0, 0, 1, 1, 1, 2, 2, 2, 3],
  );
  assert.equal(new Set(areas.map(({ id }) => id)).size, 10);
  for (const area of areas) {
    assert.equal(area.options.length, 3);
    assert.equal(new Set(area.options).size, 3);
    assert.ok(area.action && area.capability);
  }
  assert.deepEqual(
    areas.filter(({ na }) => na).map(({ id }) => id),
    ["consistency", "outcomes", "evidence", "capacity"],
  );
});

test("missing, invalid and inapplicable not-applicable answers are rejected", () => {
  assert.throws(
    () => buildResult({ tools: "visible" }),
    /Complete each question/,
  );
  assert.throws(
    () => buildResult({ ...all("visible"), review: "high-risk" }),
    /Complete each question/,
  );
  assert.throws(
    () => buildResult({ ...all("visible"), tools: "na" }),
    /Complete each question/,
  );
});

test("all-positive answers produce maintenance actions without invented gaps", () => {
  const result = buildResult(all("visible"));
  assert.equal(result.summary.length, 10);
  assert.deepEqual(result.priorities, []);
  assert.match(result.headline, /can describe/);
  assert.match(result.actions[0].text, /Review recent work examples/);
  assert.match(result.actions[1].text, /Test one opportunity/);
  assert.equal(Object.hasOwn(result, "score"), false);
});

test("all-unclear answers show only actual unclear conditions", () => {
  const result = buildResult(all("unclear"));
  assert.equal(result.summary.length, 10);
  assert.equal(result.priorities.length, 3);
  assert.deepEqual(
    result.priorities.map(({ id }) => id),
    ["information", "review", "evidence"],
  );
  assert.ok(result.summary.every(({ status }) => status === "unclear"));
});

test("material gaps cannot be hidden by positive answers or another weak area", () => {
  for (const id of ["information", "review", "evidence"]) {
    const result = buildResult({ ...all("visible"), [id]: "unclear" });
    assert.equal(result.priorities[0].id, id);
    assert.ok(result.priorities.every(({ id: findingId }) => findingId === id));
    assert.match(
      result.headline,
      new RegExp(result.priorities[0].title.split(":")[0], "i"),
    );
  }
});

test("not-applicable answers are visible in summary and never penalised", () => {
  const answers = {
    ...all("visible"),
    consistency: "na",
    outcomes: "na",
    evidence: "na",
    capacity: "na",
  };
  const result = buildResult(answers);
  assert.equal(result.priorities.length, 0);
  assert.equal(
    result.summary.filter(({ status }) => status === "na").length,
    4,
  );
  for (const area of result.summary.filter(({ status }) => status === "na")) {
    assert.match(area.detail, /no |not /i);
  }
});

test("contradictory patterns are reported as answered, without inferred weaknesses", () => {
  const result = buildResult({
    ...all("visible"),
    tools: "unclear",
    tasks: "visible",
    managers: "visible",
    evidence: "na",
  });
  assert.deepEqual(
    result.priorities.map(({ id }) => id),
    ["tools"],
  );
  assert.equal(
    result.summary.find(({ id }) => id === "tasks").status,
    "visible",
  );
  assert.equal(result.summary.find(({ id }) => id === "evidence").status, "na");
  assert.doesNotMatch(result.headline, /evidence|task/i);
});

test("every supported result combination is grounded in its answers", () => {
  const choices = areas.map(({ na }) =>
    na
      ? ["visible", "partial", "unclear", "na"]
      : ["visible", "partial", "unclear"],
  );
  const answers = {};
  let checked = 0;
  function visit(index) {
    if (index === areas.length) {
      const result = buildResult(answers);
      assert.equal(result.summary.length, 10);
      assert.ok(result.priorities.length <= 3);
      assert.equal(
        new Set(result.priorities.map(({ id }) => id)).size,
        result.priorities.length,
      );
      for (const item of result.summary) {
        const area = areas.find(({ id }) => id === item.id);
        assert.equal(item.status, answers[item.id]);
        assert.equal(
          item.detail,
          item.status === "na"
            ? area.na
            : area.options[
                ["visible", "partial", "unclear"].indexOf(item.status)
              ],
        );
      }
      for (const finding of result.priorities) {
        assert.ok(["partial", "unclear"].includes(answers[finding.id]));
        assert.ok(finding.action && finding.capability);
      }
      if (
        ["information", "review", "evidence"].some((id) =>
          ["partial", "unclear"].includes(answers[id]),
        )
      ) {
        assert.ok(
          result.priorities.some(({ id }) =>
            ["information", "review", "evidence"].includes(id),
          ),
        );
      }
      checked++;
      return;
    }
    for (const value of choices[index]) {
      answers[areas[index].id] = value;
      visit(index + 1);
    }
  }
  visit(0);
  assert.equal(checked, 186624);
});

test("public route, private routes, print and enquiry journey remain wired", () => {
  const landing = read("../workplace-ai-visibility-check/index.html");
  const sitemap = read("../sitemap.xml");
  assert.match(
    landing,
    /rel="canonical"\s+href="https:\/\/waia.co.uk\/workplace-ai-visibility-check\/"/,
  );
  assert.match(
    sitemap,
    /https:\/\/waia.co.uk\/workplace-ai-visibility-check\//,
  );
  assert.equal(
    (landing.match(/href="https:\/\/tally\.so\/r\/GxPbRz"/g) || []).length,
    2,
  );
  for (const state of ["start", "access", "check", "results"]) {
    const page = read(`../workplace-ai-visibility-check/${state}/index.html`);
    assert.match(page, /name="robots" content="noindex, nofollow"/);
    assert.doesNotMatch(
      sitemap,
      new RegExp(`workplace-ai-visibility-check/${state}/`),
    );
  }
  const start = read("../workplace-ai-visibility-check/start/index.html");
  assert.match(
    start,
    /http-equiv="refresh" content="0; url=https:\/\/tally.so\/r\/GxPbRz"/,
  );
  assert.match(start, /href="https:\/\/tally.so\/r\/GxPbRz"/);
  const result = read("../workplace-ai-visibility-check/results/index.html");
  assert.match(result, /id="print-result"/);
  assert.match(result, /href="\/go\/visibility-check\/"/);
  assert.match(
    read("../go/visibility-check/index.html"),
    /href="\/see-waia\/"/,
  );
});

test("assessment and result scripts keep answers in session only", () => {
  const assessment = read("../assets/js/visibility-check.mjs");
  const render = read("../assets/js/visibility-check-render.mjs");
  assert.match(
    assessment,
    /sessionStorage\.setItem\(\s*"waia:visibility-check"/,
  );
  assert.match(render, /sessionStorage\.getItem\("waia:visibility-check"/);
  assert.doesNotMatch(
    assessment + render,
    /fetch\(|XMLHttpRequest|sendBeacon|localStorage|navigator\.sendBeacon/,
  );
  assert.match(render, /textContent = stored\[key\]/);
  assert.match(render, /window\.print\(\)/);
});
