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
    const sheet = ledger_(settings.SHEET_ID);
    const rows = records_(sheet);
    const duplicate = rows.find(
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
    const active = rows.find(
      (row) =>
        value_(row, "Email") === submission.email &&
        ["unused", "draft_pending"].includes(value_(row, "Token status")) &&
        Date.parse(value_(row, "Expires at")) > now.getTime(),
    );
    if (active) return plain_("Active request already exists");

    const recent = rows.filter((row) => recentSendAttempt_(row, now.getTime()));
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
    } while (rows.some((row) => value_(row, "Token") === token));
    const expires = new Date(now.getTime() + EXPIRY_DAYS * 86400000);
    const attemptNote = SEND_ATTEMPT_PREFIX + now.toISOString();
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
    const sheet = ledger_(config_().SHEET_ID);
    const record = tokenState_(token, sheet);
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
