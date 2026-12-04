/**
 * Visibility Check access. Paste this file into a Google Apps Script project.
 * Configure SHEET_ID, WEBHOOK_SECRET, TALLY_FORM_ID and PROXY_SECRET in Script
 * Properties.
 * The script runs as its owner and sends access emails automatically.
 * New sends are limited to 25 attempts per rolling 24 hours, and one per
 * recipient per rolling 24 hours. Uncertain sends require manual review.
 */
const HEADERS = [
  "Requested at",
  "First name",
  "Email",
  "Organisation",
  "Tally response ID",
  "Token",
  "Token status",
  "Draft created at",
  "Sent at",
  "Redeemed at",
  "Expires at",
  "Notes",
];
const COL = Object.fromEntries(HEADERS.map((name, i) => [name, i]));
// The first twelve columns remain in their existing order so the approved
// webhook, email and single-use checks keep their current behaviour.
const REQUEST_EXTRA_HEADERS = [
  "Request ID",
  "Association cookie digest",
  "Association tab digest",
  "Association expires at",
  "Contact requested at",
  "Contact wording version",
  "Notification status",
  "Notification attempted at",
  "Notification sent at",
  "Notification message ID",
  "Shared at",
  "Access email message ID",
  "Request retention deadline",
  "Tally deletion status",
  "Access email deletion status",
  "Deletion status",
];
const REQUEST_HEADERS = [...HEADERS, ...REQUEST_EXTRA_HEADERS];
const REQUEST_COL = Object.fromEntries(REQUEST_HEADERS.map((name, i) => [name, i]));
const ANSWER_IDS = [
  "tools", "tasks", "managers", "information", "review", "consistency",
  "outcomes", "evidence", "capacity", "action",
];
const RESULT_HEADERS = [
  "Request ID", "Shared at", "Assessment version", "Privacy notice version",
  "Sharing wording version", ...ANSWER_IDS,
  "Conclusion", "Priority IDs", "Priority summaries", "Recommended actions",
  "Retention deadline", "Deletion status",
];
const RESULT_COL = Object.fromEntries(RESULT_HEADERS.map((name, i) => [name, i]));
const RETENTION_HEADERS = [
  "Run at", "Mode", "Records processed", "Successful removals",
  "Outstanding failures", "Recovery status",
];
const AGGREGATE_HEADERS = ["Measure", "Current retained cohort", "Notes"];
const ASSOCIATION_HOURS = 24;
const ASSESSMENT_VERSION = "visibility-check-v2-2026-12-03";
const PRIVACY_NOTICE_VERSION = "visibility-privacy-v1.1-2026-12-04";
const SHARING_WORDING_VERSION = "visibility-share-2026-12-04-v1";
const CONTACT_WORDING_VERSION = "visibility-contact-2026-12-04-v1";
const ACCESS_PAGE_URL =
  "https://waia.co.uk/workplace-ai-visibility-check/access/";
const EXPIRY_DAYS = 7;
const SEND_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_SEND_ATTEMPTS = 25;
const SEND_ATTEMPT_PREFIX = "Auto-send attempted at: ";
const TOKEN_PATTERN = /^[0-9a-f]{96}$/;

function authoriseSetup() {
  const sheetId =
    PropertiesService.getScriptProperties().getProperty("SHEET_ID");
  if (!sheetId) throw new Error("Set SHEET_ID first");
  ledger_(sheetId);
  GmailApp.getDrafts();
}

function config_() {
  const values = PropertiesService.getScriptProperties().getProperties();
  for (const key of [
    "SHEET_ID",
    "WEBHOOK_SECRET",
    "TALLY_FORM_ID",
    "PROXY_SECRET",
  ]) {
    if (!values[key]) throw new Error("Missing Script Property: " + key);
  }
  if (values.WEBHOOK_SECRET.length < 32)
    throw new Error("WEBHOOK_SECRET is too short");
  if (values.PROXY_SECRET.length < 32)
    throw new Error("PROXY_SECRET is too short");
  return values;
}

function ledger_(sheetId) {
  const sheet = SpreadsheetApp.openById(sheetId).getSheetByName("Requests");
  if (!sheet) throw new Error("Missing Requests sheet");
  const actual = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  if (HEADERS.some((heading, i) => actual[i] !== heading)) {
    throw new Error("Requests sheet header mismatch");
  }
  return sheet;
}

function newLedger_(sheetId) {
  const sheet = ledger_(sheetId);
  const actual = sheet.getRange(1, 1, 1, REQUEST_HEADERS.length).getValues()[0];
  if (REQUEST_HEADERS.some((heading, i) => actual[i] !== heading)) {
    throw new Error("Replacement Requests sheet header mismatch");
  }
  return sheet;
}

function resultsLedger_(sheetId) {
  const sheet = SpreadsheetApp.openById(sheetId).getSheetByName("Results");
  if (!sheet) throw new Error("Missing Results sheet");
  const actual = sheet.getRange(1, 1, 1, RESULT_HEADERS.length).getValues()[0];
  if (RESULT_HEADERS.some((heading, i) => actual[i] !== heading)) {
    throw new Error("Results sheet header mismatch");
  }
  return sheet;
}

function hasNewSchema_(sheet) {
  const actual = sheet.getRange(1, 1, 1, REQUEST_HEADERS.length).getValues()[0];
  return REQUEST_HEADERS.every((heading, i) => actual[i] === heading);
}

function setRequest_(sheet, row, heading, value) {
  sheet.getRange(row, REQUEST_COL[heading] + 1).setValue(value);
}

function requestValue_(record, heading) {
  return record.values[REQUEST_COL[heading]];
}

function newRecords_(sheet) {
  const last = sheet.getLastRow();
  return last < 2 ? [] : sheet.getRange(2, 1, last - 1, REQUEST_HEADERS.length)
    .getValues().map((values, i) => ({ row: i + 2, values }));
}

function resultRecords_(sheet) {
  const last = sheet.getLastRow();
  return last < 2 ? [] : sheet.getRange(2, 1, last - 1, RESULT_HEADERS.length)
    .getValues().map((values, i) => ({ row: i + 2, values }));
}

/** Run explicitly once in the existing Apps Script project before cutover.
 * It does not change SHEET_ID or a live deployment. The owner must verify the
 * new file's Restricted sharing and ownership in Google Drive before use.
 */
