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
  "Tally deletion attempts",
  "Access email deletion attempts",
  "Notification deletion status",
  "Notification deletion attempts",
  "Contact withdrawn at",
  "Sharing withdrawn at",
  "Erasure requested at",
  "Result deletion attempts",
  "Request deletion attempts",
  "Recovery alert attempted at",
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
  "Deletion attempts",
];
const RESULT_COL = Object.fromEntries(RESULT_HEADERS.map((name, i) => [name, i]));
const RETENTION_HEADERS = [
  "Run at", "Mode", "Records processed", "Successful removals",
  "Outstanding failures", "Recovery status",
];
const AGGREGATE_HEADERS = ["Measure", "Current retained cohort",
  "Historical anonymised", "Historical count (internal)", "Notes"];
const ROTATION_DAYS = 30;
const MAX_ROTATION_ROWS = 2000;
const VISIBILITY_FILE_MARKER = "waiaVisibilityCheck";
const MAX_DELETE_ATTEMPTS = 3;
const DAY_MS = 86400000;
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
  if (values.ROTATION_SOURCE_ID) {
    const sourceActive = values.SHEET_ID === values.ROTATION_SOURCE_ID &&
      values.SETUP_SHEET_ID === values.SHEET_ID;
    const replacementActive = values.SHEET_ID === values.ROTATION_PENDING_ID &&
      values.SETUP_SHEET_ID === values.SHEET_ID;
    if (!sourceActive && !replacementActive)
      throw new Error("Spreadsheet switch needs recovery");
  }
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
    id = createVisibilityFile_("initial");
    properties.setProperty("SETUP_SHEET_ID", id);
    const created = SpreadsheetApp.openById(id);
    if (!created.getSheetByName("Requests"))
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
  assertVisibilityFile_(id, "initial");
  console.log("Replacement spreadsheet ready; verify Restricted sharing and owner before cutover: " + file.getUrl());
  return file.getUrl();
}

// The file-specific Drive scope is required. No DriveApp or broad Drive scope
// is used. The reviewed manifest must include drive.file before release.
function googleApi_(url, method, body) {
  const response = UrlFetchApp.fetch(url, {
    method,
    contentType: "application/json",
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
    payload: body === undefined ? undefined : JSON.stringify(body),
    muteHttpExceptions: true,
  });
  const code = response.getResponseCode();
  if (code < 200 || code >= 300) throw new Error("Google file operation unverified");
  if (!response.getContentText()) return {};
  try { return JSON.parse(response.getContentText()); }
  catch (_) { throw new Error("Google file response invalid"); }
}

function driveFileUrl_(id, fields) {
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(id || ""))
    throw new Error("Invalid spreadsheet file ID");
  return "https://www.googleapis.com/drive/v3/files/" + id +
    (fields ? "?fields=" + encodeURIComponent(fields) : "");
}

function createVisibilityFile_(source) {
  if (source !== "initial" && !/^[A-Za-z0-9_-]{8,100}$/.test(source || ""))
    throw new Error("Invalid rotation source");
  const created = googleApi_(
    "https://www.googleapis.com/drive/v3/files?fields=id&ignoreDefaultVisibility=true",
    "post", {
      name: "WAIA – Workplace AI Visibility Check",
      mimeType: "application/vnd.google-apps.spreadsheet",
      appProperties: { [VISIBILITY_FILE_MARKER]: source },
    });
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(created.id || ""))
    throw new Error("Created spreadsheet ID unverified");
  return created.id;
}

function visibilityFile_(id) {
  return googleApi_(driveFileUrl_(id,
    "id,mimeType,trashed,shared,owners(emailAddress,me),permissions(type,role,emailAddress),appProperties,createdTime"),
  "get");
}

function assertVisibilityFile_(id, source) {
  const file = visibilityFile_(id);
  if (file.id !== id || file.mimeType !== "application/vnd.google-apps.spreadsheet" ||
      file.trashed || file.shared || !file.appProperties?.[VISIBILITY_FILE_MARKER] ||
      (source && file.appProperties[VISIBILITY_FILE_MARKER] !== source) ||
      !Array.isArray(file.owners) || file.owners.length !== 1 ||
      file.owners[0].me !== true || !file.owners[0].emailAddress ||
      !Array.isArray(file.permissions) || file.permissions.length !== 1 ||
      file.permissions[0].type !== "user" || file.permissions[0].role !== "owner" ||
      file.permissions[0].emailAddress !== file.owners[0].emailAddress)
    throw new Error("Spreadsheet ownership or Restricted sharing unverified");
  return file;
}

function trashVisibilityFile_(id, source) {
  if (visibilityFile_(id).trashed === true) return;
  assertVisibilityFile_(id, source);
  googleApi_(driveFileUrl_(id, "id,trashed"), "patch", { trashed: true });
  if (visibilityFile_(id).trashed !== true)
    throw new Error("Superseded spreadsheet Trash unverified");
}

function activeVisibilitySpreadsheetUrl() {
  const settings = config_();
  retentionSheets_(settings);
  return SpreadsheetApp.openById(settings.SHEET_ID).getUrl();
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
    settings = config_(); // Rotation can switch the active file while waiting for this lock.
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
      extra[REQUEST_EXTRA_HEADERS.indexOf("Notification deletion status")] = "not_applicable";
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
    const current = config_();
    const action = e.parameter.action;
    if (action === "redeem_associated") return json_(redeemAssociated_(body, current));
    if (action === "share") return json_(shareFindings_(body, current));
    if (action === "contact") return json_(requestContact_(body, current));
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
  if (!requestValue_(record, "Notification deletion status"))
    setRequest_(requests, record.row, "Notification deletion status", "not_applicable");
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
  if (requestValue_(record, "Sharing withdrawn at")) return { ok: false };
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
    retention.toISOString(), "active", 0,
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
  if (requestValue_(record, "Contact withdrawn at")) return { ok: false };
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
  if (!["pending", "trash_verified", "absent_verified", "needs_review"].includes(
      requestValue_(record, "Notification deletion status")))
    setRequest_(requests, record.row, "Notification deletion status", "pending");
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
      setRequest_(sheet, record.row, "Notification sent at",
        requestValue_(record, "Notification attempted at") || new Date().toISOString());
      setRequest_(sheet, record.row, "Recovery alert attempted at", "");
      return;
    }
    const results = resultsLedger_(config_().SHEET_ID);
    const shared = resultRecords_(results).some((item) => item.values[RESULT_COL["Request ID"]] === requestId);
    sendContactNotification_(sheet, record.row, requestId, shared);
    if (sheet.getRange(record.row, REQUEST_COL["Notification status"] + 1).getValue() === "sent")
      setRequest_(sheet, record.row, "Recovery alert attempted at", "");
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

