export const steps = [
  {
    title: "Visibility",
    intro: "Start with what people and managers can describe about real work.",
  },
  {
    title: "Working practices",
    intro: "Consider information, judgement and how similar work is done.",
  },
  {
    title: "Evidence and value",
    intro: "Look at outcomes, the evidence behind claims and net capacity.",
  },
  {
    title: "Management action",
    intro: "Finish with who acts on what you find.",
  },
];

// Each response describes an observable condition. A fourth choice appears only
// where the respondent can reasonably establish that an area is out of scope.
export const areas = [
  {
    id: "tools",
    step: 0,
    label: "AI tools in day-to-day work",
    question: "Which AI tools are people using in day-to-day work?",
    options: [
      "We can name the tools in use, the teams using them and recent work examples.",
      "We know some tools and examples, but the picture is incomplete across teams.",
      "We cannot reliably identify which tools people use in their work.",
    ],
    action:
      "Ask people doing one recurring task which AI tools they use and compare their examples with the current tool list.",
    capability: "AI Baseline and evidence of real use",
  },
  {
    id: "tasks",
    step: 0,
    label: "Tasks and decisions affected",
    question: "Which recurring tasks and decisions does AI affect?",
    options: [
      "We can point to recurring tasks, the AI contribution and decisions that still need a person.",
      "We have examples of affected tasks, but have not traced the full work or decision points.",
      "We cannot yet say which recurring work or decisions AI affects.",
    ],
    action:
      "Map one recurring workflow from input to outcome, including where AI contributes and a person decides.",
    capability: "Evidence from real workflows",
  },
  {
    id: "managers",
    step: 0,
    label: "Manager visibility",
    question: "How reliably can managers describe recent AI-assisted work?",
    options: [
      "Managers can discuss recent examples, corrections and outcomes with the people doing the work.",
      "Managers hear some examples, but their view depends on informal or uneven reporting.",
      "Managers have little dependable evidence beyond general impressions.",
    ],
    action:
      "Compare a manager's account of one AI-assisted workflow with recent examples from the people doing it.",
    capability: "Evidence for managers",
  },
  {
    id: "information",
    step: 1,
    label: "Information entered into AI tools",
    question:
      "What information enters AI tools, and how is appropriate use decided?",
    options: [
      "We can describe the information used in common tasks and the expectations people apply before entering it.",
      "We have some guidance or examples, but cannot consistently connect them to actual inputs.",
      "We cannot tell what information people enter or how they decide whether it is appropriate.",
    ],
    action:
      "Trace the inputs to one real AI-assisted task and agree what information is appropriate for that tool and purpose.",
    capability: "Practical guidance tied to work",
  },
  {
    id: "review",
    step: 1,
    label: "Human review and judgement",
    question: "Where do people check AI-assisted work and exercise judgement?",
    options: [
      "We can name who reviews important outputs, what they check and who makes the final decision.",
      "Checking happens, but the reviewer, checks or decision point vary by person or task.",
      "We cannot identify a dependable review or human decision point.",
    ],
    action:
      "For one output used by others, name the reviewer, the checks and the person responsible for the final decision.",
    capability: "Human review and judgement in workflows",
  },
  {
    id: "consistency",
    step: 1,
    label: "Approaches to similar tasks",
    question: "How do you compare approaches to similar AI-assisted tasks?",
    options: [
      "We have compared similar tasks and can explain which differences improve the work.",
      "We know approaches differ, but have not compared their effect on the work.",
      "We do not know whether approaches to similar tasks differ.",
    ],
    na: "There are no comparable AI-assisted tasks in our current scope.",
    action:
      "Compare two examples of similar work, including inputs, review and outcomes, before deciding what to repeat.",
    capability: "Shared guidance and repeatable practice",
  },
  {
    id: "outcomes",
    step: 2,
    label: "Effect on work outcomes",
    question:
      "Can you tell whether AI improves, worsens or leaves work outcomes unchanged?",
    options: [
      "We can describe recent outcomes, including where work improved, worsened or stayed the same.",
      "We have outcome examples, but do not have a balanced view across the work affected.",
      "We cannot yet tell what happens to outcomes when AI is used.",
    ],
    na: "AI is not currently used in work whose outcomes we can assess.",
    action:
      "Compare a recent task outcome with and without AI, including quality, checking and rework.",
    capability: "Evidence of work outcomes",
  },
  {
    id: "evidence",
    step: 2,
    label: "Evidence behind improvement claims",
    question: "What supports claims that AI improves the work?",
    options: [
      "Improvement claims are supported by work examples that include outcome, checking and rework.",
      "We have examples or impressions, but the evidence does not yet cover the full task.",
      "We cannot substantiate current improvement claims with work evidence.",
    ],
    na: "We are not making an improvement claim about current AI use.",
    action:
      "Take one improvement claim and record the outcome, checking and rework that support or challenge it.",
    capability: "Evidence strength and value direction",
  },
  {
    id: "capacity",
    step: 2,
    label: "Net capacity and its use",
    question:
      "After checking and rework, is capacity gained and where does it go?",
    options: [
      "We can identify net capacity after checking and rework, and how it is deliberately used.",
      "We hear time-saved examples, but the net gain or its subsequent use is only partly clear.",
      "We do not know whether AI releases net capacity or what happens to it.",
    ],
    na: "We have no current capacity-gain claim or expectation to assess.",
    action:
      "For one recurring task, compare time saved with checking and rework, then decide where any net capacity should go.",
    capability: "Indicative capacity evidence",
  },
  {
    id: "action",
    step: 3,
    label: "Ownership and follow-up",
    question:
      "Who owns action on opportunities and problems found in AI-assisted work?",
    options: [
      "A named owner acts on findings and reviews whether the change helped.",
      "Some findings lead to action, but ownership or follow-up is inconsistent.",
      "We cannot identify who acts on findings or checks the result.",
    ],
    action:
      "Assign one owner to a specific finding, agree the next change and set a date to review its effect.",
    capability: "Management action on evidence",
  },
];