function setupReplacementSpreadsheet() {
  const properties = PropertiesService.getScriptProperties();
  let id = properties.getProperty("SETUP_SHEET_ID");
  if (!id) {
    const created = SpreadsheetApp.create("WAIA – Workplace AI Visibility Check");
    id = created.getId();
    properties.setProperty("SETUP_SHEET_ID", id);
    created.getSheets()[0].setName("Requests");
  }
  const file = SpreadsheetApp.openById(id);
  for (const [name, headers] of [
    ["Requests", REQUEST_HEADERS], ["Results", RESULT_HEADERS],
    ["Retention Log", RETENTION_HEADERS], ["Aggregate Insights", AGGREGATE_HEADERS],
  ]) {
    const sheet = file.getSheetByName(name) || file.insertSheet(name);
    const existing = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    if (existing.some((value) => value !== "") &&
        headers.some((heading, i) => existing[i] !== heading)) {
      throw new Error(name + " has unexpected headers; inspect before retrying");
    }
    if (existing.every((value) => value === ""))
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).setNumberFormat("@");
    sheet.setFrozenRows(1);
  }
  newLedger_(id);
  resultsLedger_(id);
  console.log("Replacement spreadsheet ready; verify Restricted sharing and owner before cutover: " + file.getUrl());
  return file.getUrl();
}

function safeCell_(value) {
  const text = String(value).trim();
  return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
}

function textField_(field, max) {
  if (typeof field !== "string") return "";
  return field
    .replace(/[\r\n\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, max);
}

function escapeHtml_(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseSubmission_(raw, expectedFormId) {
  if (typeof raw !== "string" || raw.length > 50000)
    throw new Error("Invalid payload");
  let event;
  try {
    event = JSON.parse(raw);
  } catch (_) {
    throw new Error("Invalid JSON");
  }
  if (
    event.eventType !== "FORM_RESPONSE" ||
    !event.data ||
    event.data.formId !== expectedFormId ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]{2,99}$/.test(event.data.responseId || "") ||
    !Array.isArray(event.data.fields)
  ) {
    throw new Error("Unexpected submission");
  }
  const labels = ["first name", "work email", "organisation"];
  const found = {};
  for (const field of event.data.fields) {
    if (!field || typeof field.label !== "string") continue;
    const label = field.label.trim().toLowerCase();
    if (!labels.includes(label)) continue;
    if (Object.prototype.hasOwnProperty.call(found, label))
      throw new Error("Duplicate field");
    found[label] = field.value;
  }
  const firstName = textField_(found["first name"], 80);
  const email = textField_(found["work email"], 254).toLowerCase();
  const organisation = textField_(found.organisation, 160);
  if (
    !firstName ||
    !organisation ||
    !/^[a-z0-9][a-z0-9._%+-]*@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)
  ) {
    throw new Error("Missing or invalid contact detail");
  }
  return { responseId: event.data.responseId, firstName, email, organisation };
}

function token_() {
  // Three independently generated UUIDs give a high-entropy, non-PII token.
  return Array.from({ length: 3 }, () =>
    Utilities.getUuid().replace(/-/g, "").toLowerCase(),
  ).join("");
}

function constantTimeEqual_(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  let difference = a.length ^ b.length;
  const count = Math.max(a.length, b.length);
  for (let i = 0; i < count; i++)
    difference |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return difference === 0;
}

function records_(sheet) {
  const last = sheet.getLastRow();
  return last < 2
    ? []
    : sheet
        .getRange(2, 1, last - 1, HEADERS.length)
        .getValues()
        .map((values, i) => ({ row: i + 2, values }));
}

function value_(record, heading) {
  return record.values[COL[heading]];
}

function recentSendAttempt_(record, now) {
  const notes = String(value_(record, "Notes") || "");
  const match = notes.match(/Auto-send attempted at: ([^\s;]+)/);
  const attempt = match ? Date.parse(match[1]) : NaN;
  const sent = Date.parse(value_(record, "Sent at"));
  return [attempt, sent].some(
    (time) => Number.isFinite(time) && time > now - SEND_WINDOW_MS,
  );
}

