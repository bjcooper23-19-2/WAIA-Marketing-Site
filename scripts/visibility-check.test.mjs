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
    assert.equal(area.finding.length, 2);
    assert.ok(area.action && area.capability);
  }
  assert.match(areas[0].none, /confirmed no current AI tool use/);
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
  assert.throws(
    () => buildResult({ ...all("visible"), tools: "none" }),
    /Complete each question/,
  );
});

test("all-positive answers produce maintenance actions without invented gaps", () => {
  const result = buildResult(all("visible"));
  assert.equal(result.summary.length, 10);
  assert.deepEqual(result.priorities, []);
  assert.match(result.headline, /clear current view/);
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
  const conclusions = {
    information: /what enters the tools needs checking/,
    review: /human review point is less clear/,
    evidence: /improvement claims need a firmer basis/,
  };
  for (const id of Object.keys(conclusions)) {
    const result = buildResult({ ...all("visible"), [id]: "unclear" });
    assert.equal(result.priorities[0].id, id);
    assert.ok(result.priorities.every(({ id: findingId }) => findingId === id));
    assert.match(result.headline, conclusions[id]);
  }
});

test("confirmed absence of use is distinct from uncertainty and creates discovery actions", () => {
  const noUse = Object.fromEntries(
    areas.map(({ id }) => [id, id === "tools" ? "none" : "na"]),
  );
  const result = buildResult(noUse);
  assert.equal(result.noUse, true);
  assert.match(result.headline, /No current AI use was confirmed/);
  assert.deepEqual(result.priorities, []);
  assert.equal(result.summary[0].statusLabel, "No current use confirmed");
  assert.ok(
    result.summary
      .slice(1)
      .every(
        ({ statusLabel, detail }) =>
          statusLabel === "Not assessed" && detail === null,
      ),
  );
  assert.match(result.actions[0].text, /Check periodically/);
  assert.match(result.actions[1].text, /If a new use case appears/);
  assert.doesNotMatch(result.noFindingText, /deficien|risk|failure/i);
  const uncertain = buildResult(all("unclear"));
  assert.notEqual(result.headline, uncertain.headline);
  assert.ok(uncertain.priorities.length > 0);
});

test("governing conclusions use meaningful answer combinations", () => {
  const examples = [
    [{ tools: "visible", tasks: "unclear" }, /tools are known, but the work/],
    [
      { tools: "unclear", tasks: "visible" },
      /Affected work is described, but the AI tools/,
    ],
    [
      { tools: "visible", tasks: "visible", managers: "unclear" },
      /managers lack a dependable view/,
    ],
    [
      { information: "unclear", review: "partial", evidence: "unclear" },
      /information, review and evidence trail/,
    ],
    [
      {
        information: "visible",
        review: "visible",
        outcomes: "unclear",
        evidence: "partial",
      },
      /effect on work is not yet well evidenced/,
    ],
    [
      { outcomes: "visible", evidence: "unclear" },
      /Work outcomes are described, but improvement claims/,
    ],
    [{ capacity: "unclear" }, /net capacity and its use/],
    [{ action: "partial" }, /follow-up on findings/],
  ];
  for (const [changes, conclusion] of examples) {
    assert.match(
      buildResult({ ...all("visible"), ...changes }).headline,
      conclusion,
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
  assert.match(
    result.headline,
    /Affected work is described, but the AI tools involved are uncertain/,
  );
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
        assert.notEqual(
          finding.body,
          areas.find(({ id }) => id === finding.id).options[
            answers[finding.id] === "partial" ? 1 : 2
          ],
        );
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
  assert.match(result, /<details id="answer-details"/);
  assert.match(result, /<details id="notes-details"/);
  assert.ok(
    result.indexOf('id="visibility-summary"') <
      result.indexOf('id="priority-findings"'),
  );
  assert.ok(
    result.indexOf('id="priority-findings"') <
      result.indexOf('id="result-capabilities"'),
  );
  assert.ok(
    result.indexOf('id="result-capabilities"') <
      result.indexOf('class="result-cta"'),
  );
  assert.ok(
    result.indexOf('class="result-cta"') <
      result.indexOf('id="answer-details"'),
  );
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