// Stage C: the same processor handles scheduled expiry and verified rights
// requests. Destructive work is disabled unless the exact Script Property
// RETENTION_DELETION_ENABLED is "true". Never run it against the old sheet.
function retentionSheets_(settings) {
  if (!settings.SETUP_SHEET_ID || settings.SETUP_SHEET_ID !== settings.SHEET_ID)
    throw new Error("Replacement spreadsheet is not active");
  const file = SpreadsheetApp.openById(settings.SHEET_ID);
  for (const [name, headers] of [
    ["Requests", REQUEST_HEADERS], ["Results", RESULT_HEADERS],
    ["Retention Log", RETENTION_HEADERS], ["Aggregate Insights", AGGREGATE_HEADERS],
  ]) {
    const sheet = file.getSheetByName(name);
    if (!sheet) throw new Error("Missing replacement tab: " + name);
    const actual = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    if (headers.some((header, index) => actual[index] !== header))
      throw new Error("Replacement tab header mismatch: " + name);
  }
  return {
    requests: file.getSheetByName("Requests"),
    results: file.getSheetByName("Results"),
    log: file.getSheetByName("Retention Log"),
    aggregate: file.getSheetByName("Aggregate Insights"),
  };
}

/** Install exactly one time trigger, initially in dry-run mode. The owner must
 * invoke this explicitly during the approved release; this file does not
 * create a trigger when saved or deployed. */
function installDailyRetentionTrigger() {
  const settings = config_();
  retentionSheets_(settings);
  const existing = ScriptApp.getProjectTriggers().filter((trigger) =>
    trigger.getHandlerFunction() === "runDailyRetention");
  if (existing.length > 1) throw new Error("Multiple cleanup triggers; inspect manually");
  if (existing.length === 0)
    ScriptApp.newTrigger("runDailyRetention").timeBased().everyDays(1).create();
  return "One daily cleanup trigger is installed; deletion remains controlled by RETENTION_DELETION_ENABLED";
}

function runDailyRetention() {
  const properties = PropertiesService.getScriptProperties();
  try {
    const result = runRetention_("scheduled", "", "");
    properties.deleteProperty("RETENTION_FATAL_ALERT_AT");
    return result;
  } catch (error) {
    if (!properties.getProperty("RETENTION_FATAL_ALERT_AT")) {
      properties.setProperty("RETENTION_FATAL_ALERT_AT", new Date().toISOString());
      try {
        GmailApp.sendEmail("ben@waia.co.uk", "Visibility Check cleanup could not run",
          "The scheduled Visibility Check cleanup did not finish. Inspect the existing Apps Script Executions and the private sheet before retrying. No respondent details are included.",
          { from: "ben@waia.co.uk", replyTo: "ben@waia.co.uk", name: "Ben Cooper | WAIA" });
      } catch (_) { console.warn("Visibility Check: cleanup alert uncertain"); }
    }
    throw error;
  }
}

/** The owner first verifies the requester in the private Requests sheet, then
 * enters RETENTION_REQUEST_ID and RETENTION_REQUEST_ACTION in Script
 * Properties and runs this no-argument function. Actions: withdraw_share,
 * withdraw_contact, erase. A dry run reports a plan but changes no data. */
function processIndividualRequestFromProperties() {
  const properties = PropertiesService.getScriptProperties();
  const requestId = properties.getProperty("RETENTION_REQUEST_ID");
  const action = properties.getProperty("RETENTION_REQUEST_ACTION");
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/.test(requestId || "") ||
      !["withdraw_share", "withdraw_contact", "erase"].includes(action))
    throw new Error("Set a valid request ID and one supported action first");
  const result = runRetention_("individual", requestId, action);
  if (result.mode === "enabled") {
    properties.deleteProperty("RETENTION_REQUEST_ID");
    properties.deleteProperty("RETENTION_REQUEST_ACTION");
  }
  return result;
}

/** A supplier failure cannot be marked complete by a retry. The owner may
 * explicitly release one bounded retry or, after independently checking the
 * exact item in the supplier UI, record confirmed_absent. */
function reviewRetentionFailureFromProperties() {
  const properties = PropertiesService.getScriptProperties();
  const id = properties.getProperty("RETENTION_REVIEW_REQUEST_ID");
  const operation = properties.getProperty("RETENTION_REVIEW_OPERATION");
  const outcome = properties.getProperty("RETENTION_REVIEW_OUTCOME");
  if (!id || !["tally", "access_email", "notification", "result", "request"].includes(operation) ||
      !["retry", "confirmed_absent"].includes(outcome))
    throw new Error("Set valid retention review properties first");
  if (["result", "request"].includes(operation) && outcome !== "retry")
    throw new Error("Sheet row failures can only be retried");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) throw new Error("Retention review busy");
  try {
    const settings = config_();
    if (settings.RETENTION_DELETION_ENABLED !== "true")
      throw new Error("Deletion is not enabled");
    const sheets = retentionSheets_(settings);
    const sheet = operation === "result" ? sheets.results : sheets.requests;
    if (operation === "result") {
      const matches = resultRecords_(sheet).filter((record) =>
        record.values[RESULT_COL["Request ID"]] === id);
      if (matches.length !== 1 || matches[0].values[RESULT_COL["Deletion status"]] !== "needs_review")
        throw new Error("Result must identify one row awaiting review");
      sheet.getRange(matches[0].row, RESULT_COL["Deletion status"] + 1).setValue("retry");
      sheet.getRange(matches[0].row, RESULT_COL["Deletion attempts"] + 1).setValue(0);
      const parent = newRecords_(sheets.requests).find((row) =>
        requestValue_(row, "Request ID") === id);
      if (parent) setRequest_(sheets.requests, parent.row, "Recovery alert attempted at", "");
      properties.deleteProperty("RETENTION_REVIEW_REQUEST_ID");
      properties.deleteProperty("RETENTION_REVIEW_OPERATION");
      properties.deleteProperty("RETENTION_REVIEW_OUTCOME");
      return "Result retry authorised; run daily cleanup to reconcile";
    }
    const records = newRecords_(sheet).filter((record) =>
      requestValue_(record, "Request ID") === id);
    if (records.length !== 1) throw new Error("Request ID must identify one row");
    if (operation === "request") {
      if (requestValue_(records[0], "Deletion status") !== "needs_review")
        throw new Error("Request row is not awaiting review");
      setRequest_(sheet, records[0].row, "Deletion status", "pending");
      setRequest_(sheet, records[0].row, "Request deletion attempts", 0);
      setRequest_(sheet, records[0].row, "Recovery alert attempted at", "");
      properties.deleteProperty("RETENTION_REVIEW_REQUEST_ID");
      properties.deleteProperty("RETENTION_REVIEW_OPERATION");
      properties.deleteProperty("RETENTION_REVIEW_OUTCOME");
      return "Request retry authorised; run daily cleanup to reconcile";
    }
    const headings = {
      tally: ["Tally deletion status", "Tally deletion attempts"],
      access_email: ["Access email deletion status", "Access email deletion attempts"],
      notification: ["Notification deletion status", "Notification deletion attempts"],
    }[operation];
    if (requestValue_(records[0], headings[0]) !== "needs_review")
      throw new Error("Operation is not awaiting review");
    setRequest_(sheet, records[0].row, headings[0],
      outcome === "retry" ? "pending" : "absent_verified");
    if (outcome === "retry") setRequest_(sheet, records[0].row, headings[1], 0);
    setRequest_(sheet, records[0].row, "Recovery alert attempted at", "");
    properties.deleteProperty("RETENTION_REVIEW_REQUEST_ID");
    properties.deleteProperty("RETENTION_REVIEW_OPERATION");
    properties.deleteProperty("RETENTION_REVIEW_OUTCOME");
    return "Review recorded; run daily cleanup to reconcile the request";
  } finally { lock.releaseLock(); }
}

