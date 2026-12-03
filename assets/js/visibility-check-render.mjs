import { buildResult } from "./visibility-check-results.mjs";

const content = document.querySelector("#results-content");
let stored;
let result;
try {
  stored = JSON.parse(sessionStorage.getItem("waia:visibility-check"));
  result = buildResult(stored.answers);
} catch {
  content.hidden = true;
  document.querySelector("#result-unavailable").hidden = false;
}

function addItem(list, headingText, bodyText) {
  const item = document.createElement("li");
  const heading = document.createElement("h3");
  const body = document.createElement("p");
  heading.textContent = headingText;
  body.textContent = bodyText;
  item.append(heading, body);
  list.append(item);
}

if (result) {
  document.querySelector("#result-headline").textContent = result.headline;
  document.querySelector("#result-introduction").textContent =
    result.introduction;
  const summary = document.querySelector("#visibility-summary");
  for (const area of result.summary) {
    addItem(summary, area.label, area.detail);
    const badge = document.createElement("span");
    badge.className = "status status-" + area.status;
    badge.textContent = area.statusLabel;
    summary.lastElementChild.querySelector("h3").after(badge);
  }
  const findings = document.querySelector("#priority-findings");
  if (result.priorities.length) {
    for (const finding of result.priorities) {
      addItem(findings, finding.title, finding.body);
    }
  } else {
    document.querySelector("#findings-title").textContent =
      "No visibility gap identified";
    document.querySelector("#no-findings").hidden = false;
  }
  const actions = document.querySelector("#recommended-actions");
  for (const action of result.actions) {
    const item = document.createElement("li");
    item.textContent = action.text;
    actions.append(item);
  }
  const capabilities = document.querySelector("#result-capabilities");
  for (const capability of result.capabilities) {
    const item = document.createElement("li");
    item.textContent = capability;
    capabilities.append(item);
  }
  if (!result.capabilities.length) {
    document.querySelector("#capabilities-section").hidden = true;
  }
  for (const key of ["example", "focus"]) {
    if (!stored[key]) continue;
    const destination = document.querySelector("#note-" + key);
    destination.textContent = stored[key];
    destination.closest(".result-note").hidden = false;
  }
  if (!stored.example && !stored.focus)
    document.querySelector("#notes-section").hidden = true;
}
document
  .querySelector("#print-result")
  .addEventListener("click", () => window.print());
