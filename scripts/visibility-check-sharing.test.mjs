import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { areas } from "../assets/js/visibility-check-results.mjs";
import { sharePayload, contactPayload, activateResultActions } from
  "../assets/js/visibility-check-actions.mjs";

const source = readFileSync(new URL("../automation/visibility-check-access/Code.gs", import.meta.url), "utf8");
const headers = {
  Requests: ["Requested at", "First name", "Email", "Organisation", "Tally response ID",
    "Token", "Token status", "Draft created at", "Sent at", "Redeemed at", "Expires at",
    "Notes", "Request ID", "Association cookie digest", "Association tab digest",
    "Association expires at", "Contact requested at", "Contact wording version",
    "Notification status", "Notification attempted at", "Notification sent at",
    "Notification message ID", "Shared at", "Access email message ID",
    "Request retention deadline", "Tally deletion status", "Access email deletion status",
    "Deletion status"],
  Results: ["Request ID", "Shared at", "Assessment version", "Privacy notice version",
    "Sharing wording version", ...areas.map(({ id }) => id), "Conclusion", "Priority IDs",
    "Priority summaries", "Recommended actions", "Retention deadline", "Deletion status"],
  "Retention Log": ["Run at", "Mode", "Records processed", "Successful removals",
    "Outstanding failures", "Recovery status"],
  "Aggregate Insights": ["Measure", "Current retained cohort", "Notes"],
};
const secret = "a".repeat(64);
const proxySecret = "b".repeat(64);
const tabKey = "c".repeat(64);
const binding = "d".repeat(64);
const answers = Object.fromEntries(areas.map(({ id }) => [id, "visible"]));

function mockSheet(name, initial = [headers[name]]) {
  const rows = initial.map((row) => [...row]);
  return {
    rows,
    getLastRow: () => rows.length,
    getMaxRows: () => 1000,
    setName() {},
    setFrozenRows() {},
    getRange(row, column, height = 1, width = 1) {
      return {
        getValues: () => Array.from({ length: height }, (_, i) =>
          Array.from({ length: width }, (_, j) => rows[row - 1 + i]?.[column - 1 + j] ?? "")),
        setValue: (value) => {
          rows[row - 1] ??= [];
          rows[row - 1][column - 1] = value;
        },
        setValues: (values) => {
          values.forEach((valuesRow, i) => {
            rows[row - 1 + i] ??= [];
            valuesRow.forEach((value, j) => { rows[row - 1 + i][column - 1 + j] = value; });
          });
        },
        setNumberFormat() {},
      };
    },
    appendRow(values) { rows.push([...values]); },
  };
}
function harness({ legacy = false, notificationFails = false } = {}) {
  const tabs = Object.fromEntries(Object.keys(headers).map((name) => [name, mockSheet(name)]));
  const old = mockSheet("Requests", [headers.Requests.slice(0, 12)]);
  const sends = [];
  let uuid = 0;
  const properties = {
    SHEET_ID: "new-sheet", WEBHOOK_SECRET: secret, TALLY_FORM_ID: "form123",
    PROXY_SECRET: proxySecret, VISIBILITY_ACTIONS_ENABLED: "true",
    ...(legacy ? { LEGACY_SHEET_ID: "old-sheet" } : {}),
  };
  const context = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({
      getProperties: () => properties, getProperty: (key) => properties[key],
      setProperty: (key, value) => { properties[key] = value; },
    }) },
    SpreadsheetApp: {
      flush() {},
      openById(id) {
        assert.ok(["new-sheet", "old-sheet"].includes(id));
        return {
          getSheetByName: (name) => id === "old-sheet" ? name === "Requests" ? old : null : tabs[name],
          getSheets: () => [tabs.Requests],
          insertSheet: (name) => tabs[name],
          getUrl: () => "https://docs.google.com/spreadsheets/d/new-sheet/",
        };
      },
      create: () => { throw new Error("Setup not called in this harness"); },
    },
    GmailApp: {
      sendEmail(...args) {
        sends.push(args);
        if (notificationFails && args[0] === "ben@waia.co.uk") throw new Error("mail unavailable");
      },
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: "SHA_256" }, Charset: { UTF_8: "UTF_8" },
      computeDigest: (_algorithm, value) => [...createHash("sha256").update(value).digest()],
      getUuid: () => `${(++uuid).toString(16).padStart(8, "0")}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`,
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: (text) => ({ text, setMimeType() { return this; } }),
    },
    HtmlService: { createHtmlOutput: (text) => ({ text }) },
    console: { warn() {}, log() {} },
  });
  vm.runInContext(source, context);
  const invoke = (action, body) => JSON.parse(context.doPost({
    parameter: { action },
    postData: { type: "application/json", contents: JSON.stringify({ ...body, proxy_secret: proxySecret }) },
  }).text);
  const tally = (responseId = "response123") => context.doPost({
    parameter: { webhook_key: secret },
    postData: { type: "application/json", contents: JSON.stringify({
      eventType: "FORM_RESPONSE",
      data: { formId: "form123", responseId, fields: [
        { label: "First name", value: "Ada" },
        { label: "Work email", value: "ada@example.com" },
        { label: "Organisation", value: "Example Ltd" },
      ] },
    }) },
  }).text;
  const redeem = (token, key = tabKey, cookie = binding) =>
    invoke("redeem_associated", { token, tab_key: key, cookie_secret: cookie });
  const share = (values = answers, key = tabKey, cookie = binding) =>
    invoke("share", { ...sharePayload(values, key), cookie_secret: cookie });
  const contact = (key = tabKey, cookie = binding) =>
    invoke("contact", { ...contactPayload(key), cookie_secret: cookie });
  return { tabs, old, sends, properties, invoke, tally, redeem, share, contact };
}
function ready(options) {
  const h = harness(options);
  assert.match(h.tally(), /access email sent/);
  const token = h.tabs.Requests.rows[1][5];
  assert.deepEqual(h.redeem(token), { ok: true });
  return { ...h, token };
}

