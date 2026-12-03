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
    const choices = area.na ? [...options, "na"] : options;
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
          : ["Visible", "Partly visible", "Unclear"][choiceIndex];
      const description = document.createElement("span");
      description.textContent =
        value === "na" ? area.na : area.options[choiceIndex];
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
  if (focus) sections[index].querySelector("h2").focus();
}
function validateStep() {
  for (const fieldset of sections[current].querySelectorAll(
    "fieldset[data-question]",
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
back.addEventListener("click", () => showStep(current - 1, true));
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!validateStep()) return;
  if (current < steps.length - 1) {
    showStep(current + 1, true);
    return;
  }
  const data = new FormData(form);
  const answers = Object.fromEntries(areas.map(({ id }) => [id, data.get(id)]));
  buildResult(answers);
  try {
    sessionStorage.setItem(
      "waia:visibility-check",
      JSON.stringify({
        answers,
        example: String(data.get("example") || "")
          .trim()
          .slice(0, 180),
        focus: String(data.get("focus") || "")
          .trim()
          .slice(0, 180),
      }),
    );
  } catch {
    error.textContent =
      "Your browser could not keep this result for the next page. Please allow session storage and try again.";
    error.hidden = false;
    error.focus();
    return;
  }
  location.assign("/workplace-ai-visibility-check/results/");
});
showStep(0);
