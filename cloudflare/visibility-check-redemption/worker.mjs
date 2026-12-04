const basePath = "/api/visibility-check/";
const paths = {
  [basePath + "redeem"]: "redeem",
  [basePath + "share"]: "share",
  [basePath + "contact"]: "contact",
};
const tokenPattern = /^[0-9a-f]{96}$/;
const secretPattern = /^[0-9a-f]{64}$/;
const appsScriptPattern =
  /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
const contentPath = "/macros/echo";
const cookieName = "waia_vc_binding";
const origin = "https://waia.co.uk";

const responseLocation = (response) => {
  try {
    const url = new URL(response.url);
    if (url.hostname === "script.google.com" && /\/exec$/.test(url.pathname))
      return { hostname: "script.google.com", path_category: "apps-script-exec" };
    if (url.hostname === "script.googleusercontent.com" && url.pathname === contentPath)
      return { hostname: "script.googleusercontent.com", path_category: "content-service-echo" };
  } catch (_) { /* A failed fetch may have no URL. */ }
  return { hostname: "other-or-unknown", path_category: "other-or-unknown" };
};
const logUpstreamFailure = (category, response, length = null) => {
  const location = response ? responseLocation(response) :
    { hostname: "unavailable", path_category: "unavailable" };
  const mimeType = response?.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  console.warn("visibility-check upstream failure", {
    error_category: category, status: response?.status ?? null, ...location,
    content_type: ["application/json", "text/html", "text/plain"].includes(mimeType)
      ? mimeType : "other-or-unknown",
    response_length: length ?? (Number(response?.headers.get("content-length")) || null),
  });
};
const jsonResponse = (value, status = 200, headers = {}) => Response.json(value, {
  status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers },
});
const actionsEnabled = (env) => env.VISIBILITY_ACTIONS_ENABLED === "true";
const validConfiguration = (env) =>
  typeof env.APPS_SCRIPT_REDEMPTION_URL === "string" &&
  appsScriptPattern.test(env.APPS_SCRIPT_REDEMPTION_URL) &&
  typeof env.APPS_SCRIPT_PROXY_SECRET === "string" &&
  env.APPS_SCRIPT_PROXY_SECRET.length >= 32;
const exactKeys = (value, keys) => value && typeof value === "object" &&
  !Array.isArray(value) && Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));

