import { areas } from "./visibility-check-results.mjs";

const assessmentVersion = "visibility-check-v2-2026-12-03";
const sharingWordingVersion = "visibility-share-2026-12-04-v1";
const contactWordingVersion = "visibility-contact-2026-12-04-v1";

export function sharePayload(answers, tabKey) {
  return {
    tab_key: tabKey,
    assessment_version: assessmentVersion,
    sharing_wording_version: sharingWordingVersion,
    answers: Object.fromEntries(areas.map(({ id }) => [id, answers[id]])),
  };
}

export function contactPayload(tabKey) {
  return { tab_key: tabKey, contact_wording_version: contactWordingVersion };
}

export function activateResultActions(stored, {
  doc = document,
  storage = sessionStorage,
  apiFetch = fetch,
  released = globalThis.WAIA_VISIBILITY_ACTIONS_ENABLED === true,
} = {}) {
  if (!released) return;
  let association;
  try {
    association = JSON.parse(storage.getItem("waia:visibility-association") || "null");
  } catch { /* Result and ordinary enquiry remain available. */ }
  if (!/^[0-9a-f]{64}$/.test(association?.tabKey || "")) return;

  const shareSection = doc.querySelector(".result-share");
  const shareButton = doc.querySelector("#share-findings");
  const shareStatus = doc.querySelector("#share-status");
  const contactButton = doc.querySelector("#request-contact");
  const contactStatus = doc.querySelector("#contact-status");
  const fallback = doc.querySelector("#contact-fallback");
  shareSection.hidden = false;
  contactButton.hidden = false;
  fallback.hidden = true;
  doc.querySelector(".choice-rights").hidden = false;

  async function send(action, payload) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await apiFetch("/api/visibility-check/" + action, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-WAIA-Visibility-Action": "1",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Network request failed");
      const result = await response.json();
      if (result?.ok !== true) throw new Error("Request not recorded");
      return result;
    } finally {
      clearTimeout(timeout);
    }
  }

  shareButton.addEventListener("click", async () => {
    if (shareButton.disabled) return;
    shareButton.disabled = true;
    shareStatus.textContent = "Sharing your findings…";
    try {
      await send("share", sharePayload(stored.answers, association.tabKey));
      shareStatus.textContent =
        "Thanks for sharing your findings. Your answers will help us understand workplace AI challenges and improve the Visibility Check.";
    } catch {
      shareButton.disabled = false;
      shareStatus.textContent = "We couldn't confirm that your findings were shared. Please try again.";
    }
  });

  contactButton.addEventListener("click", async () => {
    if (contactButton.disabled) return;
    contactButton.disabled = true;
    contactStatus.textContent = "Recording your request…";
    try {
      await send("contact", contactPayload(association.tabKey));
      contactStatus.textContent =
        "Thanks for getting in touch. We'll contact you using the email address you provided.";
    } catch {
      contactButton.disabled = false;
      contactStatus.textContent =
        "We couldn't confirm your contact request. Please try again, or use the enquiry link.";
      fallback.hidden = false;
    }
  });
}
