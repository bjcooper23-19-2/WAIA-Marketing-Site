const tokenPattern = /^[0-9a-f]{96}$/;
const checkPath = "/workplace-ai-visibility-check/check/";
const redemptionPath = "/api/visibility-check/redeem";
const timeoutMs = 90000;

const title = document.querySelector("#access-title");
const message = document.querySelector("#access-message");
const action = document.querySelector("#access-action");
const status = document.querySelector("#access-status");
const requestLink = document.querySelector("#access-request-link");
const token = new URLSearchParams(location.search).get("token") || "";
const associationStorageKey = "waia:visibility-association";
const actionsReleased = globalThis.WAIA_VISIBILITY_ACTIONS_ENABLED === true;
let tabKey = null;
if (actionsReleased && tokenPattern.test(token)) {
  try {
    const fingerprint = token.slice(-16);
    const previous = JSON.parse(sessionStorage.getItem(associationStorageKey) || "null");
    if (previous?.fingerprint === fingerprint && /^[0-9a-f]{64}$/.test(previous.tabKey)) {
      tabKey = previous.tabKey;
    } else {
      tabKey = [...crypto.getRandomValues(new Uint8Array(32))]
        .map((byte) => byte.toString(16).padStart(2, "0")).join("");
      sessionStorage.setItem(associationStorageKey, JSON.stringify({ fingerprint, tabKey }));
    }
  } catch {
    // Access and the private result remain available without browser storage.
    tabKey = null;
  }
}

const showInactive = () => {
  title.textContent = "This access link is no longer active.";
  message.textContent =
    "This link may be invalid, expired or already used. If you'd still like to do the check, request a new link.";
  action.hidden = true;
  requestLink.hidden = false;
  status.textContent = "";
};

if (!tokenPattern.test(token)) {
  showInactive();
} else {
  title.textContent = "Your Workplace AI Visibility Check is ready.";
  message.textContent =
    "Continue when you're ready. This link works once and expires seven days after you requested it.";
  action.hidden = false;
}

action.addEventListener("click", async () => {
  if (!tokenPattern.test(token) || action.disabled) return;

  action.disabled = true;
  status.textContent = "Opening your check…";
  const slowMessage = setTimeout(() => {
    status.textContent =
      "Still confirming access. This is taking a little longer than usual…";
  }, 3000);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(redemptionPath, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(tabKey ? { "X-WAIA-Visibility-Action": "1" } : {}),
      },
      body: JSON.stringify(tabKey ? { token, tab_key: tabKey } : { token }),
      credentials: "same-origin",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("Redemption request failed");
    const result = await response.json();
    if (result && result.ok === true) {
      location.assign(checkPath);
      return;
    }
    if (result && result.retry === true) {
      action.disabled = false;
      status.textContent = "We couldn't confirm access. Please try again.";
      return;
    }
    if (result && result.ok === false) {
      showInactive();
      return;
    }
    throw new Error("Unexpected redemption response");
  } catch (_) {
    action.disabled = false;
    status.textContent = "We couldn't confirm access. Please try again.";
  } finally {
    clearTimeout(slowMessage);
    clearTimeout(timeout);
  }
});