function requestWrite_(sheet, record, heading, value, enabled) {
  if (!enabled) return;
  if (String(record.values[REQUEST_COL[heading]] ?? "") === String(value)) return;
  setRequest_(sheet, record.row, heading, value);
  record.values[REQUEST_COL[heading]] = value;
}

function resultWrite_(sheet, record, heading, value, enabled) {
  if (!enabled) return;
  if (String(record.values[RESULT_COL[heading]] ?? "") === String(value)) return;
  sheet.getRange(record.row, RESULT_COL[heading] + 1).setValue(value);
  record.values[RESULT_COL[heading]] = value;
}

function dateMs_(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : NaN;
}

function retentionDeadline_(request, result) {
  const erased = requestValue_(request, "Erasure requested at");
  if (erased) return dateMs_(erased);
  const contact = requestValue_(request, "Contact requested at");
  const contactWithdrawn = requestValue_(request, "Contact withdrawn at");
  if (contact && !contactWithdrawn) return addMonthsUtc_(new Date(contact), 12).getTime();
  if (result && !requestValue_(request, "Sharing withdrawn at"))
    return dateMs_(result.values[RESULT_COL["Shared at"]]) + 30 * DAY_MS;
  return dateMs_(value_(request, "Requested at")) + 30 * DAY_MS;
}

function resultDeadline_(request, result) {
  if (requestValue_(request, "Erasure requested at") ||
      requestValue_(request, "Sharing withdrawn at")) return 0;
  const contact = requestValue_(request, "Contact requested at");
  if (contact && !requestValue_(request, "Contact withdrawn at"))
    return addMonthsUtc_(new Date(contact), 12).getTime();
  return dateMs_(result.values[RESULT_COL["Shared at"]]) + 30 * DAY_MS;
}

function applyIndividualAction_(sheets, request, action, now, enabled) {
  if (!enabled) {
    if (action === "withdraw_share" || action === "erase")
      request.values[REQUEST_COL["Sharing withdrawn at"]] = now.toISOString();
    if (action === "withdraw_contact" || action === "erase")
      request.values[REQUEST_COL["Contact withdrawn at"]] = now.toISOString();
    if (action === "erase")
      request.values[REQUEST_COL["Erasure requested at"]] = now.toISOString();
    return;
  }
  if (action === "withdraw_share" || action === "erase")
    requestWrite_(sheets.requests, request, "Sharing withdrawn at", now.toISOString(), true);
  if (action === "withdraw_contact" || action === "erase")
    requestWrite_(sheets.requests, request, "Contact withdrawn at", now.toISOString(), true);
  if (action === "erase") {
    requestWrite_(sheets.requests, request, "Erasure requested at", now.toISOString(), true);
    requestWrite_(sheets.requests, request, "Deletion status", "pending", true);
    requestWrite_(sheets.requests, request, "Association cookie digest", "", true);
    requestWrite_(sheets.requests, request, "Association tab digest", "", true);
    requestWrite_(sheets.requests, request, "Association expires at", "", true);
    requestWrite_(sheets.requests, request, "Token status", "erasure_pending", true);
  }
}

function tallyResponse_(settings, method, responseId) {
  if (!settings.TALLY_API_KEY ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{2,99}$/.test(responseId || "") ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{2,99}$/.test(settings.TALLY_FORM_ID || ""))
    throw new Error("Tally deletion configuration needs review");
  const url = "https://api.tally.so/forms/" +
    encodeURIComponent(settings.TALLY_FORM_ID) + "/submissions/" + encodeURIComponent(responseId);
  return UrlFetchApp.fetch(url, {
    method, muteHttpExceptions: true,
    headers: {
      Authorization: "Bearer " + settings.TALLY_API_KEY,
      "tally-version": "2025-02-01",
      Accept: "application/json",
    },
  });
}

function deleteTallySubmission_(settings, request) {
  const responseId = value_(request, "Tally response ID");
  // The saved webhook was accepted only for TALLY_FORM_ID. Check that exact
  // submission again before touching the supplier copy.
  const before = tallyResponse_(settings, "get", responseId);
  if (before.getResponseCode() === 404) return "absent_verified";
  if (before.getResponseCode() !== 200) throw new Error("Tally precheck failed");
  let payload;
  try { payload = JSON.parse(before.getContentText()); }
  catch (_) { throw new Error("Tally precheck invalid"); }
  if (!payload?.submission || payload.submission.id !== responseId ||
      payload.submission.formId !== settings.TALLY_FORM_ID)
    throw new Error("Tally form or submission mismatch");
  const removed = tallyResponse_(settings, "delete", responseId);
  if (removed.getResponseCode() !== 204) throw new Error("Tally delete unconfirmed");
  const after = tallyResponse_(settings, "get", responseId);
  if (after.getResponseCode() !== 404) throw new Error("Tally absence unconfirmed");
  return "trash_verified";
}

function includesAddress_(header, address) {
  return String(header || "").toLowerCase().split(",").some((part) =>
    part.trim() === address || part.trim().endsWith("<" + address + ">"));
}

function exactAutomatedMessage_(message, request, kind) {
  if (kind === "access_email" && !TOKEN_PATTERN.test(value_(request, "Token") || ""))
    return false;
  const subject = kind === "access_email" ? "Your Workplace AI Visibility Check" :
    "Visibility Check contact request " + requestValue_(request, "Request ID");
  if (message.getSubject() !== subject ||
      !includesAddress_(message.getFrom(), "ben@waia.co.uk")) return false;
  const recipient = kind === "access_email" ? value_(request, "Email") : "ben@waia.co.uk";
  if (!includesAddress_(message.getTo(), recipient)) return false;
  const marker = kind === "access_email"
    ? ACCESS_PAGE_URL + "?token=" + value_(request, "Token")
    : "Request ID: " + requestValue_(request, "Request ID");
  if (!marker || !message.getPlainBody().includes(marker)) return false;
  const reference = kind === "access_email"
    ? dateMs_(value_(request, "Requested at"))
    : dateMs_(requestValue_(request, "Contact requested at"));
  const messageTime = message.getDate().getTime();
  return Number.isFinite(reference) && Math.abs(messageTime - reference) <= 2 * DAY_MS;
}

function findAutomatedMessage_(request, kind) {
  const idColumn = kind === "access_email" ? "Access email message ID" : "Notification message ID";
  const knownId = requestValue_(request, idColumn);
  if (knownId) {
    const known = GmailApp.getMessageById(knownId);
    if (!exactAutomatedMessage_(known, request, kind))
      throw new Error("Saved Gmail message ID mismatch");
    return known;
  }
  const subject = kind === "access_email" ? "Your Workplace AI Visibility Check" :
    "Visibility Check contact request " + requestValue_(request, "Request ID");
  const recipient = kind === "access_email" ? value_(request, "Email") : "ben@waia.co.uk";
  const reference = kind === "access_email" ? dateMs_(value_(request, "Requested at")) :
    dateMs_(requestValue_(request, "Contact requested at"));
  if (!Number.isFinite(reference)) throw new Error("Gmail reference date missing");
  const after = Utilities.formatDate(new Date(reference - 3 * DAY_MS), "UTC", "yyyy/MM/dd");
  const before = Utilities.formatDate(new Date(reference + 4 * DAY_MS), "UTC", "yyyy/MM/dd");
  const query = 'in:anywhere subject:"' + subject + '" to:' + recipient +
    ' after:' + after + ' before:' + before;
  const threads = GmailApp.search(query, 0, 21);
  if (threads.length > 20) throw new Error("Gmail search too broad");
  const matches = [];
  for (const thread of threads) {
    for (const message of thread.getMessages()) {
      if (exactAutomatedMessage_(message, request, kind)) matches.push(message);
    }
  }
  if (matches.length !== 1) throw new Error("Gmail message needs manual review");
  return matches[0];
}