const labels = {
  visible: "Visible",
  partial: "Partly visible",
  unclear: "Unclear",
  na: "Not applicable",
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

export function buildResult(answers) {
  if (
    !answers ||
    areas.some(
      ({ id, na }) =>
        !["visible", "partial", "unclear", ...(na ? ["na"] : [])].includes(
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
    statusLabel: labels[answers[area.id]],
    detail:
      answers[area.id] === "na"
        ? area.na
        : area.options[
            ["visible", "partial", "unclear"].indexOf(answers[area.id])
          ],
  }));
  const gaps = areas.filter(({ id }) =>
    ["partial", "unclear"].includes(answers[id]),
  );
  gaps.sort(
    (a, b) => priorityOrder.indexOf(a.id) - priorityOrder.indexOf(b.id),
  );
  const priorities = gaps.slice(0, 3).map((area) => ({
    id: area.id,
    title: area.label + ": " + labels[answers[area.id]].toLowerCase(),
    body: area.options[answers[area.id] === "partial" ? 1 : 2],
    action: area.action,
    capability: area.capability,
  }));
  const headline = priorities.length
    ? priorities[0].title.split(":")[0] + " needs a closer look."
    : "You can describe the applicable areas of AI-assisted work.";
  const introduction = priorities.length
    ? "These findings reflect the areas you marked partly visible or unclear. Visible answers describe what you can see; they do not prove effectiveness, safety or compliance."
    : "Keep the current evidence up to date and test where the work could improve. Visibility alone does not prove effectiveness, safety or compliance.";
  const actions = priorities.length
    ? priorities.map(({ id, action }) => ({ id, text: action }))
    : [
        {
          id: "maintain",
          text: "Review recent work examples with the people doing the work so the management view stays current.",
        },
        {
          id: "test",
          text: "Test one opportunity to improve a recurring workflow, including outcome, checking and rework.",
        },
        {
          id: "followup",
          text: "Revisit the evidence and decide whether the change is worth repeating.",
        },
      ];
  const capabilityAreas = priorities.length
    ? priorities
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
  return { headline, introduction, summary, priorities, actions, capabilities };
}