function doPost(e) {
  if (e && e.parameter && e.parameter.action === "redeem") {
    return redemptionResponse_(e);
  }
  if (e && e.parameter && ["redeem_associated", "share", "contact"].includes(e.parameter.action)) {
    return actionResponse_(e);
  }
  // Apps Script exposes query parameters and POST body, but not HTTP headers.
  // The private webhook URL secret is checked before reading any contact data.
  let settings;
  try {
    settings = config_();
  } catch (_) {
    return plain_("Configuration error");
  }
  if (
    !constantTimeEqual_(
      e && e.parameter && e.parameter.webhook_key,
      settings.WEBHOOK_SECRET,
    )
  ) {
    return plain_("Request rejected");
  }
  if (
    !e.postData ||
    !/^application\/json(?:\s*;|$)/i.test(e.postData.type || "")
  ) {
    return plain_("Invalid payload");
  }
  let submission;
  try {
    submission = parseSubmission_(e.postData.contents, settings.TALLY_FORM_ID);
  } catch (_) {
    return plain_("Invalid payload");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) return plain_("Busy; inspect Tally delivery log");
  try {
    const sheet = settings.SETUP_SHEET_ID === settings.SHEET_ID
      ? newLedger_(settings.SHEET_ID) : ledger_(settings.SHEET_ID);
    const rows = records_(sheet);
    const legacyId = settings.LEGACY_SHEET_ID;
    const legacyRows = legacyId && legacyId !== settings.SHEET_ID
      ? records_(ledger_(legacyId)) : [];
    const allRows = [...rows, ...legacyRows];
    const duplicate = allRows.find(
      (row) => value_(row, "Tally response ID") === submission.responseId,
    );
    if (
      duplicate &&
      Date.parse(value_(duplicate, "Expires at")) <= Date.now()
    ) {
      return plain_("Request expired; submit the form again");
    }
    // Never automatically send an existing request, including old drafts or
    // a previous attempt whose delivery outcome is uncertain.
    if (duplicate) return plain_("Already recorded; inspect ledger if needed");
    const now = new Date();
    const active = allRows.find(
      (row) =>
        value_(row, "Email") === submission.email &&
        ["unused", "draft_pending"].includes(value_(row, "Token status")) &&
        Date.parse(value_(row, "Expires at")) > now.getTime(),
    );
    if (active) return plain_("Active request already exists");

    const recent = allRows.filter((row) => recentSendAttempt_(row, now.getTime()));
    if (recent.length >= MAX_SEND_ATTEMPTS) {
      console.warn("Visibility Check: automatic sending limit reached");
      return plain_("Sending limit reached; inspect Requests sheet");
    }
    if (recent.some((row) => value_(row, "Email") === submission.email)) {
      return plain_("Recent access email attempt already exists");
    }

    let token;
    do {
      token = token_();
    } while (allRows.some((row) => value_(row, "Token") === token));
    const expires = new Date(now.getTime() + EXPIRY_DAYS * 86400000);
    const attemptNote = SEND_ATTEMPT_PREFIX + now.toISOString();
    const newSchema = hasNewSchema_(sheet);
    const extra = Array(REQUEST_EXTRA_HEADERS.length).fill("");
    if (newSchema) {
      extra[REQUEST_EXTRA_HEADERS.indexOf("Request ID")] = Utilities.getUuid();
      extra[REQUEST_EXTRA_HEADERS.indexOf("Request retention deadline")] =
        new Date(now.getTime() + 30 * 86400000).toISOString();
      extra[REQUEST_EXTRA_HEADERS.indexOf("Tally deletion status")] = "pending";
      extra[REQUEST_EXTRA_HEADERS.indexOf("Access email deletion status")] = "pending";
      extra[REQUEST_EXTRA_HEADERS.indexOf("Deletion status")] = "active";
    }
    // Persist the attempt before calling Gmail. The token is usable even if
    // Gmail accepts the email but the subsequent ledger update fails.
    // Keep the existing Draft created at column for historical records.
    sheet.appendRow([
      now.toISOString(),
      safeCell_(submission.firstName),
      safeCell_(submission.email),
      safeCell_(submission.organisation),
      submission.responseId,
      token,
      "unused",
      "",
      "",
      "",
      expires.toISOString(),
      attemptNote + "; delivery outcome not yet confirmed",
      ...(newSchema ? extra : []),
    ]);
    const record = { row: sheet.getLastRow() };
    SpreadsheetApp.flush();
    const link = ACCESS_PAGE_URL + "?token=" + token;
    const greeting = textField_(submission.firstName, 80);
    const body =
      "Hi " +
      greeting +
      ",\n\n" +
      "Thank you for requesting the Workplace AI Visibility Check.\n\n" +
      "You can access it using this link:\n" +
      link +
      "\n\n" +
      "The link is unique to your request and expires after one use or after seven days.\n\n" +
      "Thank you,\n\n" +
      "Ben Cooper\n" +
      "Founder | WAIA\n" +
      "Helping organisations make workplace AI visible, consistent and safe\n" +
      "https://waia.co.uk/\n" +
      "https://www.linkedin.com/in/ben-cooper-72564824/\n\n" +
      "WAIA is a product of Nineteen Point Two Ltd";
    const htmlBody =
      "<p>Hi " +
      escapeHtml_(greeting) +
      ",</p>" +
      "<p>Thank you for requesting the Workplace AI Visibility Check.</p>" +
      '<p><a href="' +
      link +
      '">Open the Workplace AI Visibility Check</a></p>' +
      "<p>The link is unique to your request and expires after one use or after seven days.</p>" +
      "<p>Thank you,</p>" +
      "<p><strong>Ben Cooper</strong><br>" +
      "<strong>Founder | WAIA</strong><br>" +
      "<strong>Helping organisations make workplace AI visible, consistent and safe</strong></p>" +
      '<p><a href="https://waia.co.uk/"><strong>waia.co.uk</strong></a><br>' +
      '<a href="https://www.linkedin.com/in/ben-cooper-72564824/">LinkedIn</a></p>' +
      "<p>WAIA is a product of Nineteen Point Two Ltd</p>";
    GmailApp.sendEmail(
      submission.email,
      "Your Workplace AI Visibility Check",
      body,
      {
        htmlBody,
        from: "ben@waia.co.uk",
        name: "Ben Cooper | WAIA",
        replyTo: "ben@waia.co.uk",
      },
    );
    sheet.getRange(record.row, COL["Sent at"] + 1)
      .setValue(new Date().toISOString());
    sheet.getRange(record.row, COL["Notes"] + 1)
      .setValue(attemptNote + "; accepted by Gmail");
    SpreadsheetApp.flush();
    return plain_("Recorded; access email sent");
  } catch (_) {
    // A failed or uncertain send must be checked manually, never replayed
    // automatically. Do not log contact details or tokens.
    console.warn("Visibility Check: processing failed; manual review required");
    return plain_(
      "Processing failed; inspect Requests sheet and Apps Script execution log",
    );
  } finally {
    lock.releaseLock();
  }
}

function plain_(message) {
  return HtmlService.createHtmlOutput(message);
}

function tokenState_(token, sheet) {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) return "invalid";
  const record = records_(sheet).find((row) => value_(row, "Token") === token);
  if (!record) return "invalid";
  if (
    value_(record, "Token status") !== "unused" ||
    Date.parse(value_(record, "Expires at")) <= Date.now()
  )
    return "inactive";
  return record;
}