function deleteAutomatedMessage_(sheet, request, kind) {
  const message = findAutomatedMessage_(request, kind);
  const idColumn = kind === "access_email" ? "Access email message ID" : "Notification message ID";
  requestWrite_(sheet, request, idColumn, message.getId(), true);
  SpreadsheetApp.flush();
  if (!message.isInTrash()) message.moveToTrash();
  message.refresh();
  if (!message.isInTrash()) throw new Error("Gmail Trash not confirmed");
  return "trash_verified";
}

function supplierOperation_(sheet, request, statusHeading, attemptsHeading, run, fn) {
  const status = requestValue_(request, statusHeading);
  if (["trash_verified", "absent_verified", "not_applicable"].includes(status)) return true;
  if (status === "needs_review") { run.failures++; run.pendingReview = true; return false; }
  const attempts = Number(requestValue_(request, attemptsHeading) || 0);
  if (attempts >= MAX_DELETE_ATTEMPTS) {
    requestWrite_(sheet, request, statusHeading, "needs_review", run.enabled);
    run.failures++;
    run.attention++;
    run.pendingReview = true;
    run.attentionRows.push(request);
    return false;
  }
  if (!run.enabled) { run.wouldRemove++; return false; }
  // Persist the attempt before the supplier call; an uncertain response still
  // consumes an attempt and cannot create unbounded retries.
  requestWrite_(sheet, request, attemptsHeading, attempts + 1, true);
  SpreadsheetApp.flush();
  try {
    const outcome = fn();
    requestWrite_(sheet, request, statusHeading, outcome, true);
    run.removed++;
    return true;
  } catch (_) {
    const next = attempts + 1 >= MAX_DELETE_ATTEMPTS ? "needs_review" : "retry";
    requestWrite_(sheet, request, statusHeading, next, true);
    run.failures++;
    if (next === "needs_review") {
      run.attention++;
      run.pendingReview = true;
      run.attentionRows.push(request);
    }
    return false;
  }
}

function removeResult_(sheets, request, result, run) {
  if (!run.enabled) { run.wouldRemove++; return false; }
  const attempts = Number(result.values[RESULT_COL["Deletion attempts"]] || 0);
  if (result.values[RESULT_COL["Deletion status"]] === "needs_review") {
    run.failures++;
    run.pendingReview = true;
    return false;
  }
  if (attempts >= MAX_DELETE_ATTEMPTS) {
    resultWrite_(sheets.results, result, "Deletion status", "needs_review", true);
    run.failures++;
    run.attention++;
    run.pendingReview = true;
    if (request) run.attentionRows.push(request);
    return false;
  }
  resultWrite_(sheets.results, result, "Deletion attempts", attempts + 1, true);
  SpreadsheetApp.flush();
  try {
    sheets.results.deleteRow(result.row);
  } catch (_) {
    const next = attempts + 1 >= MAX_DELETE_ATTEMPTS ? "needs_review" : "retry";
    resultWrite_(sheets.results, result, "Deletion status", next, true);
    run.failures++;
    if (next === "needs_review") {
      run.attention++;
      run.pendingReview = true;
      if (request) run.attentionRows.push(request);
    }
    return false;
  }
  run.removed++;
  if (request && requestValue_(request, "Sharing withdrawn at")) {
    try { requestWrite_(sheets.requests, request, "Shared at", "", true); }
    catch (_) { run.failures++; }
  }
  return true;
}

