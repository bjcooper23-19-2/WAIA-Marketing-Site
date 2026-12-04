import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { handleRequest } from "../cloudflare/visibility-check-redemption/worker.mjs";
import { contactPayload, sharePayload } from "../assets/js/visibility-check-actions.mjs";

const env = {
  APPS_SCRIPT_REDEMPTION_URL: "https://script.google.com/macros/s/test-deployment_123/exec",
  APPS_SCRIPT_PROXY_SECRET: "b".repeat(64),
  VISIBILITY_ACTIONS_ENABLED: "true",
  WAIA_ACTION_LIMITER: { limit: async () => ({ success: true }) },
};
const token = "a".repeat(96);
const tabKey = "c".repeat(64);
const cookie = "d".repeat(64);
const answers = Object.fromEntries(
  ["tools", "tasks", "managers", "information", "review", "consistency",
    "outcomes", "evidence", "capacity", "action"].map((id) => [id, "visible"]),
);
const upstream = (body = { ok: true }) => async () =>
  Object.defineProperty(Response.json(body), "url", {
    value: "https://script.googleusercontent.com/macros/echo?user_content_key=fictional",
  });
test("approved wording identifiers match browser, Worker and Apps Script", async () => {
  const script = readFileSync(new URL("../automation/visibility-check-access/Code.gs", import.meta.url), "utf8");
  const shared = sharePayload(answers, tabKey);
  const contact = contactPayload(tabKey);
  assert.equal(shared.sharing_wording_version, "visibility-share-2026-12-04-v1");
  assert.equal(contact.contact_wording_version, "visibility-contact-2026-12-04-v1");
  assert.match(script, /PRIVACY_NOTICE_VERSION = "visibility-privacy-v1\.1-2026-12-04"/);
  assert.ok(script.includes(`SHARING_WORDING_VERSION = "${shared.sharing_wording_version}"`));
  assert.ok(script.includes(`CONTACT_WORDING_VERSION = "${contact.contact_wording_version}"`));
  assert.equal((await handleRequest(request("share", shared), env, upstream())).status, 200);
  assert.equal((await handleRequest(request("contact", contact), env, upstream())).status, 200);
});
function request(action, body, { origin = "https://waia.co.uk", binding = cookie, extra = {} } = {}) {
  return new Request("https://waia.co.uk/api/visibility-check/" + action, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      "Sec-Fetch-Site": "same-origin",
      "X-WAIA-Visibility-Action": "1",
      ...(binding ? { Cookie: "waia_vc_binding=" + binding } : {}),
      ...extra,
    },
    body: JSON.stringify(body),
  });
}
test("new actions are disabled by default", async () => {
  const response = await handleRequest(request("contact", {
    tab_key: tabKey, contact_wording_version: "visibility-contact-2026-12-04-v1",
  }), { ...env, VISIBILITY_ACTIONS_ENABLED: "false" }, upstream());
  assert.equal(response.status, 503);
});
test("the edge rejects excess action requests without reaching Apps Script", async () => {
  let calls = 0;
  const response = await handleRequest(request("contact", {
    tab_key: tabKey, contact_wording_version: "visibility-contact-2026-12-04-v1",
  }), { ...env, WAIA_ACTION_LIMITER: { limit: async () => ({ success: false }) } },
  async () => { calls++; return upstream()(); });
  assert.equal(response.status, 429);
  assert.equal(calls, 0);
});
test("associated redemption sets a scoped HttpOnly cookie and never returns credentials", async () => {
  const calls = [];
  const response = await handleRequest(request("redeem", { token, tab_key: tabKey }, {
    binding: null,
  }), env, async (...args) => { calls.push(args); return upstream()(); });
  assert.deepEqual(await response.json(), { ok: true });
  assert.match(response.headers.get("set-cookie"), /HttpOnly; Secure; SameSite=Strict/);
  assert.match(response.headers.get("set-cookie"), /Path=\/api\/visibility-check\//);
  assert.equal(calls[0][0].searchParams.get("action"), "redeem_associated");
  assert.equal(JSON.parse(calls[0][1].body).tab_key, tabKey);
  assert.match(JSON.parse(calls[0][1].body).cookie_secret, /^[0-9a-f]{64}$/);
});
test("legacy redemption remains compatible when association is unavailable", async () => {
  const response = await handleRequest(request("redeem", { token }), env, upstream());
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get("set-cookie"), null);
});
test("share and contact stay independent and forward only scoped fields", async () => {
  const calls = [];
  const fake = async (...args) => { calls.push(args); return upstream()(); };
  const share = await handleRequest(request("share", {
    tab_key: tabKey, assessment_version: "visibility-check-v2-2026-12-03",
    sharing_wording_version: "visibility-share-2026-12-04-v1", answers,
  }), env, fake);
  const contact = await handleRequest(request("contact", {
    tab_key: tabKey, contact_wording_version: "visibility-contact-2026-12-04-v1",
  }), env, fake);
  assert.equal(share.status, 200);
  assert.equal(contact.status, 200);
  assert.equal(calls[0][0].searchParams.get("action"), "share");
  assert.equal(calls[1][0].searchParams.get("action"), "contact");
  assert.equal(Object.hasOwn(JSON.parse(calls[1][1].body), "answers"), false);
});
test("cross-site, missing cookie, extra private notes and oversized bodies fail before upstream", async () => {
  let calls = 0;
  const fake = async () => { calls++; return upstream()(); };
  const body = { tab_key: tabKey, assessment_version: "visibility-check-v2-2026-12-03",
    sharing_wording_version: "visibility-share-2026-12-04-v1", answers };
  const wrongOrigin = await handleRequest(request("share", body, { origin: "https://evil.example" }), env, fake);
  const noCookie = await handleRequest(request("share", body, { binding: null }), env, fake);
  const notes = await handleRequest(request("share", { ...body, notes: "private" }), env, fake);
  const huge = await handleRequest(request("share", { ...body, padding: "x".repeat(5000) }), env, fake);
  assert.equal(wrongOrigin.status, 403);
  assert.equal(noCookie.status, 403);
  assert.equal(notes.status, 400);
  assert.equal(huge.status, 400);
  assert.equal(calls, 0);
});