function redeemToken_(token) {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token))
    return { ok: false };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) throw new Error("Redemption busy");
  try {
    const settings = config_();
    let sheet = settings.SETUP_SHEET_ID === settings.SHEET_ID
      ? newLedger_(settings.SHEET_ID) : ledger_(settings.SHEET_ID);
    let record = tokenState_(token, sheet);
    if (typeof record !== "object" && settings.LEGACY_SHEET_ID &&
        settings.LEGACY_SHEET_ID !== settings.SHEET_ID) {
      sheet = ledger_(settings.LEGACY_SHEET_ID);
      record = tokenState_(token, sheet);
    }
    if (typeof record !== "object") return { ok: false };
    sheet.getRange(record.row, COL["Token status"] + 1).setValue("redeemed");
    sheet
      .getRange(record.row, COL["Redeemed at"] + 1)
      .setValue(new Date().toISOString());
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function json_(result) {
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function redemptionResponse_(e) {
  if (
    !e.postData ||
    !/^application\/json(?:\s*;|$)/i.test(e.postData.type || "") ||
    typeof e.postData.contents !== "string" ||
    e.postData.contents.length > 1000
  ) {
    return json_({ ok: false });
  }
  let request;
  try {
    request = JSON.parse(e.postData.contents);
  } catch (_) {
    return json_({ ok: false });
  }
  const settings = config_();
  if (
    !request ||
    typeof request !== "object" ||
    !constantTimeEqual_(request.proxy_secret, settings.PROXY_SECRET)
  ) {
    return json_({ ok: false });
  }
  return json_(redeemToken_(request.token));
}

// These actions are inert until the approved coordinated release sets the
// Script Property VISIBILITY_ACTIONS_ENABLED to the exact value "true".
function actionResponse_(e) {
  const settings = config_();
  if (settings.VISIBILITY_ACTIONS_ENABLED !== "true") return json_({ ok: false });
  if (!e.postData || !/^application\/json(?:\s*;|$)/i.test(e.postData.type || "") ||
      typeof e.postData.contents !== "string" || e.postData.contents.length > 5000) {
    return json_({ ok: false });
  }
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (_) { return json_({ ok: false }); }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      !constantTimeEqual_(body.proxy_secret, settings.PROXY_SECRET)) {
    return json_({ ok: false });
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) return json_({ ok: false, retry: true });
  try {
    const action = e.parameter.action;
    if (action === "redeem_associated") return json_(redeemAssociated_(body, settings));
    if (action === "share") return json_(shareFindings_(body, settings));
    if (action === "contact") return json_(requestContact_(body, settings));
    return json_({ ok: false });
  } catch (_) {
    console.warn("Visibility Check: associated action failed; inspect private sheet");
    return json_({ ok: false, retry: true });
  } finally {
    lock.releaseLock();
  }
}

function digest_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value,
    Utilities.Charset.UTF_8).map((byte) => (byte & 255).toString(16).padStart(2, "0")).join("");
}