function processRetentionRequest_(sheets, request, settings, run, now) {
  const id = requestValue_(request, "Request ID");
  if (requestValue_(request, "Contact requested at") &&
      ["attempted", "needs_review"].includes(requestValue_(request, "Notification status"))) {
    run.failures++;
    run.pendingReview = true;
    if (!requestValue_(request, "Recovery alert attempted at")) {
      run.attention++;
      run.attentionRows.push(request);
    }
  }
  if (!requestValue_(request, "Notification deletion status") &&
      !requestValue_(request, "Contact requested at")) {
    if (run.enabled)
      requestWrite_(sheets.requests, request, "Notification deletion status", "not_applicable", true);
    else request.values[REQUEST_COL["Notification deletion status"]] = "not_applicable";
  }
  let result = resultRecords_(sheets.results).find((row) =>
    row.values[RESULT_COL["Request ID"]] === id);
  // Keep the sharing event until the request has been counted and removed.
  // A withdrawal is excluded by Sharing withdrawn at.
  const requestDeadline = retentionDeadline_(request, result);
  if (!Number.isFinite(requestDeadline)) {
    run.failures++;
    run.attention++;
    run.attentionRows.push(request);
    return;
  }
  const erase = Boolean(requestValue_(request, "Erasure requested at"));
  const requestDue = erase || requestDeadline <= now.getTime();
  const resultDue = result && (erase || resultDeadline_(request, result) <= now.getTime());
  const tallyDue = erase || dateMs_(value_(request, "Requested at")) + 30 * DAY_MS <= now.getTime();
  const accessReference = dateMs_(value_(request, "Sent at")) ||
    dateMs_(value_(request, "Requested at"));
  const accessDue = erase || accessReference + 30 * DAY_MS <= now.getTime();
  const notificationReference = dateMs_(requestValue_(request, "Notification sent at")) ||
    dateMs_(requestValue_(request, "Notification attempted at")) ||
    dateMs_(requestValue_(request, "Contact requested at"));
  const notificationDue = requestValue_(request, "Notification deletion status") !== "not_applicable" &&
    (requestDue || Number.isFinite(notificationReference) &&
      notificationReference + 30 * DAY_MS <= now.getTime());
  if (requestDue || resultDue || tallyDue || accessDue || notificationDue) run.processed++;

  if (run.enabled) {
    requestWrite_(sheets.requests, request, "Request retention deadline",
      new Date(requestDeadline).toISOString(), true);
    if (dateMs_(requestValue_(request, "Association expires at")) <= now.getTime()) {
      requestWrite_(sheets.requests, request, "Association cookie digest", "", true);
      requestWrite_(sheets.requests, request, "Association tab digest", "", true);
      requestWrite_(sheets.requests, request, "Association expires at", "", true);
    }
    if (dateMs_(value_(request, "Expires at")) <= now.getTime() &&
        value_(request, "Token status") === "unused")
      requestWrite_(sheets.requests, request, "Token status", "expired", true);
    if (requestDue) {
      if (requestValue_(request, "Deletion status") !== "needs_review")
        requestWrite_(sheets.requests, request, "Deletion status", "pending", true);
      requestWrite_(sheets.requests, request, "Association cookie digest", "", true);
      requestWrite_(sheets.requests, request, "Association tab digest", "", true);
      requestWrite_(sheets.requests, request, "Association expires at", "", true);
      requestWrite_(sheets.requests, request, "Token status", "retention_pending", true);
      requestWrite_(sheets.requests, request, "First name", "", true);
      requestWrite_(sheets.requests, request, "Organisation", "", true);
    }
    if (result)
      resultWrite_(sheets.results, result, "Retention deadline",
        new Date(resultDeadline_(request, result)).toISOString(), true);
  }

  if (resultDue) {
    removeResult_(sheets, request, result, run);
    result = resultRecords_(sheets.results).find((row) =>
      row.values[RESULT_COL["Request ID"]] === id);
  }
  if (tallyDue) {
    const done = supplierOperation_(sheets.requests, request,
      "Tally deletion status", "Tally deletion attempts", run,
      () => deleteTallySubmission_(settings, request));
    if (done && run.enabled)
      requestWrite_(sheets.requests, request, "Tally response ID", "", true);
  }
  if (accessDue) {
    const done = supplierOperation_(sheets.requests, request,
      "Access email deletion status", "Access email deletion attempts", run,
      () => deleteAutomatedMessage_(sheets.requests, request, "access_email"));
    if (done && run.enabled) {
      requestWrite_(sheets.requests, request, "Token", "", true);
      requestWrite_(sheets.requests, request, "Notes", "", true);
      requestWrite_(sheets.requests, request, "Access email message ID", "", true);
    }
  }
  if (notificationDue) {
    const done = supplierOperation_(sheets.requests, request,
      "Notification deletion status", "Notification deletion attempts", run,
      () => deleteAutomatedMessage_(sheets.requests, request, "notification"));
    if (done && run.enabled)
      requestWrite_(sheets.requests, request, "Notification message ID", "", true);
  }
  if (!requestDue) return;
  const suppliersDone = ["Tally deletion status", "Access email deletion status",
    "Notification deletion status"].every((heading) =>
    ["trash_verified", "absent_verified", "not_applicable"].includes(requestValue_(request, heading)));
  if (!suppliersDone || result) {
    if (run.enabled && ["trash_verified", "absent_verified"].includes(
        requestValue_(request, "Access email deletion status")))
      requestWrite_(sheets.requests, request, "Email", "", true);
    return;
  }
  if (!run.enabled) { run.wouldRemove++; return; }
  const attempts = Number(requestValue_(request, "Request deletion attempts") || 0);
  if (attempts >= MAX_DELETE_ATTEMPTS) {
    if (requestValue_(request, "Deletion status") !== "needs_review") {
      requestWrite_(sheets.requests, request, "Deletion status", "needs_review", true);
      run.attention++;
      run.pendingReview = true;
      run.attentionRows.push(request);
    }
    run.pendingReview = true;
    run.failures++;
    return;
  }
  requestWrite_(sheets.requests, request, "Request deletion attempts", attempts + 1, true);
  SpreadsheetApp.flush();
  try {
    if (!erase)
      aggregateAndRemoveRequest_(sheets, request);
    else
      sheets.requests.deleteRow(request.row);
    run.removed++;
  } catch (_) {
    // Re-read through the Sheets API: SpreadsheetApp can cache a row removed
    // by the atomic REST batch, and writing to its old index would corrupt
    // the next request. If the read fails, leave recovery to the next run.
    if (!authoritativeRequestExists_(settings.SHEET_ID, id)) {
      // An uncertain API response can follow an atomic successful removal.
      run.removed++;
      return;
    }
    const next = attempts + 1 >= MAX_DELETE_ATTEMPTS ? "needs_review" : "pending";
    requestWrite_(sheets.requests, request, "Deletion status", next, true);
    run.failures++;
    if (next === "needs_review") {
      run.attention++;
      run.pendingReview = true;
      run.attentionRows.push(request);
    }
  }
}

function refreshAggregateInsights_(sheets) {
  const active = newRecords_(sheets.requests).filter((record) =>
    requestValue_(record, "Deletion status") === "active");
  const byId = new Map(active.map((record) => [requestValue_(record, "Request ID"), record]));
  if (byId.size !== active.length || byId.has(""))
    throw new Error("Aggregate source has duplicate or missing request IDs");
  const results = resultRecords_(sheets.results).filter((row) =>
    row.values[RESULT_COL["Deletion status"]] === "active" &&
    byId.has(row.values[RESULT_COL["Request ID"]]) &&
    !requestValue_(byId.get(row.values[RESULT_COL["Request ID"]]), "Sharing withdrawn at"));
  const resultIds = new Set(results.map((row) => row.values[RESULT_COL["Request ID"]]));
  if (resultIds.size !== results.length) throw new Error("Aggregate source has duplicate results");
  const historical = historicalCounts_(sheets.aggregate);
  const measures = ["Access requests", "Access redeemed",
    "Findings voluntarily shared", "Contact requested"];
  const retained = [active.length,
    active.filter((row) => Boolean(value_(row, "Redeemed at"))).length,
    results.length,
    active.filter((row) => Boolean(requestValue_(row, "Contact requested at")) &&
      !requestValue_(row, "Contact withdrawn at")).length];
  const next = measures.map((measure, i) => [measure, retained[i],
    historical[i] >= 10 ? historical[i] : "Suppressed below 10",
    historical[i], i === 2 ? "Voluntary sharers only; not representative of all respondents" :
      "Historical count has no identifiers or date breakdown"]);
  const current = sheets.aggregate.getRange(2, 1, 4, 5).getValues();
  if (next.some((row, i) => row.some((value, j) => value !== current[i][j])))
    sheets.aggregate.getRange(2, 1, 4, 5).setValues(next);
}

function historicalCounts_(sheet) {
  return sheet.getRange(2, 4, 4, 1).getValues().map((row) => {
    const value = row[0] === "" ? 0 : Number(row[0]);
    if (!Number.isSafeInteger(value) || value < 0)
      throw new Error("Historical aggregate needs review");
    return value;
  });
}

// Sheets applies these two subrequests atomically. An uncertain response is
// safe to retry: either the request row still exists and no count changed, or
// the row is gone and the counts were committed. No request ID enters Insights.
function aggregateAndRemoveRequest_(sheets, request) {
  const counts = historicalCounts_(sheets.aggregate);
  const delta = [1, Boolean(value_(request, "Redeemed at")) ? 1 : 0,
    Boolean(requestValue_(request, "Shared at")) &&
      !requestValue_(request, "Sharing withdrawn at") ? 1 : 0,
    Boolean(requestValue_(request, "Contact requested at")) &&
      !requestValue_(request, "Contact withdrawn at") ? 1 : 0];
  const next = counts.map((value, i) => value + delta[i]);
  googleApi_("https://sheets.googleapis.com/v4/spreadsheets/" +
    encodeURIComponent(config_().SHEET_ID) + ":batchUpdate", "post", {
      requests: [
        { updateCells: {
          range: { sheetId: sheets.aggregate.getSheetId(), startRowIndex: 1,
            endRowIndex: 5, startColumnIndex: 3, endColumnIndex: 4 },
          rows: next.map((value) => ({ values: [
            { userEnteredValue: { numberValue: value } },
          ] })),
          fields: "userEnteredValue",
        } },
        { deleteDimension: { range: { sheetId: sheets.requests.getSheetId(),
          dimension: "ROWS", startIndex: request.row - 1, endIndex: request.row } } },
      ],
    });
  SpreadsheetApp.flush();
  if (newRecords_(sheets.requests).some((row) =>
      requestValue_(row, "Request ID") === requestValue_(request, "Request ID")) ||
      historicalCounts_(sheets.aggregate).some((value, i) => value !== next[i]))
    throw new Error("Historical aggregation unverified");
}

