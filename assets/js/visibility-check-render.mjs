import { buildResult } from "./visibility-check-results.mjs";
import { meetingGuide } from "./visibility-check-guide.mjs";
import { activateResultActions } from "./visibility-check-actions.mjs";

const content = document.querySelector("#results-content");
let stored;
let result;
try {
  stored = JSON.parse(sessionStorage.getItem("waia:visibility-check"));
  result = buildResult(stored.answers);
} catch {
  document.querySelector("#result-unavailable").hidden = false;
}

function addStatus(area, destination) {
  const status = document.createElement("span");
  status.className = "status status-" + area.status;
  status.textContent = area.statusLabel;
  destination.append(status);
}

if (result) {
  const guide = meetingGuide(result);
  document.querySelector("#first-step").textContent = guide.step;
  document.querySelector("#meeting-question").textContent = guide.question;
  if (result.noUse)
    document.querySelector("#discussion-intro").textContent =
      "Bring one task and we’ll help you decide what to check if AI use starts.";
  document.querySelector("#result-headline").textContent = result.headline;
  document.querySelector("#result-introduction").textContent =
    result.introduction;
  document.querySelector("#details-intro").textContent = result.detailsIntro;
  document.querySelector("#capabilities-intro").textContent =
    result.capabilityIntro;

  const summary = document.querySelector("#visibility-summary");
  const detailed = document.querySelector("#answer-details-list");
  for (const area of result.summary) {
    const brief = document.createElement("li");
    const briefLabel = document.createElement("strong");
    briefLabel.textContent = area.label;
    brief.append(briefLabel);
    addStatus(area, brief);
    summary.append(brief);

    const item = document.createElement("li");
    const heading = document.createElement("h3");
    heading.textContent = area.label;
    item.append(heading);
    addStatus(area, item);
    if (area.detail) {
      const detail = document.createElement("p");
      detail.textContent = area.detail;
      item.append(detail);
    }
    detailed.append(item);
  }

  const findings = document.querySelector("#priority-findings");
  if (result.priorities.length) {
    for (const finding of result.priorities) {
      const item = document.createElement("li");
      const heading = document.createElement("h3");
      heading.textContent = finding.title;
      const body = document.createElement("p");
      body.textContent = finding.body;
      const action = document.createElement("p");
      action.className = "finding-action";
      const actionLabel = document.createElement("strong");
      actionLabel.textContent = "Action: ";
      action.append(actionLabel, document.createTextNode(finding.action));
      item.append(heading, body, action);
      findings.append(item);
    }
  } else {
    document.querySelector("#findings-title").textContent =
      result.noFindingTitle;
    const explanation = document.querySelector("#no-findings");
    explanation.textContent = result.noFindingText;
    explanation.hidden = false;
    const actions = document.querySelector("#maintenance-actions");
    for (const action of result.actions) {
      const item = document.createElement("li");
      item.textContent = action.text;
      actions.append(item);
    }
    actions.hidden = false;
  }

  const capabilities = document.querySelector("#result-capabilities");
  for (const capability of result.capabilities) {
    const item = document.createElement("li");
    item.textContent = capability;
    capabilities.append(item);
  }
  if (!result.capabilities.length)
    document.querySelector("#capabilities-section").hidden = true;

  let hasNotes = false;
  for (const key of ["example", "focus"]) {
    if (!stored[key]) continue;
    hasNotes = true;
    const destination = document.querySelector("#note-" + key);
    destination.textContent = stored[key];
    destination.closest(".result-note").hidden = false;
  }
  document.querySelector("#notes-details").hidden = !hasNotes;

  // Move focus without changing the URL or invoking either optional action.
  const discussion = document.querySelector("#discuss-title");
  document
    .querySelector('a[href="#discuss-title"]')
    .addEventListener("click", (event) => {
      event.preventDefault();
      discussion.focus({ preventScroll: true });
      discussion.scrollIntoView();
    });
  content.hidden = false;
  activateResultActions(stored);
}

document
  .querySelector("#print-result")
  .addEventListener("click", () => window.print());
