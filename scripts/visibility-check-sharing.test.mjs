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
    "Deletion status", "Tally deletion attempts", "Access email deletion attempts",
    "Notification deletion status", "Notification deletion attempts", "Contact withdrawn at",
    "Sharing withdrawn at", "Erasure requested at", "Result deletion attempts",
    "Request deletion attempts", "Recovery alert attempted at"],
  Results: ["Request ID", "Shared at", "Assessment version", "Privacy notice version",
    "Sharing wording version", ...areas.map(({ id }) => id), "Conclusion", "Priority IDs",
    "Priority summaries", "Recommended actions", "Retention deadline", "Deletion status",
    "Deletion attempts"],
  "Retention Log": ["Run at", "Mode", "Records processed", "Successful removals",
    "Outstanding failures", "Recovery status"],
  "Aggregate Insights": ["Measure", "Current retained cohort", "Historical anonymised",
    "Historical count (internal)", "Notes"],
};
const secret = "a".repeat(64);
const proxySecret = "b".repeat(64);
const tabKey = "c".repeat(64);
const binding = "d".repeat(64);
const answers = Object.fromEntries(areas.map(({ id }) => [id, "visible"]));

function mockSheet(name, initial = [headers[name]]) {
  const rows = initial.map((row) => [...row]);
  const ids = { Requests: 101, Results: 102, "Retention Log": 103,
    "Aggregate Insights": 104, Sheet1: 101 };
  return {
    rows,
    getLastRow: () => rows.length,
    getSheetId: () => ids[name],
    getMaxRows: () => 1000,
    setName() {},
    setFrozenRows() {},
    getRange(row, column, height = 1, width = 1) {
      return {
        getValue: () => rows[row - 1]?.[column - 1] ?? "",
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
    deleteRow(row) { rows.splice(row - 1, 1); },
  };
}
function harness({ legacy = false, notificationFails = false, tallyFails = false,
  gmailDeleteFails = false } = {}) {
  const tabs = Object.fromEntries(Object.keys(headers).map((name) => [name, mockSheet(name)]));
  const old = mockSheet("Requests", [headers.Requests.slice(0, 12)]);
  const fileStores = new Map();
  const metadata = new Map();
  const makeFile = (id, fileTabs) => ({
    getId: () => id,
    getSheets: () => Object.values(fileTabs),
    getSheetByName: (name) => fileTabs[name] || null,
    insertSheet: (name) => (fileTabs[name] = mockSheet(name, [[]])),
    getUrl: () => `https://docs.google.com/spreadsheets/d/${id}/`,
  });
  fileStores.set("new-sheet", makeFile("new-sheet", tabs));
  fileStores.set("old-sheet", makeFile("old-sheet", { Requests: old }));
  const ownFile = (id, marker, createdTime = new Date().toISOString()) => ({
    id, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false,
    shared: false, owners: [{ emailAddress: "ben@waia.co.uk", me: true }],
    permissions: [{ type: "user", role: "owner", emailAddress: "ben@waia.co.uk" }],
    appProperties: { waiaVisibilityCheck: marker }, createdTime,
  });
  metadata.set("new-sheet", ownFile("new-sheet", "initial"));
  const sends = [];
  const messages = [];
  const tallySubmissions = new Set();
  const tallyCalls = [];
  const triggers = [];
  const failures = { tally: tallyFails, gmail: gmailDeleteFails,
    notification: notificationFails, lock: false,
    tallyFormMismatch: false, tallyNoAbsent: false,
    aggregateBefore: false, aggregateAfter: false, rotationTrash: false,
    rotationCreateAfter: false };
  let uuid = 0;
  const properties = {
    SHEET_ID: "new-sheet", WEBHOOK_SECRET: secret, TALLY_FORM_ID: "form123",
    SETUP_SHEET_ID: "new-sheet", PROXY_SECRET: proxySecret,
    VISIBILITY_ACTIONS_ENABLED: "true", TALLY_API_KEY: "fictional-api-key",
    ...(legacy ? { LEGACY_SHEET_ID: "old-sheet" } : {}),
  };
  const context = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({
      getProperties: () => ({ ...properties }), getProperty: (key) => properties[key],
      setProperty: (key, value) => { properties[key] = value; },
      setProperties: (values) => { Object.assign(properties, values); },
      deleteProperty: (key) => { delete properties[key]; },
    }) },
    SpreadsheetApp: {
      flush() {},
      openById(id) { assert.ok(fileStores.has(id)); return fileStores.get(id); },
      create: () => { throw new Error("Setup not called in this harness"); },
    },
    GmailApp: {
      sendEmail(...args) {
        sends.push(args);
        if (failures.notification && args[1].startsWith("Visibility Check contact request "))
          throw new Error("mail unavailable");
        const [to, subject, body, options] = args;
        let inTrash = false;
        const message = {
          id: "message-" + messages.length, date: new Date(),
          getId() { return this.id; }, getSubject: () => subject,
          getFrom: () => options?.from || "ben@waia.co.uk", getTo: () => to,
          getPlainBody: () => body, getDate() { return this.date; },
          isInTrash: () => inTrash,
          moveToTrash() { if (failures.gmail) throw new Error("Gmail unavailable"); inTrash = true; },
          refresh() {},
        };
        messages.push(message);
      },
      getMessageById: (id) => {
        const message = messages.find((item) => item.id === id);
        if (!message) throw new Error("Gmail message not found");
        return message;
      },
      search: (_query, _start, max) => messages.slice(0, max).map((message) => ({
        getMessages: () => [message],
      })),
    },
    UrlFetchApp: { fetch: (url, options) => {
      const parsed = new URL(url);
      const path = parsed.pathname.split("/");
      const response = (code, body = {}) => ({ getResponseCode: () => code,
        getContentText: () => JSON.stringify(body) });
      if (parsed.hostname === "www.googleapis.com") {
        if (parsed.pathname === "/drive/v3/files" && options.method === "post") {
          const id = `rotation-${metadata.size + 1}`;
          const body = JSON.parse(options.payload);
          const fileTabs = { Sheet1: mockSheet("Sheet1", [[]]) };
          fileTabs.Sheet1.setName = (name) => {
            fileTabs[name] = fileTabs.Sheet1;
            delete fileTabs.Sheet1;
          };
          fileStores.set(id, makeFile(id, fileTabs));
          metadata.set(id, ownFile(id, body.appProperties.waiaVisibilityCheck));
          return failures.rotationCreateAfter ? response(500) : response(200, { id });
        }
        if (parsed.pathname === "/drive/v3/files" && options.method === "get") {
          const source = parsed.searchParams.get("q")?.match(/value='([^']+)'/)?.[1];
          return response(200, { files: [...metadata.values()].filter((item) =>
            item.appProperties.waiaVisibilityCheck === source && !item.trashed)
            .map((item) => ({ id: item.id, appProperties: item.appProperties,
              trashed: item.trashed })) });
        }
        const id = path[4];
        const item = metadata.get(id);
        if (!item) return response(404);
        if (options.method === "patch") {
          if (failures.rotationTrash) return response(500);
          item.trashed = JSON.parse(options.payload).trashed;
        }
        return response(200, item);
      }
      if (parsed.hostname === "sheets.googleapis.com") {
        if (options.method === "get") {
          const sheetId = path[3];
          const rows = fileStores.get(sheetId).getSheetByName("Requests").rows.slice(1);
          return response(200, { values: rows.map((row) => [row[12]]) });
        }
        if (failures.aggregateBefore) return response(500);
        const sheetId = path[3].split(":")[0];
        const target = fileStores.get(sheetId);
        const payload = JSON.parse(options.payload);
        const updates = payload.requests[0].updateCells.rows.map((row) =>
          row.values[0].userEnteredValue.numberValue);
        target.getSheetByName("Aggregate Insights").getRange(2, 4, 4, 1)
          .setValues(updates.map((value) => [value]));
        target.getSheetByName("Requests").deleteRow(
          payload.requests[1].deleteDimension.range.startIndex + 1);
        return failures.aggregateAfter ? response(500) : response(200);
      }
      const formId = path[2];
      const responseId = path[4];
      tallyCalls.push({ formId, responseId, method: options.method });
      const code = failures.tally ? 500 : options.method === "delete"
        ? tallySubmissions.delete(responseId) ? 204 : 404
        : tallySubmissions.has(responseId) || failures.tallyNoAbsent ? 200 : 404;
      return {
        getResponseCode: () => code,
        getContentText: () => JSON.stringify({ submission: {
          id: responseId, formId: failures.tallyFormMismatch ? "another-form" : formId,
        } }),
      };
    } },
    ScriptApp: {
      getOAuthToken: () => "fictional-oauth-token",
      getProjectTriggers: () => triggers,
      newTrigger: (handler) => ({ timeBased: () => ({ everyDays: () => ({
        create: () => triggers.push({ getHandlerFunction: () => handler }),
      }) }) }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: "SHA_256" }, Charset: { UTF_8: "UTF_8" },
      computeDigest: (_algorithm, value) => [...createHash("sha256").update(value).digest()],
      getUuid: () => `${(++uuid).toString(16).padStart(8, "0")}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`,
      formatDate: (date) => date.toISOString().slice(0, 10).replaceAll("-", "/"),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => !failures.lock, releaseLock() {} }) },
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
  const submitTally = (responseId = "response123") => {
    tallySubmissions.add(responseId);
    return tally(responseId);
  };
  const redeem = (token, key = tabKey, cookie = binding) =>
    invoke("redeem_associated", { token, tab_key: key, cookie_secret: cookie });
  const share = (values = answers, key = tabKey, cookie = binding) =>
    invoke("share", { ...sharePayload(values, key), cookie_secret: cookie });
  const contact = (key = tabKey, cookie = binding) =>
    invoke("contact", { ...contactPayload(key), cookie_secret: cookie });
  return { tabs, old, sends, messages, tallySubmissions, tallyCalls, failures,
    fileStores, metadata,
    triggers, properties, context, invoke, tally, submitTally, redeem, share, contact };
}
function ready(options) {
  const h = harness(options);
  assert.match(h.submitTally(), /access email sent/);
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
  const h = harness();
  h.properties.SHEET_ID = "old-sheet";
  delete h.properties.SETUP_SHEET_ID;
  assert.match(h.context.setupReplacementSpreadsheet(), /rotation-/);
  const id = h.properties.SETUP_SHEET_ID;
  assert.match(h.context.setupReplacementSpreadsheet(), new RegExp(id));
  assert.equal(h.metadata.size, 2);
  assert.equal(h.properties.SHEET_ID, "old-sheet");
  const file = h.fileStores.get(id);
  const tabs = Object.fromEntries(Object.keys(headers).map((name) =>
    [name, file.getSheetByName(name)]));
  assert.deepEqual(Object.keys(tabs).sort(), Object.keys(headers).sort());
  for (const [name, expected] of Object.entries(headers))
    assert.deepEqual(tabs[name].rows[0], expected);
  tabs.Results.rows[0][0] = "Wrong header";
  assert.throws(() => h.context.setupReplacementSpreadsheet(), /unexpected headers/);
});
function ageRequest(h, days = 31) {
  const time = new Date(Date.now() - days * 86400000).toISOString();
  const row = h.tabs.Requests.rows[1];
  row[0] = time;
  row[8] = time;
  row[10] = new Date(Date.now() - (days - 7) * 86400000).toISOString();
  row[24] = new Date(Date.now() - (days - 30) * 86400000).toISOString();
  h.messages[0].date = new Date(time);
  return row;
}
test("daily trigger installs once and dry-run leaves respondent records and suppliers untouched", () => {
  const h = ready();
  ageRequest(h);
  assert.match(h.context.installDailyRetentionTrigger(), /One daily/);
  h.context.installDailyRetentionTrigger();
  assert.equal(h.triggers.length, 1);
  const before = JSON.stringify([h.tabs.Requests.rows, h.tabs.Results.rows]);
  const result = h.context.runDailyRetention();
  assert.equal(result.mode, "dry_run");
  assert.ok(result.wouldRemove >= 2);
  assert.equal(JSON.stringify([h.tabs.Requests.rows, h.tabs.Results.rows]), before);
  assert.equal(h.tallyCalls.length, 0);
  assert.equal(h.messages[0].isInTrash(), false);
  assert.equal(h.tabs["Retention Log"].rows[1][1], "dry_run");
});
test("expiry removes one exact Tally submission and Gmail message, then the request", () => {
  const h = ready();
  ageRequest(h);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  const first = h.context.runDailyRetention();
  assert.equal(first.mode, "enabled");
  assert.equal(first.failures, 0);
  assert.equal(h.tabs.Requests.rows.length, 1);
  assert.equal(h.tallySubmissions.has("response123"), false);
  assert.deepEqual(h.tallyCalls.map((call) => call.method), ["get", "delete", "get"]);
  assert.equal(h.messages[0].isInTrash(), true);
  assert.equal(h.tabs["Aggregate Insights"].rows[1][1], 0);
  assert.equal(h.context.runDailyRetention().removed, 0);
});
test("a recent voluntary share survives access supplier cleanup without extending Tally or Gmail", () => {
  const h = ready();
  assert.equal(h.share().ok, true);
  ageRequest(h);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  const run = h.context.runDailyRetention();
  assert.equal(run.failures, 0);
  assert.equal(h.tabs.Requests.rows.length, 2);
  assert.equal(h.tabs.Results.rows.length, 2);
  assert.equal(h.tallySubmissions.size, 0);
  assert.equal(h.messages[0].isInTrash(), true);
  assert.equal(h.tabs["Aggregate Insights"].rows[3][1], 1);
  assert.equal(h.context.runDailyRetention().removed, 0);
  assert.equal(h.tabs["Aggregate Insights"].rows[3][1], 1);
});
test("sharing consent withdrawal deletes findings while retaining a separate contact request", () => {
  const h = ready();
  assert.equal(h.share().ok, true);
  assert.equal(h.contact().ok, true);
  h.properties.RETENTION_REQUEST_ID = h.tabs.Requests.rows[1][12];
  h.properties.RETENTION_REQUEST_ACTION = "withdraw_share";
  assert.ok(h.context.processIndividualRequestFromProperties().wouldRemove > 0);
  assert.equal(h.tabs.Results.rows.length, 2);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  assert.equal(h.context.processIndividualRequestFromProperties().failures, 0);
  assert.equal(h.tabs.Results.rows.length, 1);
  assert.equal(h.tabs.Requests.rows.length, 2);
  assert.ok(h.tabs.Requests.rows[1][16]);
  assert.deepEqual(h.share(), { ok: false });
  assert.deepEqual(h.contact(), { ok: true, already: true });
  assert.equal(h.properties.RETENTION_REQUEST_ID, undefined);
});
test("contact withdrawal stops further requests but leaves sharing independent", () => {
  const h = ready();
  assert.equal(h.contact().ok, true);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.properties.RETENTION_REQUEST_ID = h.tabs.Requests.rows[1][12];
  h.properties.RETENTION_REQUEST_ACTION = "withdraw_contact";
  h.context.processIndividualRequestFromProperties();
  assert.deepEqual(h.contact(), { ok: false });
  assert.equal(h.share().ok, true);
  assert.equal(h.tabs.Results.rows.length, 2);
});
test("authorised erasure invalidates credentials and removes both tabs after supplier verification", () => {
  const h = ready();
  h.share();
  h.contact();
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.properties.RETENTION_REQUEST_ID = h.tabs.Requests.rows[1][12];
  h.properties.RETENTION_REQUEST_ACTION = "erase";
  const run = h.context.processIndividualRequestFromProperties();
  assert.equal(run.failures, 0);
  assert.equal(h.tabs.Requests.rows.length, 1);
  assert.equal(h.tabs.Results.rows.length, 1);
  assert.equal(h.tallySubmissions.size, 0);
  assert.equal(h.messages[0].isInTrash(), true);
  assert.equal(h.messages[1].isInTrash(), true);
  assert.deepEqual(h.share(), { ok: false });
});
test("Tally mismatch and partial failure retain recovery state with bounded attempts", () => {
  const h = ready();
  ageRequest(h);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.failures.tallyFormMismatch = true;
  for (let i = 0; i < 3; i++) h.context.runDailyRetention();
  const row = h.tabs.Requests.rows[1];
  assert.equal(row[28], 3);
  assert.equal(row[25], "needs_review");
  assert.equal(h.tallyCalls.some((call) => call.method === "delete"), false);
  assert.equal(h.tallySubmissions.has("response123"), true);
  assert.equal(h.tabs.Requests.rows.length, 2);
  assert.equal(h.sends.filter((item) => item[1] === "Visibility Check retention needs attention").length, 1);
  h.failures.tallyFormMismatch = false;
  h.properties.RETENTION_REVIEW_REQUEST_ID = row[12];
  h.properties.RETENTION_REVIEW_OPERATION = "tally";
  h.properties.RETENTION_REVIEW_OUTCOME = "retry";
  h.context.reviewRetentionFailureFromProperties();
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.tabs.Requests.rows.length, 1);
});
test("Gmail failure keeps the exact message reference and never trashes a conversation thread", () => {
  const h = ready({ gmailDeleteFails: true });
  ageRequest(h);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.context.runDailyRetention();
  assert.equal(h.tabs.Requests.rows.length, 2);
  assert.equal(h.tabs.Requests.rows[1][26], "retry");
  assert.equal(h.tabs.Requests.rows[1][23], "message-0");
  assert.equal(h.messages[0].isInTrash(), false);
  h.failures.gmail = false;
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.messages[0].isInTrash(), true);
  assert.equal(h.tabs.Requests.rows.length, 1);
});
test("a shared-only result expires 30 days after sharing", () => {
  const h = ready();
  h.share();
  ageRequest(h, 32);
  const sharedAt = new Date(Date.now() - 31 * 86400000).toISOString();
  h.tabs.Results.rows[1][1] = sharedAt;
  h.properties.RETENTION_DELETION_ENABLED = "true";
  const run = h.context.runDailyRetention();
  assert.equal(run.failures, 0);
  assert.equal(h.tabs.Results.rows.length, 1);
  assert.equal(h.tabs.Requests.rows.length, 1);
});
test("a contact record and shared result use the contact date for their 12-month deadline", () => {
  const h = ready();
  h.share();
  h.contact();
  ageRequest(h, 335);
  const recent = new Date(Date.now() - 330 * 86400000).toISOString();
  h.tabs.Requests.rows[1][16] = recent;
  h.tabs.Requests.rows[1][20] = recent;
  h.messages[1].date = new Date(recent);
  h.tabs.Results.rows[1][1] = recent;
  h.properties.RETENTION_DELETION_ENABLED = "true";
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.tabs.Requests.rows.length, 2);
  assert.equal(h.tabs.Results.rows.length, 2);
  const old = new Date(Date.now() - 400 * 86400000).toISOString();
  h.tabs.Requests.rows[1][0] = new Date(Date.now() - 405 * 86400000).toISOString();
  h.tabs.Requests.rows[1][16] = old;
  h.tabs.Results.rows[1][1] = old;
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.tabs.Requests.rows.length, 1);
  assert.equal(h.tabs.Results.rows.length, 1);
});
test("notification mail is removed at 30 days while its contact request remains", () => {
  const h = ready();
  h.contact();
  ageRequest(h, 31);
  const old = h.tabs.Requests.rows[1][0];
  h.tabs.Requests.rows[1][16] = old;
  h.tabs.Requests.rows[1][19] = old;
  h.tabs.Requests.rows[1][20] = old;
  h.messages[1].date = new Date(old);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.messages[1].isInTrash(), true);
  assert.equal(h.tabs.Requests.rows.length, 2);
  assert.equal(h.tabs.Requests.rows[1][30], "trash_verified");
});
test("a failed contact notification raises one attention alert and supports manual recovery", () => {
  const h = ready({ notificationFails: true });
  h.contact();
  h.properties.RETENTION_DELETION_ENABLED = "true";
  assert.equal(h.context.runDailyRetention().recovery, "attention_required");
  assert.equal(h.sends.filter((send) => send[1] === "Visibility Check retention needs attention").length, 1);
  assert.equal(h.context.runDailyRetention().recovery, "attention_required");
  assert.equal(h.sends.filter((send) => send[1] === "Visibility Check retention needs attention").length, 1);
  h.failures.notification = false;
  h.properties.CONTACT_REVIEW_REQUEST_ID = h.tabs.Requests.rows[1][12];
  h.properties.CONTACT_REVIEW_OUTCOME = "confirmed_not_sent";
  h.context.reviewContactNotificationFromProperties();
  assert.equal(h.tabs.Requests.rows[1][18], "sent");
  assert.equal(h.context.runDailyRetention().recovery, "clear");
});
test("Tally deletion stays incomplete until its absence is verified", () => {
  const h = ready();
  ageRequest(h);
  h.failures.tallyNoAbsent = true;
  h.properties.RETENTION_DELETION_ENABLED = "true";
  const run = h.context.runDailyRetention();
  assert.ok(run.failures > 0);
  assert.equal(h.tabs.Requests.rows[1][25], "retry");
  assert.equal(h.tabs.Requests.rows.length, 2);
  assert.deepEqual(h.tallyCalls.map((call) => call.method), ["get", "delete", "get"]);
  h.failures.tallyNoAbsent = false;
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.tabs.Requests.rows.length, 1);
});
test("unrelated Gmail messages are never moved with an automated access message", () => {
  const h = ready();
  ageRequest(h);
  h.context.GmailApp.sendEmail("another@example.com", "Another conversation",
    "Private customer correspondence", { from: "ben@waia.co.uk" });
  h.messages[1].date = new Date(h.tabs.Requests.rows[1][0]);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.messages[0].isInTrash(), true);
  assert.equal(h.messages[1].isInTrash(), false);
});
test("manual confirmation of an absent automated message resolves a bounded failure", () => {
  const h = ready();
  ageRequest(h);
  h.messages.length = 0;
  h.properties.RETENTION_DELETION_ENABLED = "true";
  for (let i = 0; i < 3; i++) h.context.runDailyRetention();
  const row = h.tabs.Requests.rows[1];
  assert.equal(row[26], "needs_review");
  assert.equal(h.context.runDailyRetention().recovery, "attention_required");
  h.properties.RETENTION_REVIEW_REQUEST_ID = row[12];
  h.properties.RETENTION_REVIEW_OPERATION = "access_email";
  h.properties.RETENTION_REVIEW_OUTCOME = "confirmed_absent";
  h.context.reviewRetentionFailureFromProperties();
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.tabs.Requests.rows.length, 1);
});
test("orphan results are removed and the reconciliation fault is flagged", () => {
  const h = ready();
  h.share();
  h.tabs.Requests.deleteRow(2);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  const run = h.context.runDailyRetention();
  assert.equal(h.tabs.Results.rows.length, 1);
  assert.equal(run.recovery, "attention_required");
  assert.equal(h.tabs["Retention Log"].rows[1][5], "attention_required");
});
test("a failed Results row removal is bounded and can be explicitly retried", () => {
  const h = ready();
  h.share();
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.properties.RETENTION_REQUEST_ID = h.tabs.Requests.rows[1][12];
  h.properties.RETENTION_REQUEST_ACTION = "withdraw_share";
  const originalDelete = h.tabs.Results.deleteRow;
  h.tabs.Results.deleteRow = () => { throw new Error("Sheets unavailable"); };
  h.context.processIndividualRequestFromProperties();
  h.context.runDailyRetention();
  h.context.runDailyRetention();
  assert.equal(h.tabs.Results.rows[1][20], "needs_review");
  assert.equal(h.tabs.Results.rows[1][21], 3);
  assert.equal(h.context.runDailyRetention().recovery, "attention_required");
  h.tabs.Results.deleteRow = originalDelete;
  h.properties.RETENTION_REVIEW_REQUEST_ID = h.tabs.Requests.rows[1][12];
  h.properties.RETENTION_REVIEW_OPERATION = "result";
  h.properties.RETENTION_REVIEW_OUTCOME = "retry";
  h.context.reviewRetentionFailureFromProperties();
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.tabs.Results.rows.length, 1);
});
test("a failed Requests row removal cannot erase the recovery state", () => {
  const h = ready();
  ageRequest(h);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  const originalDelete = h.tabs.Requests.deleteRow;
  h.tabs.Requests.deleteRow = () => { throw new Error("Sheets unavailable"); };
  for (let i = 0; i < 3; i++) h.context.runDailyRetention();
  assert.equal(h.tabs.Requests.rows[1][27], "needs_review");
  assert.equal(h.tabs.Requests.rows[1][36], 3);
  assert.equal(h.context.runDailyRetention().recovery, "attention_required");
  assert.equal(h.tabs.Requests.rows[1][27], "needs_review");
  assert.equal(h.tabs.Requests.rows[1][36], 3);
  h.tabs.Requests.deleteRow = originalDelete;
  h.properties.RETENTION_REVIEW_REQUEST_ID = h.tabs.Requests.rows[1][12];
  h.properties.RETENTION_REVIEW_OPERATION = "request";
  h.properties.RETENTION_REVIEW_OUTCOME = "retry";
  h.context.reviewRetentionFailureFromProperties();
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.tabs.Requests.rows.length, 1);
});
test("daily cleanup invalidates seven-day links and expired associations", () => {
  const h = ready();
  const row = h.tabs.Requests.rows[1];
  row[6] = "unused";
  row[10] = new Date(Date.now() - 1000).toISOString();
  row[13] = "cookie-digest";
  row[14] = "tab-digest";
  row[15] = new Date(Date.now() - 1000).toISOString();
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.context.runDailyRetention();
  assert.equal(row[6], "expired");
  assert.equal(row[13], "");
  assert.equal(row[14], "");
  assert.equal(row[15], "");
});
test("aggregates are recomputed from retained unique requests without a completion rate", () => {
  const h = ready();
  h.share();
  h.contact();
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.context.runDailyRetention();
  const first = h.tabs["Aggregate Insights"].rows.slice(1, 5).map((row) => row[1]);
  h.context.runDailyRetention();
  assert.deepEqual(first, [1, 1, 1, 1]);
  assert.deepEqual(h.tabs["Aggregate Insights"].rows.slice(1, 5).map((row) => row[1]), first);
  assert.doesNotMatch(JSON.stringify(h.tabs["Aggregate Insights"].rows), /completion rate|ada@example/i);
});
test("expired records become exact-once historical counts without request identifiers", () => {
  const h = ready();
  ageRequest(h);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.tabs.Requests.rows.length, 1);
  assert.deepEqual(h.tabs["Aggregate Insights"].rows.slice(1, 5).map((row) => row[3]),
    [1, 1, 0, 0]);
  assert.deepEqual(h.tabs["Aggregate Insights"].rows.slice(1, 5).map((row) => row[2]),
    Array(4).fill("Suppressed below 10"));
  h.context.runDailyRetention();
  assert.deepEqual(h.tabs["Aggregate Insights"].rows.slice(1, 5).map((row) => row[3]),
    [1, 1, 0, 0]);
  assert.doesNotMatch(JSON.stringify(h.tabs["Aggregate Insights"].rows),
    /ada@example|response123|[a-f0-9]{96}/i);
});
test("an uncertain atomic response cannot duplicate a historical count", () => {
  const h = ready();
  ageRequest(h);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.failures.aggregateAfter = true;
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.tabs.Requests.rows.length, 1);
  h.failures.aggregateAfter = false;
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.tabs["Aggregate Insights"].rows[1][3], 1);
});
test("an atomic failure before the write preserves the request for a bounded retry", () => {
  const h = ready();
  ageRequest(h);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.failures.aggregateBefore = true;
  assert.equal(h.context.runDailyRetention().recovery, "retry_pending");
  assert.equal(h.tabs.Requests.rows.length, 2);
  assert.equal(h.tabs["Aggregate Insights"].rows[1][3], 0);
  h.failures.aggregateBefore = false;
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.tabs["Aggregate Insights"].rows[1][3], 1);
});
test("sharing withdrawal excludes findings from historical aggregation", () => {
  const h = ready();
  h.share();
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.properties.RETENTION_REQUEST_ID = h.tabs.Requests.rows[1][12];
  h.properties.RETENTION_REQUEST_ACTION = "withdraw_share";
  h.context.processIndividualRequestFromProperties();
  ageRequest(h);
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.deepEqual(h.tabs["Aggregate Insights"].rows.slice(1, 5).map((row) => row[3]),
    [1, 1, 0, 0]);
});
test("monthly rotation copies retained records and totals, then trashes only its source", () => {
  const h = ready();
  h.share();
  h.contact();
  ageRequest(h);
  h.metadata.get("new-sheet").createdTime = new Date(Date.now() - 31 * 86400000).toISOString();
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.properties.ROTATION_ENABLED = "true";
  h.tabs["Aggregate Insights"].getRange(2, 4, 4, 1).setValues([[12], [9], [4], [3]]);
  const run = h.context.runDailyRetention();
  assert.equal(run.failures, 0);
  const targetId = h.properties.SHEET_ID;
  assert.notEqual(targetId, "new-sheet");
  assert.equal(h.properties.SETUP_SHEET_ID, targetId);
  assert.equal(h.metadata.get("new-sheet").trashed, true);
  assert.equal(h.metadata.get(targetId).trashed, false);
  const target = h.fileStores.get(targetId);
  assert.equal(target.getSheetByName("Requests").rows.length, 2);
  assert.equal(target.getSheetByName("Results").rows.length, 2);
  assert.deepEqual(target.getSheetByName("Aggregate Insights").rows.slice(1, 5)
    .map((row) => row[3]), [12, 9, 4, 3]);
  assert.equal(h.context.activeVisibilitySpreadsheetUrl(), target.getUrl());
  assert.equal(target.getSheetByName("Retention Log").rows.length, 2);
});
test("failed retirement keeps the new sheet authoritative and retries exact old-file Trash", () => {
  const h = ready();
  h.contact();
  ageRequest(h);
  h.metadata.get("new-sheet").createdTime = new Date(Date.now() - 31 * 86400000).toISOString();
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.properties.ROTATION_ENABLED = "true";
  h.failures.rotationTrash = true;
  assert.equal(h.context.runDailyRetention().recovery, "attention_required");
  const targetId = h.properties.SHEET_ID;
  assert.notEqual(targetId, "new-sheet");
  assert.equal(h.metadata.get("new-sheet").trashed, false);
  assert.equal(h.properties.ROTATION_SOURCE_ID, "new-sheet");
  assert.equal(h.context.runDailyRetention().recovery, "attention_required");
  assert.equal(h.sends.filter((send) =>
    send[1] === "Visibility Check retention needs attention").length, 1);
  h.failures.rotationTrash = false;
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.metadata.get("new-sheet").trashed, true);
  assert.equal(h.properties.ROTATION_SOURCE_ID, "");
  assert.equal(h.properties.SHEET_ID, targetId);
});
test("a lost file-create response is recovered without retaining an orphan", () => {
  const h = ready();
  h.metadata.get("new-sheet").createdTime = new Date(Date.now() - 31 * 86400000).toISOString();
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.properties.ROTATION_ENABLED = "true";
  h.failures.rotationCreateAfter = true;
  assert.equal(h.context.runDailyRetention().recovery, "attention_required");
  assert.equal(h.properties.SHEET_ID, "new-sheet");
  const orphanId = [...h.metadata.keys()].find((id) => id !== "new-sheet");
  assert.ok(orphanId);
  h.failures.rotationCreateAfter = false;
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.metadata.get(orphanId).trashed, true);
  assert.equal(h.properties.ROTATION_SOURCE_ID, "");
  assert.equal(h.properties.SHEET_ID, "new-sheet");
});
test("old unexpired links remain redeemable after a safe spreadsheet rotation", () => {
  const h = ready({ legacy: true });
  const priorToken = "e".repeat(96);
  h.old.rows.push([new Date().toISOString(), "Jo", "jo@example.com", "Other Ltd",
    "prior-response", priorToken, "unused", "", new Date().toISOString(), "",
    new Date(Date.now() + 7 * 86400000).toISOString(), ""]);
  h.metadata.get("new-sheet").createdTime = new Date(Date.now() - 31 * 86400000).toISOString();
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.properties.ROTATION_ENABLED = "true";
  assert.equal(h.context.runDailyRetention().failures, 0);
  assert.equal(h.redeem(priorToken, "f".repeat(64)).ok, true);
  const active = h.fileStores.get(h.properties.SHEET_ID).getSheetByName("Requests");
  assert.equal(active.rows.length, 3);
  assert.equal(h.old.rows[1][6], "redeemed");
});
test("rotation refuses a spreadsheet with unverified sharing", () => {
  const h = ready();
  h.metadata.get("new-sheet").createdTime = new Date(Date.now() - 31 * 86400000).toISOString();
  h.metadata.get("new-sheet").shared = true;
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.properties.ROTATION_ENABLED = "true";
  assert.equal(h.context.runDailyRetention().recovery, "attention_required");
  assert.equal(h.properties.SHEET_ID, "new-sheet");
  assert.equal(h.metadata.size, 1);
});
test("a broken rotation configuration sends one generic fatal alert", () => {
  const h = ready();
  h.properties.ROTATION_SOURCE_ID = "new-sheet";
  h.properties.ROTATION_PENDING_ID = "rotation-2";
  h.properties.SETUP_SHEET_ID = "old-sheet";
  assert.throws(() => h.context.runDailyRetention(), /switch needs recovery/);
  assert.throws(() => h.context.runDailyRetention(), /switch needs recovery/);
  assert.equal(h.sends.filter((send) =>
    send[1] === "Visibility Check cleanup could not run").length, 1);
  assert.doesNotMatch(h.sends.at(-1)[2], /ada@example|response123/);
});
test("a concurrent cleanup cannot obtain the script lock or change records", () => {
  const h = ready();
  h.properties.RETENTION_DELETION_ENABLED = "true";
  h.failures.lock = true;
  const before = JSON.stringify(h.tabs.Requests.rows);
  assert.throws(() => h.context.runDailyRetention(), /busy/);
  assert.equal(JSON.stringify(h.tabs.Requests.rows), before);
});
test("duplicate stable request IDs fail closed before supplier deletion", () => {
  const h = ready();
  ageRequest(h);
  h.tabs.Requests.rows.push([...h.tabs.Requests.rows[1]]);
  h.properties.RETENTION_DELETION_ENABLED = "true";
  const run = h.context.runDailyRetention();
  assert.equal(run.recovery, "attention_required");
  assert.equal(h.tallyCalls.length, 0);
  assert.equal(h.tabs.Requests.rows.length, 3);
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