function authoritativeRequestExists_(sheetId, requestId) {
  const result = googleApi_("https://sheets.googleapis.com/v4/spreadsheets/" +
    encodeURIComponent(sheetId) + "/values/" +
    encodeURIComponent("Requests!M2:M2002") + "?valueRenderOption=UNFORMATTED_VALUE", "get");
  if (!Array.isArray(result.values) && result.values !== undefined)
    throw new Error("Request reconciliation response invalid");
  return (result.values || []).some((row) => row[0] === requestId);
}

function rotationCandidates_(sourceId) {
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(sourceId || ""))
    throw new Error("Invalid rotation source");
  const query = "appProperties has { key='" + VISIBILITY_FILE_MARKER +
    "' and value='" + sourceId + "' } and trashed=false";
  const result = googleApi_("https://www.googleapis.com/drive/v3/files?q=" +
    encodeURIComponent(query) + "&fields=" +
    encodeURIComponent("nextPageToken,files(id,appProperties,trashed)") +
    "&pageSize=100", "get");
  if (result.nextPageToken || !Array.isArray(result.files) || result.files.length > 1)
    throw new Error("Rotation candidate list needs review");
  return result.files;
}

function clearRotationState_(properties) {
  properties.setProperties({ ROTATION_SOURCE_ID: "", ROTATION_SOURCE_MARKER: "",
    ROTATION_PENDING_ID: "", ROTATION_PHASE: "" }, false);
}

function recoverRotation_(settings) {
  const properties = PropertiesService.getScriptProperties();
  const source = settings.ROTATION_SOURCE_ID;
  if (!source) return false;
  const pending = settings.ROTATION_PENDING_ID;
  if (settings.SHEET_ID === source) {
    // A preparation failed before cutover. Trash only the marked candidate;
    // the source remains authoritative and can accept all customer writes.
    const candidates = pending ? [{ id: pending }] : rotationCandidates_(source);
    for (const candidate of candidates) trashVisibilityFile_(candidate.id, source);
    clearRotationState_(properties);
    return true;
  }
  if (!pending || settings.SHEET_ID !== pending || settings.SETUP_SHEET_ID !== pending)
    throw new Error("Spreadsheet switch needs review");
  assertVisibilityFile_(pending, source);
  trashVisibilityFile_(source, settings.ROTATION_SOURCE_MARKER);
  clearRotationState_(properties);
  return true;
}

function copyVisibilityRows_(source, target, name, headers) {
  const input = source[name];
  const output = target[name];
  const rowCount = input.getLastRow() - 1;
  if (rowCount > MAX_ROTATION_ROWS) throw new Error("Rotation row limit exceeded");
  if (rowCount > 0) {
    const values = input.getRange(2, 1, rowCount, headers.length).getValues();
    output.getRange(2, 1, rowCount, headers.length).setValues(values);
    SpreadsheetApp.flush();
    if (JSON.stringify(output.getRange(2, 1, rowCount, headers.length).getValues()) !==
        JSON.stringify(values)) throw new Error("Rotation copy unverified");
  }
  if (output.getLastRow() !== input.getLastRow())
    throw new Error("Rotation row count mismatch");
}

function prepareRotationFile_(id, source) {
  const file = SpreadsheetApp.openById(id);
  if (!file.getSheetByName("Requests")) file.getSheets()[0].setName("Requests");
  for (const [name, headers] of [
    ["Requests", REQUEST_HEADERS], ["Results", RESULT_HEADERS],
    ["Retention Log", RETENTION_HEADERS], ["Aggregate Insights", AGGREGATE_HEADERS],
  ]) {
    const sheet = file.getSheetByName(name) || file.insertSheet(name);
    if (sheet.getLastRow() > 1) throw new Error("Rotation target is not clean");
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).setNumberFormat("@");
    sheet.setFrozenRows(1);
  }
  assertVisibilityFile_(id, source);
  return retentionSheets_({ SHEET_ID: id, SETUP_SHEET_ID: id });
}

// The only automatic file lifecycle. It runs under the same script lock as
// webhook, redemption, sharing, contact and cleanup. A failed switch leaves
// its source authoritative or its pending old file available for recovery.
function rotateVisibilityFile_(settings, sheets, run, now) {
  if (!run.enabled || settings.ROTATION_ENABLED !== "true") return;
  if (settings.ROTATION_SOURCE_ID) {
    recoverRotation_(settings);
    return;
  }
  if (run.failures || run.pendingReview) return;
  const sourceId = settings.SHEET_ID;
  const source = assertVisibilityFile_(sourceId);
  const created = Date.parse(source.createdTime);
  if (!Number.isFinite(created)) throw new Error("Spreadsheet creation date unverified");
  if (created + ROTATION_DAYS * DAY_MS > now.getTime()) return;
  const requestRows = newRecords_(sheets.requests);
  const resultRows = resultRecords_(sheets.results);
  if (requestRows.length > MAX_ROTATION_ROWS || resultRows.length > MAX_ROTATION_ROWS)
    throw new Error("Rotation row limit exceeded");
  const requestIds = new Set(requestRows.map((row) => requestValue_(row, "Request ID")));
  if (requestIds.size !== requestRows.length || requestIds.has("") ||
      resultRows.some((row) => !requestIds.has(row.values[RESULT_COL["Request ID"]])))
    throw new Error("Rotation source reconciliation failed");
  const properties = PropertiesService.getScriptProperties();
  properties.setProperties({ ROTATION_SOURCE_ID: sourceId,
    ROTATION_SOURCE_MARKER: source.appProperties[VISIBILITY_FILE_MARKER],
    ROTATION_PENDING_ID: "", ROTATION_PHASE: "preparing" }, false);
  const targetId = createVisibilityFile_(sourceId);
  properties.setProperty("ROTATION_PENDING_ID", targetId);
  const target = prepareRotationFile_(targetId, sourceId);
  copyVisibilityRows_(sheets, target, "requests", REQUEST_HEADERS);
  copyVisibilityRows_(sheets, target, "results", RESULT_HEADERS);
  const aggregate = sheets.aggregate.getRange(2, 1, 4, AGGREGATE_HEADERS.length).getValues();
  target.aggregate.getRange(2, 1, 4, AGGREGATE_HEADERS.length).setValues(aggregate);
  SpreadsheetApp.flush();
  if (JSON.stringify(target.aggregate.getRange(2, 1, 4, AGGREGATE_HEADERS.length).getValues()) !==
      JSON.stringify(aggregate)) throw new Error("Rotation aggregates unverified");
  assertVisibilityFile_(targetId, sourceId);
  properties.setProperties({ SHEET_ID: targetId, SETUP_SHEET_ID: targetId,
    ROTATION_PHASE: "switched" }, false);
  retentionSheets_(config_());
  trashVisibilityFile_(sourceId, source.appProperties[VISIBILITY_FILE_MARKER]);
  clearRotationState_(properties);
  run.rotated = true;
}

