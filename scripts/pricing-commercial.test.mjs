import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(
  new URL("../pricing/index.html", import.meta.url),
  "utf8",
);
const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
const text = main
  ?.replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&")
  .replace(/\s+/g, " ")
  .trim();

test("pricing retains the approved subscription proposition and optional implementation boundaries", () => {
  assert.ok(text, "Pricing main content must exist");
  for (const provision of [
    "One WAIA subscription.",
    "We agree pricing with your organisation based on the people who need access and any support required to get started.",
    "This support is optional. We'll agree what's needed and the cost before any work begins.",
    "We will show you how WAIA works, understand who needs access and provide a straightforward proposal for your organisation.",
  ]) {
    assert.ok(
      text.includes(provision),
      `Missing commercial provision: ${provision}`,
    );
  }
});

test("pricing retains the approved inclusions and enquiry path", () => {
  for (const inclusion of [
    "Access for your agreed team.",
    "A dedicated organisation space with management controls.",
    "Practical learning pathways and ready-to-use tools.",
    "Organisation-specific workplace AI guidance.",
    "Clear records of guidance acknowledgement and learning progress.",
    "Capture evidence of how learning is applied in day-to-day work.",
    "Management views that highlight progress and where to look next.",
    "An AI Baseline assessment to establish your starting point.",
    "Visibility of AI use through the AI Use Inventory.",
    "A joined-up view of learning and evidence across your organisation.",
    "Direct email support for questions about using WAIA.",
    "Ongoing improvements to the platform and learning content.",
  ]) {
    assert.ok(text.includes(inclusion), `Missing inclusion: ${inclusion}`);
  }
  assert.equal(
    (
      html.match(
        /https:\/\/tally\.so\/r\/objzGM\?product=WAIA&amp;enquiry_type=walkthrough/g,
      ) ?? []
    ).length,
    3,
  );
  for (const script of ["nav.js", "source-attribution.js", "analytics.js"]) {
    assert.ok(html.includes(`/assets/js/${script}`));
  }
  assert.ok(
    html.includes('<link rel="canonical" href="https://waia.co.uk/pricing/"'),
  );
});