async function boundedText(stream, limit) {
  const reader = stream?.getReader();
  if (!reader) throw new Error("Empty body");
  let length = 0;
  let body = "";
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) { await reader.cancel(); throw new Error("Body too large"); }
    body += decoder.decode(value, { stream: true });
  }
  return body + decoder.decode();
}
function cookieSecret(request) {
  const item = (request.headers.get("cookie") || "").split(";")
    .map((part) => part.trim()).find((part) => part.startsWith(cookieName + "="));
  const value = item?.slice(cookieName.length + 1);
  return secretPattern.test(value || "") ? value : null;
}
function randomSecret() {
  return [...crypto.getRandomValues(new Uint8Array(32))]
    .map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function allowedBrowserAction(request) {
  const site = request.headers.get("sec-fetch-site");
  return request.headers.get("origin") === origin &&
    (!site || site === "same-origin") &&
    request.headers.get("x-waia-visibility-action") === "1";
}
function validBody(action, body) {
  if (action === "redeem") return (
    exactKeys(body, ["token"]) && tokenPattern.test(body.token) ||
    exactKeys(body, ["token", "tab_key"]) &&
      tokenPattern.test(body.token) && secretPattern.test(body.tab_key)
  );
  if (action === "contact") return exactKeys(body, ["tab_key", "contact_wording_version"]) &&
    secretPattern.test(body.tab_key) &&
    body.contact_wording_version === "visibility-contact-2026-12-04-v1";
  if (action !== "share" || !exactKeys(body,
      ["tab_key", "assessment_version", "sharing_wording_version", "answers"]) ||
      !secretPattern.test(body.tab_key) ||
      body.assessment_version !== "visibility-check-v2-2026-12-03" ||
      body.sharing_wording_version !== "visibility-share-2026-12-04-v1" ||
      !body.answers || typeof body.answers !== "object" || Array.isArray(body.answers)) return false;
  const ids = ["tools", "tasks", "managers", "information", "review", "consistency",
    "outcomes", "evidence", "capacity", "action"];
  return Object.keys(body.answers).length === ids.length &&
    ids.every((id) => Object.hasOwn(body.answers, id) &&
      typeof body.answers[id] === "string" && body.answers[id].length <= 7);
}
async function fetchResult(url, payload, fetchUpstream) {
  let upstream;
  try {
    upstream = await fetchUpstream(url, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(payload), redirect: "follow",
    });
  } catch (_) { logUpstreamFailure("post_fetch_failed"); return null; }
  if (upstream.status !== 200) {
    logUpstreamFailure("unexpected_final_status", upstream); return null;
  }
  if (!/^application\/json(?:\s*;|$)/i.test(upstream.headers.get("content-type") || "")) {
    logUpstreamFailure("unexpected_final_type", upstream); return null;
  }
  const declared = Number(upstream.headers.get("content-length") || 0);
  if (declared > 1000) { logUpstreamFailure("final_body_too_large", upstream, declared); return null; }
  let body = "";
  let length = 0;
  try {
    const reader = upstream.body?.getReader();
    if (!reader) throw new Error("Empty response");
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 1000) {
        await reader.cancel(); logUpstreamFailure("final_body_too_large", upstream, length); return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  } catch (_) { logUpstreamFailure("invalid_final_body", upstream, length); return null; }
  let result;
  try { result = JSON.parse(body); }
  catch (_) { logUpstreamFailure("invalid_final_body", upstream, length); return null; }
  if (!result || typeof result !== "object" || Array.isArray(result) ||
      typeof result.ok !== "boolean" ||
      Object.keys(result).some((key) => !["ok", "already", "retry"].includes(key)) ||
      ("already" in result && typeof result.already !== "boolean") ||
      ("retry" in result && typeof result.retry !== "boolean")) {
    logUpstreamFailure("invalid_final_shape", upstream, length); return null;
  }
  return result;
}
export async function handleRequest(request, env, fetchUpstream = fetch) {
  const action = paths[new URL(request.url).pathname];
  if (!action) return jsonResponse({ ok: false }, 404);
  if (request.method !== "POST") return jsonResponse({ ok: false }, 405, { Allow: "POST" });
  if (action !== "redeem" && !actionsEnabled(env)) return jsonResponse({ ok: false }, 503);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || ""))
    return jsonResponse({ ok: false }, 400);
  const limit = action === "share" ? 4000 : 1000;
  if (Number(request.headers.get("content-length") || 0) > limit)
    return jsonResponse({ ok: false }, 400);
  let body;
  try { body = JSON.parse(await boundedText(request.body, limit)); }
  catch (_) { return jsonResponse({ ok: false }, 400); }
  if (!validBody(action, body)) return jsonResponse({ ok: false }, 400);
  const associated = action !== "redeem" || (actionsEnabled(env) && "tab_key" in body);
  if (associated && !allowedBrowserAction(request)) return jsonResponse({ ok: false }, 403);
  if (actionsEnabled(env)) {
    if (!env.WAIA_ACTION_LIMITER?.limit) return jsonResponse({ ok: false }, 503);
    // Cloudflare keeps only a short-lived, approximate edge counter here.
    // The IP value is neither logged nor forwarded to Apps Script.
    const key = action + ":" + (request.headers.get("cf-connecting-ip") || "unknown");
    const { success } = await env.WAIA_ACTION_LIMITER.limit({ key });
    if (!success) return jsonResponse({ ok: false }, 429);
  }
  const binding = action === "redeem" && associated
    ? cookieSecret(request) || randomSecret() : cookieSecret(request);
  if (action !== "redeem" && !binding) return jsonResponse({ ok: false }, 403);
  if (!validConfiguration(env)) return jsonResponse({ ok: false }, 503);
  const upstreamUrl = new URL(env.APPS_SCRIPT_REDEMPTION_URL);
  upstreamUrl.searchParams.set("action", associated
    ? action === "redeem" ? "redeem_associated" : action : "redeem");
  const payload = { ...body, proxy_secret: env.APPS_SCRIPT_PROXY_SECRET };
  if (associated) payload.cookie_secret = binding;
  const result = await fetchResult(upstreamUrl, payload, fetchUpstream);
  if (!result) return jsonResponse({ ok: false }, 502);
  const headers = action === "redeem" && associated && result.ok
    ? { "Set-Cookie": cookieName + "=" + binding +
        "; Path=" + basePath + "; Max-Age=86400; HttpOnly; Secure; SameSite=Strict" }
    : {};
  return jsonResponse(result, 200, headers);
}
export default { fetch(request, env) { return handleRequest(request, env); } };