function sendRetentionAttention_(sheets, run, now) {
  if (!run.enabled || run.attention === 0) return;
  const properties = PropertiesService.getScriptProperties();
  if (run.globalAttention && run.attentionRows.length === 0 &&
      properties.getProperty("RETENTION_GLOBAL_ALERT_AT")) return;
  const unique = [...new Map(run.attentionRows.map((row) =>
    [requestValue_(row, "Request ID"), row])).values()].filter((row) =>
      !requestValue_(row, "Recovery alert attempted at"));
  if (run.attentionRows.length > 0 && unique.length === 0) return;
  for (const row of unique)
    requestWrite_(sheets.requests, row, "Recovery alert attempted at", now.toISOString(), true);
  if (run.globalAttention)
    properties.setProperty("RETENTION_GLOBAL_ALERT_AT", now.toISOString());
  SpreadsheetApp.flush();
  try {
    GmailApp.sendEmail("ben@waia.co.uk", "Visibility Check retention needs attention",
      "A Visibility Check deletion operation needs review. Open the private Requests and Results tabs; check needs_review states, duplicate IDs and orphan rows. No personal details are included in this alert.",
      { from: "ben@waia.co.uk", replyTo: "ben@waia.co.uk", name: "Ben Cooper | WAIA" });
  } catch (_) { console.warn("Visibility Check: retention alert uncertain; inspect private sheet"); }
}

function runRetention_(source, requestId, action) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) throw new Error("Retention busy; retry later");
  try {
    const settings = config_();
    const sheets = retentionSheets_(settings);
    const enabled = settings.RETENTION_DELETION_ENABLED === "true";
    if (enabled && !settings.TALLY_API_KEY)
      throw new Error("TALLY_API_KEY required before enabling deletion");
    const now = new Date();
    const run = { mode: enabled ? "enabled" : "dry_run", enabled,
      processed: 0, removed: 0, wouldRemove: 0, failures: 0, attention: 0,
      pendingReview: false, globalAttention: false,
      attentionRows: [] };
    const requests = newRecords_(sheets.requests);
    const ids = requests.map((record) => requestValue_(record, "Request ID"));
    const resultIds = resultRecords_(sheets.results).map((record) =>
      record.values[RESULT_COL["Request ID"]]);
    if (ids.includes("") || new Set(ids).size !== ids.length ||
        resultIds.includes("") || new Set(resultIds).size !== resultIds.length) {
      run.failures++;
      run.attention++;
      run.pendingReview = true;
      run.globalAttention = true;
    } else {
      const selected = source === "individual"
        ? requests.filter((row) => requestValue_(row, "Request ID") === requestId)
        : requests;
      if (source === "individual" && selected.length !== 1)
        throw new Error("Request ID must identify one row");
      for (const record of selected.sort((a, b) => b.row - a.row)) {
        if (source === "individual") {
          applyIndividualAction_(sheets, record, action, now, enabled);
          processRetentionRequest_(sheets, record, settings, run, now);
        } else {
          try { processRetentionRequest_(sheets, record, settings, run, now); }
          catch (_) {
            run.failures++;
            run.attention++;
            run.pendingReview = true;
            run.attentionRows.push(record);
          }
        }
      }
      if (source === "scheduled") {
        const remaining = new Set(newRecords_(sheets.requests).map((row) =>
          requestValue_(row, "Request ID")));
        for (const orphan of resultRecords_(sheets.results).sort((a, b) => b.row - a.row)) {
          if (!remaining.has(orphan.values[RESULT_COL["Request ID"]])) {
            run.processed++;
            run.failures++;
            run.attention++;
            run.pendingReview = true;
            run.globalAttention = true;
            removeResult_(sheets, null, orphan, run);
          }
        }
      }
      if (enabled) {
        try { refreshAggregateInsights_(sheets); }
        catch (_) {
          run.failures++;
          run.attention++;
          run.pendingReview = true;
          run.globalAttention = true;
        }
      }
    }
    if (source === "scheduled" && enabled) {
      try { rotateVisibilityFile_(settings, sheets, run, now); }
      catch (_) {
        run.failures++;
        run.attention++;
        run.pendingReview = true;
        run.globalAttention = true;
      }
    }
    if (enabled && !run.globalAttention)
      PropertiesService.getScriptProperties().deleteProperty("RETENTION_GLOBAL_ALERT_AT");
    let activeSheets = sheets;
    try {
      const current = config_();
      if (current.SHEET_ID !== settings.SHEET_ID)
        activeSheets = retentionSheets_(current);
    } catch (_) {
      run.failures++;
      run.attention++;
      run.pendingReview = true;
      run.globalAttention = true;
    }
    activeSheets.log.appendRow([now.toISOString(), run.rotated ? "rotation" : run.mode,
      run.processed, run.removed,
      run.failures, run.pendingReview ? "attention_required" : run.failures ? "retry_pending" : "clear"]);
    sendRetentionAttention_(activeSheets, run, now);
    console.log("Visibility Check retention " + run.mode + ": " +
      run.processed + " records, " + run.removed + " removals, " +
      run.failures + " unresolved operations");
    return { mode: run.mode, processed: run.processed, removed: run.removed,
      wouldRemove: run.wouldRemove, failures: run.failures,
      recovery: run.pendingReview ? "attention_required" : run.failures ? "retry_pending" : "clear" };
  } finally { lock.releaseLock(); }
}