function addMonthsUtc_(date, months) {
  const result = new Date(date.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

function validSecret_(value) {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function markLegacyRedeemed_(settings, token, now) {
  if (!settings.LEGACY_SHEET_ID || settings.LEGACY_SHEET_ID === settings.SHEET_ID) return;
  const old = ledger_(settings.LEGACY_SHEET_ID);
  const oldRecord = records_(old).find((item) => value_(item, "Token") === token);
  if (oldRecord && value_(oldRecord, "Token status") === "unused") {
    old.getRange(oldRecord.row, COL["Token status"] + 1).setValue("redeemed");
    old.getRange(oldRecord.row, COL["Redeemed at"] + 1).setValue(new Date(now).toISOString());
  }
}

function redeemAssociated_(body, settings) {
  if (!TOKEN_PATTERN.test(body.token || "") || !validSecret_(body.tab_key) ||
      !validSecret_(body.cookie_secret)) return { ok: false };
  const requests = newLedger_(settings.SHEET_ID);
  const now = Date.now();
  const tabDigest = digest_(body.tab_key);
  const cookieDigest = digest_(body.cookie_secret);
  const existingRows = newRecords_(requests);
  let record = existingRows.find((item) => value_(item, "Token") === body.token);
  if (existingRows.some((item) => value_(item, "Token") !== body.token &&
      requestValue_(item, "Association tab digest") === tabDigest &&
      Date.parse(requestValue_(item, "Association expires at")) > now)) return { ok: false };
  if (record) {
    if (value_(record, "Token status") === "redeemed" &&
        requestValue_(record, "Association tab digest") === tabDigest &&
        Date.parse(requestValue_(record, "Association expires at")) > now) {
      // The original success may have been lost after the single-use write.
      setRequest_(requests, record.row, "Association cookie digest", cookieDigest);
      if (!value_(record, "Redeemed at"))
        requests.getRange(record.row, COL["Redeemed at"] + 1).setValue(new Date(now).toISOString());
      markLegacyRedeemed_(settings, body.token, now);
      return { ok: true };
    }
    if (value_(record, "Token status") !== "unused" ||
        Date.parse(value_(record, "Expires at")) <= now) return { ok: false };
    // An earlier attempt may have stored the association before consuming the
    // token. Only the same tab may finish that attempt.
    const pendingTab = requestValue_(record, "Association tab digest");
    if (pendingTab && pendingTab !== tabDigest) return { ok: false };
  } else if (settings.LEGACY_SHEET_ID && settings.LEGACY_SHEET_ID !== settings.SHEET_ID) {
    const old = ledger_(settings.LEGACY_SHEET_ID);
    const oldRecord = tokenState_(body.token, old);
    if (typeof oldRecord !== "object") return { ok: false };
    const first = oldRecord.values.slice(0, HEADERS.length);
    requests.appendRow([...first, ...Array(REQUEST_EXTRA_HEADERS.length).fill("")]);
    record = { row: requests.getLastRow(), values: first };
  } else {
    return { ok: false };
  }
  if (!requestValue_(record, "Request ID"))
    setRequest_(requests, record.row, "Request ID", Utilities.getUuid());
  if (!requestValue_(record, "Request retention deadline"))
    setRequest_(requests, record.row, "Request retention deadline",
      new Date(Date.parse(value_(record, "Requested at")) + 30 * 86400000).toISOString());
  if (!requestValue_(record, "Tally deletion status"))
    setRequest_(requests, record.row, "Tally deletion status", "pending");
  if (!requestValue_(record, "Access email deletion status"))
    setRequest_(requests, record.row, "Access email deletion status", "pending");
  if (!requestValue_(record, "Deletion status"))
    setRequest_(requests, record.row, "Deletion status", "active");
  setRequest_(requests, record.row, "Association cookie digest", cookieDigest);
  setRequest_(requests, record.row, "Association tab digest", tabDigest);
  setRequest_(requests, record.row, "Association expires at",
    new Date(now + ASSOCIATION_HOURS * 3600000).toISOString());
  SpreadsheetApp.flush();
  setRequest_(requests, record.row, "Token status", "redeemed");
  setRequest_(requests, record.row, "Redeemed at", new Date(now).toISOString());
  SpreadsheetApp.flush();
  markLegacyRedeemed_(settings, body.token, now);
  return { ok: true };
}

function associatedRequest_(body, requests) {
  if (!validSecret_(body.tab_key) || !validSecret_(body.cookie_secret)) return null;
  const tabDigest = digest_(body.tab_key);
  const cookieDigest = digest_(body.cookie_secret);
  return newRecords_(requests).find((record) =>
    requestValue_(record, "Association tab digest") === tabDigest &&
    constantTimeEqual_(requestValue_(record, "Association cookie digest"), cookieDigest) &&
    Date.parse(requestValue_(record, "Association expires at")) > Date.now() &&
    value_(record, "Token status") === "redeemed" &&
    requestValue_(record, "Deletion status") === "active") || null;
}

function validatedAnswers_(input) {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).length !== ANSWER_IDS.length ||
      ANSWER_IDS.some((id) => !Object.prototype.hasOwnProperty.call(input, id))) return null;
  try {
    const result = buildResult(input);
    return { values: ANSWER_IDS.map((id) => input[id]), result };
  } catch (_) { return null; }
}

function shareFindings_(body, settings) {
  if (body.assessment_version !== ASSESSMENT_VERSION ||
      body.sharing_wording_version !== SHARING_WORDING_VERSION) return { ok: false };
  const validated = validatedAnswers_(body.answers);
  if (!validated) return { ok: false };
  const requests = newLedger_(settings.SHEET_ID);
  const record = associatedRequest_(body, requests);
  if (!record) return { ok: false };
  const results = resultsLedger_(settings.SHEET_ID);
  const requestId = requestValue_(record, "Request ID");
  const existing = resultRecords_(results).find((item) => item.values[RESULT_COL["Request ID"]] === requestId);
  if (existing) {
    const previous = ANSWER_IDS.map((id) => existing.values[RESULT_COL[id]]);
    if (previous.some((value, i) => value !== validated.values[i])) return { ok: false };
    if (!requestValue_(record, "Shared at"))
      setRequest_(requests, record.row, "Shared at", existing.values[RESULT_COL["Shared at"]]);
    return { ok: true, already: true };
  }
  const sharedAt = new Date();
  const contactAt = requestValue_(record, "Contact requested at");
  const retention = contactAt
    ? addMonthsUtc_(new Date(contactAt), 12)
    : new Date(sharedAt.getTime() + 30 * 86400000);
  const result = validated.result;
  results.appendRow([
    requestId, sharedAt.toISOString(), ASSESSMENT_VERSION, PRIVACY_NOTICE_VERSION,
    SHARING_WORDING_VERSION, ...validated.values, result.headline,
    result.priorities.map((item) => item.id).join(" | "),
    result.priorities.map((item) => item.title + ": " + item.body).join(" | "),
    result.actions.map((item) => item.text).join(" | "),
    retention.toISOString(), "active",
  ]);
  SpreadsheetApp.flush();
  setRequest_(requests, record.row, "Shared at", sharedAt.toISOString());
  setRequest_(requests, record.row, "Request retention deadline", retention.toISOString());
  return { ok: true, already: false };
}

function requestContact_(body, settings) {
  if (body.contact_wording_version !== CONTACT_WORDING_VERSION) return { ok: false };
  const requests = newLedger_(settings.SHEET_ID);
  const record = associatedRequest_(body, requests);
  if (!record) return { ok: false };
  const results = resultsLedger_(settings.SHEET_ID);
  const result = resultRecords_(results).find((item) =>
    item.values[RESULT_COL["Request ID"]] === requestValue_(record, "Request ID"));
  const requestedAt = requestValue_(record, "Contact requested at");
  const requestTime = requestedAt ? new Date(requestedAt) : new Date();
  const retention = addMonthsUtc_(requestTime, 12).toISOString();
  if (!requestedAt)
    setRequest_(requests, record.row, "Contact requested at", requestTime.toISOString());
  setRequest_(requests, record.row, "Contact wording version", CONTACT_WORDING_VERSION);
  setRequest_(requests, record.row, "Request retention deadline", retention);
  if (result) results.getRange(result.row, RESULT_COL["Retention deadline"] + 1).setValue(retention);
  const notificationStatus = requestValue_(record, "Notification status");
  if (!notificationStatus)
    setRequest_(requests, record.row, "Notification status", "pending");
  SpreadsheetApp.flush();
  // A failure before the first send is safe to retry. An attempted send is
  // never replayed automatically, because Gmail may have accepted it.
  if (!notificationStatus || notificationStatus === "pending")
    sendContactNotification_(requests, record.row, requestValue_(record, "Request ID"), Boolean(result));
  return { ok: true, already: Boolean(requestedAt) };
}

function sendContactNotification_(sheet, row, requestId, findingsShared) {
  setRequest_(sheet, row, "Notification status", "attempted");
  setRequest_(sheet, row, "Notification attempted at", new Date().toISOString());
  SpreadsheetApp.flush();
  try {
    GmailApp.sendEmail("ben@waia.co.uk", "Visibility Check contact request " + requestId,
      "A respondent has asked WAIA to contact them.\n\n" +
      "Request ID: " + requestId + "\n" +
      "Findings shared: " + (findingsShared ? "yes" : "no; check again when responding") + "\n\n" +
      "Open the private Requests sheet for their contact details. Do not reply to this notification.",
      { from: "ben@waia.co.uk", replyTo: "ben@waia.co.uk", name: "Ben Cooper | WAIA" });
    setRequest_(sheet, row, "Notification status", "sent");
    setRequest_(sheet, row, "Notification sent at", new Date().toISOString());
  } catch (_) {
    setRequest_(sheet, row, "Notification status", "needs_review");
    console.warn("Visibility Check: contact request recorded; notification needs manual review");
  }
}

/** After inspecting Gmail Sent for this exact request ID, run manually.
 * "found_sent" records a confirmed send; "confirmed_not_sent" retries once.
 */
function reviewContactNotification(requestId, outcome) {
  if (!["found_sent", "confirmed_not_sent"].includes(outcome)) throw new Error("Invalid review outcome");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) throw new Error("Review busy");
  try {
    const sheet = newLedger_(config_().SHEET_ID);
    const record = newRecords_(sheet).find((item) => requestValue_(item, "Request ID") === requestId);
    if (!record || !requestValue_(record, "Contact requested at")) throw new Error("Contact request not found");
    if (requestValue_(record, "Notification status") === "sent") return;
    if (outcome === "found_sent") {
      setRequest_(sheet, record.row, "Notification status", "sent");
      setRequest_(sheet, record.row, "Notification sent at", new Date().toISOString());
      return;
    }
    const results = resultsLedger_(config_().SHEET_ID);
    const shared = resultRecords_(results).some((item) => item.values[RESULT_COL["Request ID"]] === requestId);
    sendContactNotification_(sheet, record.row, requestId, shared);
  } finally {
    lock.releaseLock();
  }
}