test("no action leaves no Results row or contact request", () => {
  const h = ready();
  assert.equal(h.tabs.Results.rows.length, 1);
  assert.equal(h.tabs.Requests.rows[1][16] ?? "", "");
  assert.equal(h.sends.length, 1);
});
test("sharing only stores validated answers and deterministic findings, without contact", () => {
  const h = ready();
  assert.deepEqual(h.share(), { ok: true, already: false });
  const result = h.tabs.Results.rows[1];
  assert.equal(result[0], h.tabs.Requests.rows[1][12]);
  assert.deepEqual(result.slice(5, 15), Array(10).fill("visible"));
  assert.match(result[15], /clear view/);
  assert.equal(h.tabs.Requests.rows[1][16] ?? "", "");
  assert.equal(h.sends.length, 1);
  assert.doesNotMatch(JSON.stringify(result), /private note|Workflow you had in mind|Next action to remember/i);
  assert.deepEqual(h.share(), { ok: true, already: true });
  assert.equal(h.tabs.Results.rows.length, 2);
});
test("contact only records a request and sends one minimal notification", () => {
  const h = ready();
  assert.deepEqual(h.contact(), { ok: true, already: false });
  assert.equal(h.tabs.Results.rows.length, 1);
  assert.ok(Date.parse(h.tabs.Requests.rows[1][16]));
  assert.equal(h.tabs.Requests.rows[1][18], "sent");
  assert.equal(h.sends.length, 2);
  assert.match(h.sends[1][2], /Findings shared: no/);
  assert.doesNotMatch(h.sends[1][2], /ada@example.com|visible|private note/);
  assert.deepEqual(h.contact(), { ok: true, already: true });
  assert.equal(h.sends.length, 2);
});
test("both actions work in either order", () => {
  for (const order of [["share", "contact"], ["contact", "share"]]) {
    const h = ready();
    for (const action of order) assert.equal(h[action]().ok, true);
    assert.equal(h.tabs.Results.rows.length, 2);
    assert.ok(h.tabs.Requests.rows[1][16]);
    assert.equal(h.sends.length, 2);
  }
});
test("forgery, expiry, replay and conflicting answers are rejected", () => {
  const h = ready();
  assert.deepEqual(h.contact("e".repeat(64)), { ok: false });
  assert.deepEqual(h.share(answers, tabKey, "e".repeat(64)), { ok: false });
  assert.deepEqual(h.redeem(h.token, "e".repeat(64)), { ok: false });
  assert.deepEqual(h.redeem(h.token), { ok: true }); // uncertain-response retry
  assert.deepEqual(h.share({ ...answers, tools: "none" }), { ok: false });
  assert.deepEqual(h.share({ ...answers, tools: "na" }), { ok: false });
  assert.equal(h.share().ok, true);
  assert.deepEqual(h.share({ ...answers, review: "partial" }), { ok: false });
  h.tabs.Requests.rows[1][15] = new Date(Date.now() - 1000).toISOString();
  assert.deepEqual(h.contact(), { ok: false });
});
test("a partial redemption write can be retried only by its original tab", () => {
  const h = harness();
  assert.match(h.tally(), /access email sent/);
  const token = h.tabs.Requests.rows[1][5];
  const sheet = h.tabs.Requests;
  const originalRange = sheet.getRange;
  let failed = false;
  sheet.getRange = (...args) => {
    const range = originalRange(...args);
    if (args[0] === 2 && args[1] === 7 && !failed) {
      return { ...range, setValue(value) {
        if (value === "redeemed") {
          failed = true;
          throw new Error("uncertain spreadsheet write");
        }
        range.setValue(value);
      } };
    }
    return range;
  };
  assert.deepEqual(h.redeem(token), { ok: false, retry: true });
  assert.equal(h.tabs.Requests.rows[1][6], "unused");
  assert.deepEqual(h.redeem(token, "e".repeat(64)), { ok: false });
  assert.deepEqual(h.redeem(token), { ok: true });
  assert.equal(h.tabs.Requests.rows[1][6], "redeemed");
  assert.equal(h.share().ok, true);
});
test("tab and cookie credentials cannot be mixed across requests", () => {
  const h = ready();
  const secondTab = "e".repeat(64);
  const secondCookie = "f".repeat(64);
  h.tabs.Requests.rows.push([
    new Date().toISOString(), "Grace", "grace@example.com", "Example Two", "response-two",
    "1".repeat(96), "unused", "", "", "",
    new Date(Date.now() + 86400000).toISOString(), "", "request-two", "", "", "",
    "", "", "", "", "", "", "", "", "", "", "", "active",
  ]);
  assert.deepEqual(h.redeem("1".repeat(96), secondTab, secondCookie), { ok: true });
  assert.deepEqual(h.contact(secondTab, binding), { ok: false });
  assert.deepEqual(h.contact(tabKey, secondCookie), { ok: false });
  assert.deepEqual(h.contact(secondTab, secondCookie), { ok: true, already: false });
  assert.equal(h.tabs.Requests.rows[1][16] ?? "", "");
  assert.ok(h.tabs.Requests.rows[2][16]);
});
test("confirmed no-use path stores nine not-assessed codes", () => {
  const h = ready();
  const noUse = Object.fromEntries(areas.map(({ id }) => [id, id === "tools" ? "none" : "na"]));
  assert.equal(h.share(noUse).ok, true);
  assert.deepEqual(h.tabs.Results.rows[1].slice(5, 15), ["none", ...Array(9).fill("na")]);
});
test("notification failure preserves the contact request without automatic resend", () => {
  const h = ready({ notificationFails: true });
  assert.deepEqual(h.contact(), { ok: true, already: false });
  assert.equal(h.tabs.Requests.rows[1][18], "needs_review");
  assert.deepEqual(h.contact(), { ok: true, already: true });
  assert.equal(h.sends.length, 2);
});
test("a contact write failure before notification recovers without duplicate mail", () => {
  const h = ready();
  const sheet = h.tabs.Requests;
  const originalRange = sheet.getRange;
  let failed = false;
  sheet.getRange = (...args) => {
    const range = originalRange(...args);
    if (args[0] === 2 && args[1] === 18 && !failed) {
      return { ...range, setValue() {
        failed = true;
        throw new Error("uncertain spreadsheet write");
      } };
    }
    return range;
  };
  assert.deepEqual(h.contact(), { ok: false, retry: true });
  assert.ok(h.tabs.Requests.rows[1][16]);
  assert.equal(h.sends.length, 1);
  assert.deepEqual(h.contact(), { ok: true, already: true });
  assert.equal(h.sends.length, 2);
  assert.equal(h.tabs.Requests.rows[1][18], "sent");
  assert.deepEqual(h.contact(), { ok: true, already: true });
  assert.equal(h.sends.length, 2);
});
test("a previously issued link can join the new sheet without a historical migration", () => {
  const h = harness({ legacy: true });
  const token = "f".repeat(96);
  h.old.rows.push([new Date().toISOString(), "Ada", "ada@example.com", "Example Ltd",
    "old-response", token, "unused", "", "", "",
    new Date(Date.now() + 86400000).toISOString(), ""]);
  assert.deepEqual(h.redeem(token), { ok: true });
  assert.equal(h.old.rows[1][6], "redeemed");
  assert.equal(h.tabs.Requests.rows.length, 2);
  assert.equal(h.share().ok, true);
});
test("an uncertain legacy-sheet update is finished on the same-tab retry", () => {
  const h = harness({ legacy: true });
  const token = "f".repeat(96);
  h.old.rows.push([new Date().toISOString(), "Ada", "ada@example.com", "Example Ltd",
    "old-response", token, "unused", "", "", "",
    new Date(Date.now() + 86400000).toISOString(), ""]);
  const originalRange = h.old.getRange;
  let failed = false;
  h.old.getRange = (...args) => {
    const range = originalRange(...args);
    if (args[0] === 2 && args[1] === 7 && !failed) {
      return { ...range, setValue() {
        failed = true;
        throw new Error("uncertain old-sheet update");
      } };
    }
    return range;
  };
  assert.deepEqual(h.redeem(token), { ok: false, retry: true });
  assert.equal(h.tabs.Requests.rows[1][6], "redeemed");
  assert.equal(h.old.rows[1][6], "unused");
  assert.deepEqual(h.redeem(token), { ok: true });
  assert.equal(h.old.rows[1][6], "redeemed");
});
test("replacement setup creates and validates four tabs without switching the live sheet", () => {
  const properties = { SHEET_ID: "live-sheet" };
  const tabs = { Sheet1: mockSheet("Requests", [[]]) };
  tabs.Sheet1.setName = (name) => {
    tabs[name] = tabs.Sheet1;
    delete tabs.Sheet1;
  };
  let creations = 0;
  const file = {
    getId: () => "replacement-sheet",
    getSheets: () => Object.values(tabs),
    getSheetByName: (name) => tabs[name] || null,
    insertSheet: (name) => (tabs[name] = mockSheet(name, [[]])),
    getUrl: () => "https://docs.google.com/spreadsheets/d/replacement-sheet/",
  };
  const context = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (key) => properties[key],
      setProperty: (key, value) => { properties[key] = value; },
    }) },
    SpreadsheetApp: {
      create() { creations++; return file; },
      openById(id) { assert.equal(id, "replacement-sheet"); return file; },
    },
    console: { log() {} },
  });
  vm.runInContext(source, context);
  assert.match(context.setupReplacementSpreadsheet(), /replacement-sheet/);
  assert.match(context.setupReplacementSpreadsheet(), /replacement-sheet/);
  assert.equal(creations, 1);
  assert.equal(properties.SHEET_ID, "live-sheet");
  assert.deepEqual(Object.keys(tabs).sort(), Object.keys(headers).sort());
  for (const [name, expected] of Object.entries(headers))
    assert.deepEqual(tabs[name].rows[0], expected);
  tabs.Results.rows[0][0] = "Wrong header";
  assert.throws(() => context.setupReplacementSpreadsheet(), /unexpected headers/);
});
test("payloads omit private notes and contact is independent of answers", () => {
  const payload = sharePayload({ ...answers, example: "private", focus: "private" }, tabKey);
  assert.equal(Object.keys(payload.answers).length, 10);
  assert.doesNotMatch(JSON.stringify(payload), /private|example|focus/);
  assert.deepEqual(Object.keys(contactPayload(tabKey)), ["tab_key", "contact_wording_version"]);
});

