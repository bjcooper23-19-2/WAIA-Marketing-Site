import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { meetingGuide } from "../assets/js/visibility-check-guide.mjs";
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
  assert.match(areas[0].none, /confirmed that no one currently uses AI tools/);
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
  assert.match(result.headline, /clear view of the areas you assessed/);
  assert.match(result.actions[0].text, /Review recent examples/);
  assert.match(result.actions[1].text, /Test one way to improve/);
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
    information: /check what people put into the tools/,
    review: /clearer view of who checks the work/,
    evidence: /improvement claims need stronger evidence/,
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
  assert.match(result.headline, /confirmed no current AI use/);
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
  assert.match(result.actions[0].text, /Check from time to time/);
  assert.match(result.actions[1].text, /If AI use starts/);
  assert.doesNotMatch(result.noFindingText, /deficien|risk|failure/i);
  const uncertain = buildResult(all("unclear"));
  assert.notEqual(result.headline, uncertain.headline);
  assert.ok(uncertain.priorities.length > 0);
});

const guideFor = (pattern) => {
  const status = {
    V: "visible",
    P: "partial",
    U: "unclear",
    A: "na",
    N: "none",
  };
  const answers = Object.fromEntries(
    areas.map(({ id }, index) => [id, status[pattern[index]]]),
  );
  return meetingGuide(buildResult(answers));
};

test("the same three priorities lead to different first conversations", () => {
  const discovery = guideFor("UUUUUUUUUU");
  const trace = guideFor("VPPPPPPPPU");
  const saving = guideFor("VPPPPPPPVU");
  assert.match(discovery.step, /two colleagues.*recent task/i);
  assert.match(
    discovery.step,
    /where they used AI.*before asking what improved/i,
  );
  assert.match(discovery.question, /which point.*AI/i);
  assert.match(trace.step, /what went into the tool.*who checked/i);
  assert.doesNotMatch(trace.step, /saving/i);
  assert.match(
    saving.step,
    /reported time saving.*input.*review.*final quality/i,
  );
  assert.doesNotMatch(saving.step, /verified|proven|confirmed/i);
  assert.equal(
    new Set([discovery, trace, saving].map((g) => g.question)).size,
    3,
  );
});

test("ask about total effort, follow-up or a repeat example as appropriate", () => {
  const effort = guideFor("VVPVVPVPPU");
  assert.match(effort.step, /with and without AI.*everyone.*checking.*rework/i);
  assert.match(effort.question, /who will follow up/i);
  const owner = guideFor("VVVVVVVVVU");
  assert.match(owner.step, /owner.*measurable outcome.*review date/i);
  const repeat = guideFor("VVVVVVVVVV");
  assert.match(repeat.step, /another example/i);
  assert.doesNotMatch(repeat.step, /gap|return|saving/i);
});

test("confirmed no use and out-of-scope areas do not become problems to solve", () => {
  const revisit = guideFor("NAAAAAAAAA");
  assert.match(revisit.step, /when.*changes/i);
  assert.doesNotMatch(revisit.step, /gap|improvement|saving/i);
  const maintain = guideFor("VVVVVAAAAV");
  assert.doesNotMatch(
    maintain.step + maintain.question,
    /compar|saving|claim|improve/i,
  );
  assert.doesNotMatch(guideFor("VPPPPPPPAU").step, /saving/i);
  assert.match(guideFor("VUVVVVVVVV").step, /recurring task/i);
  assert.match(guideFor("UVVVVVVVVV").step, /tools/i);
});

test("governing conclusions use meaningful answer combinations", () => {
  const examples = [
    [
      { tools: "visible", tasks: "unclear" },
      /know some AI tools, but not which recurring work/,
    ],
    [
      { tools: "unclear", tasks: "visible" },
      /examples of work AI affects, but not all the tools/,
    ],
    [
      { tools: "visible", tasks: "visible", managers: "unclear" },
      /managers can't yet describe the work reliably/,
    ],
    [
      { information: "unclear", review: "partial", evidence: "unclear" },
      /inputs, human review and evidence of improvement/,
    ],
    [
      {
        information: "visible",
        review: "visible",
        outcomes: "unclear",
        evidence: "partial",
      },
      /can't yet tell how it changes the work/,
    ],
    [
      { outcomes: "visible", evidence: "unclear" },
      /describe outcomes, but improvement claims/,
    ],
    [{ capacity: "unclear" }, /how much time it saves overall/],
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
    assert.match(area.detail, /no |not |isn't|aren't/i);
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
    /examples of work AI affects, but not all the tools people use/,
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
      const guide = meetingGuide(result);
      assert.ok(guide.step);
      assert.match(guide.question, /^[^?]+\?$/);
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
  const landingText = landing.replace(/\s+/g, " ");
  for (const option of areas[0].options) {
    assert.ok(landingText.includes(option));
  }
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
  assert.match(result, /href="#discuss-title"\s*>Discuss one task with WAIA/);
  assert.match(result, /id="discuss-title" tabindex="-1"/);
  assert.ok(result.indexOf('id="first-step"') >= 0);
  assert.ok(
    result.indexOf('id="first-step"') < result.indexOf('id="meeting-question"'),
  );
  assert.ok(
    result.indexOf('id="meeting-question"') <
      result.indexOf('id="visibility-summary"'),
  );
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

test("native printing excludes disclosures and choices even without the tool stylesheet", () => {
  const page = read("../workplace-ai-visibility-check/results/index.html");
  const print = page.match(/<style media="print">([\s\S]+?)<\/style>/)[1];
  assert.match(
    print,
    /\.result-detail-area,\s*\.result-share,\s*\.result-cta\s*\{\s*display: none !important/,
  );
  const details = page.match(
    /<section\s+class="result-detail-area"[\s\S]+?<\/section>/,
  )[0];
  assert.match(details, /id="answer-details"/);
  assert.match(details, /id="notes-details"/);
  assert.doesNotMatch(
    read("../assets/js/visibility-check-render.mjs"),
    /beforeprint|afterprint/,
  );
});

test("assessment and result scripts keep answers in session only", () => {
  const assessment = read("../assets/js/visibility-check.mjs");
  const render = read("../assets/js/visibility-check-render.mjs");
  const guide = read("../assets/js/visibility-check-guide.mjs");
  assert.doesNotMatch(guide, /sessionStorage|headline|stored\./);
  assert.match(
    assessment,
    /sessionStorage\.setItem\(\s*"waia:visibility-check"/,
  );
  assert.match(render, /sessionStorage\.getItem\("waia:visibility-check"/);
  assert.doesNotMatch(
    assessment + render + guide,
    /fetch\(|XMLHttpRequest|sendBeacon|localStorage|navigator\.sendBeacon/,
  );
  assert.match(render, /textContent = stored\[key\]/);
  assert.match(render, /window\.print\(\)/);
});