/** Apps Script's Run button cannot supply arguments. After inspecting the
 * matching Gmail Sent message, enter the request ID and review outcome in
 * temporary Script Properties, then run this wrapper once. */
function reviewContactNotificationFromProperties() {
  const properties = PropertiesService.getScriptProperties();
  const requestId = properties.getProperty("CONTACT_REVIEW_REQUEST_ID");
  const outcome = properties.getProperty("CONTACT_REVIEW_OUTCOME");
  if (!requestId || !outcome) throw new Error("Set both CONTACT_REVIEW properties first");
  reviewContactNotification(requestId, outcome);
  properties.deleteProperty("CONTACT_REVIEW_REQUEST_ID");
  properties.deleteProperty("CONTACT_REVIEW_OUTCOME");
  console.log("Contact notification review completed; temporary properties cleared");
}

// BEGIN GENERATED RESULT RULES
// Generated from assets/js/visibility-check-results.mjs. Do not edit here.
const steps = [
  {
    title: "Visibility",
    intro:
      "Start with what people and managers know about the work being done.",
  },
  {
    title: "Working practices",
    intro:
      "Look at what goes into AI tools, who checks the work and how people handle similar tasks.",
  },
  {
    title: "Evidence and value",
    intro:
      "Look at what changes in the work, what backs up improvement claims and where any time saved goes.",
  },
  {
    title: "Management action",
    intro:
      "Finish with who acts on what you find and checks whether it helped.",
  },
];

// Each response describes an observable condition. A fourth choice appears only
// where the respondent can reasonably establish that an area is out of scope.
const areas = [
  {
    id: "tools",
    step: 0,
    label: "AI tools in day-to-day work",
    question: "Which AI tools are people using in day-to-day work?",
    options: [
      "We can name the tools in use, the teams using them and recent work examples.",
      "We know some of the tools and have examples, but we don't have the full picture across teams.",
      "We can't reliably identify which tools people use in their work.",
    ],
    none: "We've checked with the people doing the work and confirmed that no one currently uses AI tools in this area.",
    finding: [
      "Some teams or tools may be missing from what you know so far.",
      "You don't yet have a reliable view of which tools people use.",
    ],
    action:
      "Ask people doing one recurring task which AI tools they use and compare their examples with the current tool list.",
    capability: "AI Baseline and evidence of real use",
  },
  {
    id: "tasks",
    step: 0,
    label: "Tasks and decisions affected",
    question: "Which recurring tasks and decisions does AI affect?",
    options: [
      "We can point to recurring tasks, the AI contribution and decisions that still need a person.",
      "We have examples of tasks affected, but haven't followed the work through to the decisions people make.",
      "We can't yet say which recurring tasks or decisions AI affects.",
    ],
    finding: [
      "You have examples, but haven't followed those tasks through to the decisions people make.",
      "You can't yet connect AI use to specific recurring tasks and decisions.",
    ],
    action:
      "Follow one recurring task from input to outcome. Note where AI helps and where a person decides.",
    capability: "Evidence from real workflows",
  },
  {
    id: "managers",
    step: 0,
    label: "Manager visibility",
    question: "How reliably can managers describe recent AI-assisted work?",
    options: [
      "Managers can discuss recent examples, corrections and outcomes with the people doing the work.",
      "Managers hear some examples, but their view depends on informal or uneven reporting.",
      "Managers have little to go on beyond general impressions.",
    ],
    finding: [
      "Managers may be relying on informal updates rather than examples of recurring work.",
      "Managers don't have recent work examples to check against their view.",
    ],
    action:
      "Ask a manager to describe one AI-assisted task, then compare that account with examples from the people doing it.",
    capability: "Evidence for managers",
  },
  {
    id: "information",
    step: 1,
    label: "Information entered into AI tools",
    question:
      "What information do people enter into AI tools, and how do they decide what's appropriate?",
    options: [
      "We can describe what people enter for common tasks and what they check before doing so.",
      "We have some guidance or examples, but can't consistently connect them to what people actually enter.",
      "We can't tell what people enter or how they decide whether it's appropriate.",
    ],
    finding: [
      "You have guidance or examples, but they don't consistently reflect what people enter.",
      "You don't yet know what people enter or how they decide what's appropriate.",
    ],
    action:
      "Look at what people enter for one real task, then agree what's appropriate for that tool and purpose.",
    capability: "Practical guidance tied to work",
  },
  {
    id: "review",
    step: 1,
    label: "Human review and judgement",
    question: "Where do people check AI-assisted work and exercise judgement?",
    options: [
      "We can name who reviews important outputs, what they check and who makes the final decision.",
      "People check the work, but who checks it, what they check or who decides varies by task.",
      "We can't identify a reliable point where someone checks the work or makes the decision.",
    ],
    finding: [
      "People check the work, but who does it or when it happens varies across tasks.",
      "You can't yet point to a reliable check or human decision point.",
    ],
    action:
      "Choose one AI-assisted output other people use. Agree who checks it, what they check and who makes the final decision.",
    capability: "Human review and judgement in workflows",
  },
  {
    id: "consistency",
    step: 1,
    label: "Approaches to similar tasks",
    question: "How do you compare approaches to similar AI-assisted tasks?",
    options: [
      "We've compared similar tasks and can explain which approaches improve the work.",
      "We know people take different approaches, but haven't compared their effect on the work.",
      "We don't know whether people approach similar tasks differently.",
    ],
    finding: [
      "You know people take different approaches, but haven't checked whether they change the result.",
      "You don't yet know whether people handle similar tasks differently.",
    ],
    na: "There are no comparable AI-assisted tasks in our current scope.",
    action:
      "Compare two examples of similar work, including inputs, review and outcomes, before deciding what to repeat.",
    capability: "Shared guidance and repeatable practice",
  },
  {
    id: "outcomes",
    step: 2,
    label: "Effect on work outcomes",
    question:
      "Can you tell whether AI improves, worsens or leaves work outcomes unchanged?",
    options: [
      "We can describe recent outcomes, including where work improved, worsened or stayed the same.",
      "We have examples of outcomes, but they don't cover all the work AI affects.",
      "We can't yet tell whether AI makes the work better, worse or leaves it unchanged.",
    ],
    finding: [
      "You have some examples, but they don't cover all the work AI affects.",
      "You don't yet know whether AI is making the work better or worse, or leaving it unchanged.",
    ],
    na: "AI isn't currently used in work whose outcomes we can assess.",
    action:
      "Compare a recent task outcome with and without AI, including quality, checking and rework.",
    capability: "Evidence of work outcomes",
  },
  {
    id: "evidence",
    step: 2,
    label: "Evidence behind improvement claims",
    question: "If you say AI improves the work, what evidence backs that up?",
    options: [
      "Improvement claims are supported by work examples that include outcome, checking and rework.",
      "We have examples or impressions, but haven't checked the outcome, checking and rework across the full task.",
      "We can't back up current improvement claims with evidence from the work.",
    ],
    finding: [
      "You have some evidence, but it doesn't cover the full task behind an improvement claim.",
      "You can't yet test current improvement claims against evidence from the work.",
    ],
    na: "We aren't making an improvement claim about current AI use.",
    action:
      "Choose one claim that AI improved the work. Write down the outcome, checking and rework that support or challenge it.",
    capability: "Evidence strength and value direction",
  },
  {
    id: "capacity",
    step: 2,
    label: "Time saved and how it's used",
    question:
      "After checking and rework, does AI save time, and where does that time go?",
    options: [
      "We can show how much time AI saves after checking and rework, and what we do with that time.",
      "We hear examples of time saved, but aren't sure how much remains after checking and rework or how it is used.",
      "We don't know whether AI saves time after checking and rework, or what happens to that time.",
    ],
    finding: [
      "Examples of time saved don't yet show what remains after checking and rework, or where it goes.",
      "You don't yet know how much time AI saves after checking and rework, or where that time goes.",
    ],
    na: "We aren't claiming or expecting time savings from current AI use.",
    action:
      "For one recurring task, compare time saved with checking and rework, then decide how to use any time left over.",
    capability: "Indicative capacity evidence",
  },
  {
    id: "action",
    step: 3,
    label: "Ownership and follow-up",
    question:
      "Who acts on opportunities and problems found in AI-assisted work, and checks what happened?",
    options: [
      "Someone is responsible for acting on findings and checking whether the change helped.",
      "Some findings lead to action, but it isn't always clear who owns the work or checks the result.",
      "We can't identify who acts on findings or checks the result.",
    ],
    finding: [
      "Some findings lead to action, but it isn't always clear who follows through or checks the result.",
      "You can't yet identify who acts on findings or checks whether the action helped.",
    ],
    action:
      "Give one person responsibility for a specific finding, agree what to change and set a date to check whether it helped.",
    capability: "Management action on evidence",
  },
];