function actionsHarness(responses = []) {
  const elements = Object.fromEntries(
    [".result-share", "#share-findings", "#share-status", "#request-contact",
      "#contact-status", "#contact-fallback", ".choice-rights"].map((key) => [key, {
      hidden: true, disabled: false, textContent: "",
      addEventListener(_name, listener) { this.click = listener; },
    }]),
  );
  const calls = [];
  activateResultActions({ answers, example: "private note", focus: "private note" }, {
    doc: { querySelector: (key) => elements[key] },
    storage: { getItem: () => JSON.stringify({ tabKey }) },
    released: true,
    apiFetch: async (...args) => {
      calls.push(args);
      return responses.shift() || { ok: true, json: async () => ({ ok: true }) };
    },
  });
  return { elements, calls };
}
test("no answers leave the browser before an explicit share click", async () => {
  const h = actionsHarness();
  assert.equal(h.calls.length, 0);
  await h.elements["#request-contact"].click();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0][0], "/api/visibility-check/contact");
  assert.doesNotMatch(h.calls[0][1].body, /answers|private note/);
  await h.elements["#share-findings"].click();
  assert.equal(h.calls[1][0], "/api/visibility-check/share");
  assert.doesNotMatch(h.calls[1][1].body, /private note|example|focus/);
});
test("failed sharing offers retry without a false confirmation", async () => {
  const h = actionsHarness([{ ok: false, status: 502 }]);
  await h.elements["#share-findings"].click();
  assert.equal(h.elements["#share-findings"].disabled, false);
  assert.match(h.elements["#share-status"].textContent, /couldn't confirm/);
  await h.elements["#share-findings"].click();
  assert.match(h.elements["#share-status"].textContent, /Thanks for sharing/);
});
