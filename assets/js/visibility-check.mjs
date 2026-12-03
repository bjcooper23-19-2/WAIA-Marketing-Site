import { areas, steps, buildResult } from "./visibility-check-results.mjs";

const form = document.querySelector("#visibility-form");
const progress = document.querySelector("#check-progress");
const progressBar = document.querySelector("#check-progress-bar");
const error = document.querySelector("#check-error");
const next = document.querySelector("#check-next");
const back = document.querySelector("#check-back");
const options = ["visible", "partial", "unclear"];
let current = 0;

for (const [index, step] of steps.entries()) {
  const section = document.createElement("section");
  section.className = "check-step";
  section.dataset.step = String(index + 1);
  const heading = document.createElement("h2");
  heading.tabIndex = -1;
  heading.textContent = step.title;
  const intro = document.createElement("p");
  intro.className = "step-intro";
  intro.textContent = step.intro;
  section.append(heading, intro);
  for (const area of areas.filter(({ step: areaStep }) => areaStep === index)) {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "check-question";
    fieldset.dataset.question = area.id;
    const legend = document.createElement("legend");
    legend.textContent = area.question;
    fieldset.append(legend);
    const choices = area.none
      ? [...options, "none"]
      : area.na
        ? [...options, "na"]
        : options;
    for (const [choiceIndex, value] of choices.entries()) {
      const label = document.createElement("label");
      label.className = "check-option";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = area.id;
      input.value = value;
      const text = document.createElement("span");
      const kind = document.createElement("strong");
      kind.textContent =
        value === "na"
          ? "Not applicable"
          : value === "none"
            ? "No current use confirmed"
            : ["Visible", "Partly visible", "Unclear"][choiceIndex];
      const description = document.createElement("span");
      description.textContent =
        value === "na"
          ? area.na
          : value === "none"
            ? area.none
            : area.options[choiceIndex];
      text.append(kind, description);
      label.append(input, text);
      fieldset.append(label);
    }
    section.append(fieldset);
  }
  if (index === steps.length - 1) {
    for (const [name, title, hint] of [
      [
        "example",
        "Workflow you had in mind",
        "Optional private note. Name a recurring task you may want to discuss.",
      ],
      [
        "focus",
        "Next action to remember",
        "Optional private note. Record a conversation or check to start.",
      ],
    ]) {
      const label = document.createElement("label");
      label.className = "check-note";
      label.textContent = title;
      const small = document.createElement("small");
      small.textContent = hint;
      const input = document.createElement("input");
      input.type = "text";
      input.name = name;
      input.maxLength = 180;
      label.append(small, input);
      section.append(label);
    }
  }
  form.insertBefore(section, document.querySelector(".check-controls"));
}

const sections = [...form.querySelectorAll(".check-step")];
const noUseNotice = document.createElement("p");
noUseNotice.className = "no-use-notice";
noUseNotice.hidden = true;
noUseNotice.setAttribute("role", "status");
noUseNotice.textContent =
  "The rest of the questions are about AI-assisted work. As you've confirmed no current use here, you can go straight to your result. The unanswered areas won't be treated as gaps.";
sections[0].querySelector('[data-question="tools"]').after(noUseNotice);

function noUseSelected() {
  return form.querySelector('input[name="tools"]:checked')?.value === "none";
}

function updateNoUse() {
  const noUse = noUseSelected();
  noUseNotice.hidden = !noUse;
  for (const fieldset of sections[0].querySelectorAll(
    "fieldset[data-question]",
  )) {
    if (fieldset.dataset.question !== "tools") fieldset.hidden = noUse;
  }
  if (current === 0) {
    progress.textContent = noUse
      ? "Visibility · no current use confirmed"
      : "Step 1 of " + steps.length + " · " + steps[0].title;
    progressBar.value = noUse ? steps.length : 1;
    next.textContent = noUse ? "See my result" : "Next step";
  }
  error.hidden = true;
}

function showStep(index, focus = false) {
  current = index;
  sections.forEach((section, position) => {
    section.hidden = position !== index;
  });
  progress.textContent =
    "Step " + (index + 1) + " of " + steps.length + " · " + steps[index].title;
  progressBar.value = index + 1;
  back.hidden = index === 0;
  next.textContent = index === steps.length - 1 ? "See my result" : "Next step";
  error.hidden = true;
  if (index === 0) updateNoUse();
  if (focus) sections[index].querySelector("h2").focus();
}
function validateStep() {
  for (const fieldset of sections[current].querySelectorAll(
    "fieldset[data-question]:not([hidden])",
  )) {
    if (!fieldset.querySelector("input:checked")) {
      error.textContent =
        "Choose an answer for each question before continuing.";
      error.hidden = false;
      fieldset.querySelector("input").focus();
      return false;
    }
  }
  return true;
}
form.addEventListener("change", (event) => {
  if (event.target.name === "tools") updateNoUse();
});
back.addEventListener("click", () => showStep(current - 1, true));
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!validateStep()) return;
  const noUse = current === 0 && noUseSelected();
  if (!noUse && current < steps.length - 1) {
    showStep(current + 1, true);
    return;
  }
  const data = new FormData(form);
  const answers = Object.fromEntries(
    areas.map(({ id }) => [id, noUse && id !== "tools" ? "na" : data.get(id)]),
  );
  buildResult(answers);
  try {
    sessionStorage.setItem(
      "waia:visibility-check",
      JSON.stringify({
        answers,
        example: String(noUse ? "" : data.get("example") || "")
          .trim()
          .slice(0, 180),
        focus: String(noUse ? "" : data.get("focus") || "")
          .trim()
          .slice(0, 180),
      }),
    );
  } catch {
    error.textContent =
      "Your browser couldn't keep this result for the next page. Allow session storage and try again.";
    error.hidden = false;
    error.focus();
    return;
  }
  location.assign("/workplace-ai-visibility-check/results/");
});
showStep(0);