const labels = {
  visible: "Visible",
  partial: "Partly visible",
  unclear: "Unclear",
  na: "Not applicable",
  none: "No current use confirmed",
};
// Material information, review and evidence gaps lead regardless of positive answers elsewhere.
const priorityOrder = [
  "information",
  "review",
  "evidence",
  "outcomes",
  "capacity",
  "action",
  "managers",
  "tasks",
  "tools",
  "consistency",
];
const hasGap = (answers, id) => ["partial", "unclear"].includes(answers[id]);
const isKnown = (answers, id) => ["visible", "partial"].includes(answers[id]);

function conclusion(answers) {
  if (answers.tools === "none")
    return {
      headline: "You confirmed no current AI use in the work you checked.",
      introduction:
        "That tells you about the work you checked, not every team or what may happen later. Check again when the work changes.",
    };
  if (answers.tools === "unclear" && answers.tasks === "unclear")
    return {
      headline: "You don't yet know where AI enters recurring work.",
      introduction:
        "Start with a real task to find out which tools people use and what work they affect.",
    };
  if (answers.tools === "unclear" && isKnown(answers, "tasks"))
    return {
      headline:
        "You have examples of work AI affects, but not all the tools people use.",
      introduction:
        "Check which tools people used in a recent task before comparing how they work.",
    };
  if (answers.tasks === "unclear" && isKnown(answers, "tools"))
    return {
      headline:
        "You know some AI tools, but not which recurring work they affect.",
      introduction:
        "A tool list won't tell you which tasks and decisions have changed.",
    };
  if (
    hasGap(answers, "information") &&
    hasGap(answers, "review") &&
    hasGap(answers, "evidence")
  )
    return {
      headline:
        "You know AI is in use, but need to check inputs, human review and evidence of improvement.",
      introduction:
        "Follow one task to see what went into the tool, who checked the output and what backs up any claim of improvement.",
    };
  if (
    answers.managers === "unclear" &&
    isKnown(answers, "tools") &&
    isKnown(answers, "tasks") &&
    !hasGap(answers, "information") &&
    !hasGap(answers, "review") &&
    !hasGap(answers, "evidence")
  )
    return {
      headline:
        "You have examples of AI use, but managers can't yet describe the work reliably.",
      introduction:
        "Compare recent examples with what managers can currently tell you.",
    };
  if (hasGap(answers, "information") && hasGap(answers, "review"))
    return {
      headline:
        "You know AI is in use, but need a clearer view of inputs and human review.",
      introduction:
        "Follow one task from what goes into the tool to the person who makes the decision.",
    };
  if (hasGap(answers, "information") && hasGap(answers, "evidence"))
    return {
      headline:
        "You know AI is in use, but need to check inputs and improvement claims.",
      introduction:
        "One work example can show both what went into the tool and what changed in the result.",
    };
  if (hasGap(answers, "review") && hasGap(answers, "evidence"))
    return {
      headline:
        "You need a clearer view of human review and the evidence for improvement.",
      introduction:
        "Check a real output and the review it received before relying on an improvement claim.",
    };
  if (hasGap(answers, "outcomes") && hasGap(answers, "evidence"))
    return {
      headline:
        "You know AI is in use, but can't yet tell how it changes the work.",
      introduction:
        "Compare a result with and without AI, including checking and rework.",
    };
  if (answers.outcomes === "visible" && hasGap(answers, "evidence"))
    return {
      headline:
        "You can describe outcomes, but improvement claims need stronger evidence.",
      introduction:
        "Knowing what happened isn't enough to show that AI caused an improvement.",
    };
  if (hasGap(answers, "information"))
    return {
      headline:
        "You have examples of AI use, but need to check what people put into the tools.",
      introduction:
        "Check the information used in a real task against the guidance people follow.",
    };
  if (hasGap(answers, "review"))
    return {
      headline:
        "You have examples of AI use, but need a clearer view of who checks the work.",
      introduction:
        "For one important output, find out who checks it and who makes the decision.",
    };
  if (hasGap(answers, "outcomes"))
    return {
      headline:
        "You know AI is in use, but its effect on the work is still unclear.",
      introduction:
        "Look at recent outcomes, including work that stayed the same or got worse.",
    };
  if (hasGap(answers, "evidence"))
    return {
      headline:
        "You know AI is in use, but need more evidence for claims that it improves the work.",
      introduction: "Check one claim against the outcome, checking and rework.",
    };
  if (hasGap(answers, "capacity"))
    return {
      headline:
        "You know AI is in use, but not how much time it saves overall or where that time goes.",
      introduction:
        "Time saved in one step may disappear once you include checking and rework.",
    };
  if (hasGap(answers, "action"))
    return {
      headline:
        "You can see the work, but follow-up on findings is less clear.",
      introduction:
        "Give someone responsibility for a finding and agree when to check what changed.",
    };
  if (hasGap(answers, "consistency"))
    return {
      headline:
        "You can see AI-assisted work, but haven't compared approaches to similar tasks.",
      introduction:
        "Compare real examples before deciding which approach to repeat.",
    };
  if (hasGap(answers, "managers"))
    return {
      headline:
        "You know AI is being used, but managers have an uneven view of the work.",
      introduction:
        "Use recent examples from the people doing the work to check what managers know.",
    };
  if (hasGap(answers, "tasks"))
    return {
      headline:
        "You know the AI tools, but haven't fully traced the tasks and decisions they affect.",
      introduction:
        "Follow a recurring task through to the decision someone makes.",
    };
  if (hasGap(answers, "tools"))
    return {
      headline:
        "You have examples of work AI affects, but not all the tools people use.",
      introduction:
        "Check which tools people use for those tasks across teams.",
    };
  return {
    headline: "You have a clear view of the areas you assessed today.",
    introduction:
      "Keep checking the evidence and test whether a specific change improves the work.",
  };
}