// BEGIN GENERATED RESULT RULES
// Generated from assets/js/visibility-check-results.mjs. Do not edit here.
const steps = [
  {
    title: "Visibility",
    intro:
      "Start with what you and your managers know about AI use in your chosen organisation or team.",
  },
  {
    title: "Working practices",
    intro:
      "Consider what information people enter, how they review outputs and whether similar tasks follow a consistent approach.",
  },
  {
    title: "Evidence and value",
    intro:
      "Consider outcomes, the evidence for improvement and how any time saved is used.",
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
    question: "How clearly can you identify which AI tools people use in your organisation or team?",
    options: [
      "We can name the tools in use, the teams using them and recent work examples.",
      "We know some of the tools and have examples, but we don't have the full picture across teams.",
      "We can't reliably identify which tools people use in their work.",
    ],
    none: "We've checked with the people doing the work and confirmed that no one currently uses AI tools in this area.",
    finding: [
      "Your view may omit some teams or tools, making it harder to target guidance where it is needed.",
      "Without a reliable tool inventory, it is difficult to know where guidance or support is needed. This does not establish that tools are being misused.",
    ],
    action:
      "Ask two people who perform a recurring task to name their tools and describe a recent example. Add any missing tools to your existing list.",
    capability: "Use WAIA's AI Baseline and evidence features to establish a clearer starting point for adoption.",
  },
  {
    id: "tasks",
    step: 0,
    label: "Tasks and decisions affected",
    question: "How clearly can you identify the recurring tasks and decisions that AI affects?",
    options: [
      "We can point to recurring tasks, the AI contribution and decisions that still need a person.",
      "We have examples of tasks affected, but haven't followed the work through to the decisions people make.",
      "We can't yet say which recurring tasks or decisions AI affects.",
    ],
    finding: [
      "Individual examples may miss downstream decisions or handovers where AI changes how the task is completed.",
      "A list of tools alone cannot tell you which processes or decisions need support.",
    ],
    action:
      "Map one recurring task from input to final outcome. Mark where AI contributes, where a person decides and who receives the result.",
    capability: "Use practical learning and evidence features to connect AI use to recurring tasks and decisions.",
  },
  {
    id: "managers",
    step: 0,
    label: "Manager visibility",
    question: "How reliably can managers describe recent examples of AI use, including their outcomes?",
    options: [
      "Managers can discuss recent examples, corrections and outcomes with the people doing the work.",
      "Managers hear some examples, but their view depends on informal or uneven reporting.",
      "Managers have little to go on beyond general impressions.",
    ],
    finding: [
      "Informal reporting may favour successful examples, leaving managers without a balanced picture of where support is needed.",
      "Managers may struggle to distinguish isolated successes from repeatable practice without recent examples from their teams.",
    ],
    action:
      "At the next team meeting, compare a manager's account of one recurring AI-assisted task with two recent examples. Record differences and any support needed.",
    capability: "Use organisation-level evidence to support manager conversations about adoption and learning.",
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
      "Guidance alone does not establish whether people can apply it to real inputs. You may be missing opportunities to clarify what information is appropriate.",
      "Without knowing what information is entered and why, you cannot reliably judge whether existing guidance is practical. This is a visibility gap, not proof of unsafe use.",
    ],
    action:
      "Review a sanitised example of the inputs for one recurring task with its owner. Agree which information is appropriate, what must be excluded and where people can ask for help.",
    capability: "Use practical learning and the AI Toolkit to help employees make informed choices about information entered into AI tools.",
  },
  {
    id: "review",
    step: 1,
    label: "Human review and judgement",
    question: "How clearly can you identify who checks AI outputs and makes the final decision?",
    options: [
      "We can name who reviews important outputs, what they check and who makes the final decision.",
      "People check the work, but who checks it, what they check or who decides varies by task.",
      "We can't identify a reliable point where someone checks the work or makes the decision.",
    ],
    finding: [
      "Variation in review may make it harder to reproduce a reliable outcome or explain who is accountable for a decision.",
      "Without a visible review and decision point, it is difficult to establish who is accountable or whether errors would be caught before an output is used.",
    ],
    action:
      "Choose one output used by colleagues or customers. Name the reviewer and decision owner, agree two or three acceptance checks and test them on a recent example.",
    capability: "Build employee capability in checking AI outputs and retaining human judgement through practical learning.",
  },
  {
    id: "consistency",
    step: 1,
    label: "Approaches to similar tasks",
    question: "Have you compared how people approach similar AI-assisted tasks?",
    options: [
      "We've compared similar tasks and can explain which approaches improve the work.",
      "We know people take different approaches, but haven't compared their effect on the work.",
      "We don't know whether people approach similar tasks differently.",
    ],
    finding: [
      "Different approaches may produce different levels of quality or rework. Comparing them can identify practices worth repeating without imposing unnecessary uniformity.",
      "You may be missing useful practices already developed by individual employees, or variations that increase rework.",
    ],
    na: "There are no comparable AI-assisted tasks in our current scope.",
    action:
      "Compare two examples of the same type of task using inputs, review effort and final quality. Record one practice worth repeating or one difference to investigate.",
    capability: "Develop shared approaches through practical learning and reusable guidance in the AI Toolkit.",
  },
  {
    id: "outcomes",
    step: 2,
    label: "Effect on work outcomes",
    question:
      "Can you tell whether AI improves, worsens or leaves task outcomes unchanged?",
    options: [
      "We can describe recent outcomes, including where work improved, worsened or stayed the same.",
      "We have examples of outcomes, but they don't cover all the work AI affects.",
      "We can't yet tell whether AI makes the work better, worse or leaves it unchanged.",
    ],
    finding: [
      "Local improvements may not carry through to the final outcome, particularly when other people must review or correct the output.",
      "Without comparing outcomes, it is difficult to tell whether AI improves the process, shifts effort elsewhere or makes no material difference.",
    ],
    na: "AI isn't currently used in work whose outcomes we can assess.",
    action:
      "Choose one recurring task and compare comparable examples with and without AI. Record final quality, total effort, corrections and any downstream effects.",
    capability: "Use WAIA's evidence features to record examples of outcomes and support further investigation.",
  },
  {
    id: "evidence",
    step: 2,
    label: "Evidence behind improvement claims",
    question: "What evidence supports any improvements you attribute to AI?",
    options: [
      "Improvement claims are supported by work examples that include outcome, checking and rework.",
      "We have examples or impressions, but haven't checked the outcome, checking and rework across the full task.",
      "We can't back up current improvement claims with evidence from the work.",
    ],
    finding: [
      "A faster individual step can still create more checking or rework elsewhere. Your current evidence may not establish a net improvement across the full process.",
      "Improvement claims are difficult to use for investment or scaling decisions until they can be tested against observable outcomes and total effort.",
    ],
    na: "We aren't making an improvement claim about current AI use.",
    action:
      "Choose one improvement claim. Compare a recent AI-assisted example with a comparable baseline, recording final quality, total time and rework. Decide whether the evidence supports repeating the approach.",
    capability: "Use structured evidence to support discussions about improvement claims and their limitations.",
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
      "Reported time savings may overstate usable capacity if checking and rework absorb the benefit.",
      "Without net time savings and an account of how capacity is used, it is difficult to translate efficiency into operational value.",
    ],
    na: "We aren't claiming or expecting time savings from current AI use.",
    action:
      "Track total minutes for comparable examples, including checking and corrections. If time is genuinely saved, agree what priority that capacity supports.",
    capability: "Use indicative capacity evidence to inform discussions about time savings, without treating estimates as proven ROI.",
  },
  {
    id: "action",
    step: 3,
    label: "Ownership and follow-up",
    question:
      "Who acts on opportunities or problems identified through AI use, and checks whether the changes helped?",
    options: [
      "Someone is responsible for acting on findings and checking whether the change helped.",
      "Some findings lead to action, but it isn't always clear who owns the work or checks the result.",
      "We can't identify who acts on findings or checks the result.",
    ],
    finding: [
      "Without consistent ownership, useful findings may remain isolated examples rather than lead to repeatable improvements.",
      "Even useful evidence may not change practice if nobody is responsible for acting on it and reviewing the outcome.",
    ],
    action:
      "Assign one finding to a named owner, agree the change and a measurable outcome, and set a review date within the next month.",
    capability: "Use management visibility and learning evidence to identify where further support or follow-up is needed.",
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
        "You need clearer visibility of inputs, human review and evidence of improvement before deciding what to repeat.",
      introduction:
        "Gaps in visibility of inputs, human review and improvement evidence can make it harder to know which AI-assisted practices are worth repeating. " +
        (answers.capacity === "visible"
          ? "Your reported ability to account for net time savings gives you a useful starting point, but does not establish wider improvement. "
          : "") +
        "Focus on one existing process before extending its use: establish what goes in, who reviews the output and whether the final outcome improves.",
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
      : "These WAIA capabilities can help you act on the findings. They support learning and evidence gathering, not independent verification of business impact.",
    detailsIntro: noUse
      ? "You didn't assess the remaining areas because you confirmed no current AI use here."
      : "Your original responses are retained here for reference, within the scope you assessed.",
  };
}
// END GENERATED RESULT RULES