function buildResult(answers) {
  const noUse = answers?.tools === "none";
  if (
    !answers ||
    areas.some(({ id, na }) =>
      noUse
        ? id !== "tools" && answers[id] !== "na"
        : !["visible", "partial", "unclear", ...(na ? ["na"] : [])].includes(
            answers[id],
          ),
    )
  ) {
    throw new Error("Complete each question before viewing your result.");
  }
  const summary = areas.map((area) => ({
    id: area.id,
    label: area.label,
    status: answers[area.id],
    statusLabel:
      noUse && area.id !== "tools" ? "Not assessed" : labels[answers[area.id]],
    detail: noUse
      ? area.id === "tools"
        ? area.none
        : null
      : answers[area.id] === "na"
        ? area.na
        : area.options[
            ["visible", "partial", "unclear"].indexOf(answers[area.id])
          ],
  }));
  const gaps = noUse ? [] : areas.filter(({ id }) => hasGap(answers, id));
  gaps.sort(
    (a, b) => priorityOrder.indexOf(a.id) - priorityOrder.indexOf(b.id),
  );
  const priorities = gaps.slice(0, 3).map((area) => ({
    id: area.id,
    title: area.label + ": " + labels[answers[area.id]].toLowerCase(),
    body: area.finding[answers[area.id] === "partial" ? 0 : 1],
    action: area.action,
    capability: area.capability,
  }));
  const actions = priorities.length
    ? priorities.map(({ id, action }) => ({ id, text: action }))
    : noUse
      ? [
          {
            id: "reconfirm",
            text: "Check from time to time with team leads and people doing recurring work whether AI use has started here.",
          },
          {
            id: "record",
            text: "If AI use starts, note the tool, the task, what people enter and where a person decides before assessing its effect.",
          },
        ]
      : [
          {
            id: "maintain",
            text: "Review recent examples with the people doing the work so managers' view stays current.",
          },
          {
            id: "test",
            text: "Test one way to improve a recurring task, including the outcome, checking and rework.",
          },
          {
            id: "followup",
            text: "Look at the evidence again and decide whether the change is worth repeating.",
          },
        ];
  const capabilityAreas = priorities.length
    ? priorities
    : noUse
      ? [areas[0]]
      : [...["evidence", "outcomes", "action"], ...areas.map(({ id }) => id)]
          .map((id) => areas.find((area) => area.id === id))
          .filter((area) => answers[area.id] === "visible")
          .filter(
            (area, index, list) =>
              list.findIndex(({ id }) => id === area.id) === index,
          )
          .slice(0, 3);
  const capabilities = [
    ...new Set(capabilityAreas.map(({ capability }) => capability)),
  ];
  return {
    ...conclusion(answers),
    noUse,
    summary,
    priorities,
    actions,
    capabilities,
    noFindingTitle: noUse
      ? "What to check next"
      : "Keep the current view useful",
    noFindingText: noUse
      ? "You didn't answer the later questions because you confirmed no current AI use in this area. Those unanswered areas aren't evidence of a problem."
      : "You marked every applicable area visible. Keep checking that your view matches the work.",
    capabilityIntro: noUse
      ? "A baseline can help you check what changes if AI use starts here."
      : "These parts of WAIA relate to the findings and next steps above.",
    detailsIntro: noUse
      ? "You didn't assess the remaining areas because you confirmed no current AI use here."
      : "These are the answers you chose about the work as you see it today.",
  };
}
// END GENERATED RESULT RULES
