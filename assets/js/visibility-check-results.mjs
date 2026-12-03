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
    none: "We have checked with the people doing the work and confirmed no current AI tool use in this scope.",
    finding: [
      "Some teams or tools may be absent from the current picture.",
      "A reliable view of current tool use has not been established.",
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
    finding: [
      "Examples exist, but the decision points across full recurring tasks are not yet traced.",
      "AI use cannot yet be connected to specific recurring work and decisions.",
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
    finding: [
      "A manager's account may depend on informal reporting rather than repeatable work examples.",
      "Managers lack recent work evidence on which to base a dependable view.",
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
    finding: [
      "Guidance and examples are not yet connected consistently to actual inputs.",
      "Actual inputs and the basis for deciding what is appropriate remain unknown.",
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
    finding: [
      "Checks occur, but their ownership or timing is not consistent across tasks.",
      "The current answers do not locate a dependable human review or decision point.",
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
    finding: [
      "Different approaches are known, but their effect on the work has not been compared.",
      "It is not yet known whether similar tasks are handled in different ways.",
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
    finding: [
      "Some outcome examples exist, but they do not yet cover the affected work.",
      "The direction of change to work outcomes has not been established.",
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
    finding: [
      "The basis for improvement claims is incomplete across the full task.",
      "Current improvement claims cannot yet be tested against work evidence.",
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
    finding: [
      "Time-saved examples do not yet establish the net gain or its use.",
      "Net capacity and its destination have not been established.",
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
    finding: [
      "Some findings prompt action, but ownership or review is inconsistent.",
      "No clear ownership and review process for findings is visible.",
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
  none: "No current use confirmed",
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
const hasGap = (answers, id) => ["partial", "unclear"].includes(answers[id]);
const isKnown = (answers, id) => ["visible", "partial"].includes(answers[id]);

function conclusion(answers) {
  if (answers.tools === "none")
    return {
      headline: "No current AI use was confirmed in the work you checked.",
      introduction:
        "That is a finding about this scope, not evidence about every team or future use. Revisit it when the work changes.",
    };
  if (answers.tools === "unclear" && answers.tasks === "unclear")
    return {
      headline: "Where AI enters recurring work is still uncertain.",
      introduction:
        "Tool use and affected tasks both need a real work example before wider conclusions can be drawn.",
    };
  if (answers.tools === "unclear" && isKnown(answers, "tasks"))
    return {
      headline:
        "Affected work is described, but the AI tools involved are uncertain.",
      introduction:
        "Trace the tools used in a recent task before comparing working practices.",
    };
  if (answers.tasks === "unclear" && isKnown(answers, "tools"))
    return {
      headline:
        "Some AI tools are known, but the work they affect is not yet mapped.",
      introduction:
        "A tool list cannot show which recurring tasks and decisions have changed.",
    };
  if (
    hasGap(answers, "information") &&
    hasGap(answers, "review") &&
    hasGap(answers, "evidence")
  )
    return {
      headline:
        "AI use is identified, but its information, review and evidence trail needs checking.",
      introduction:
        "A single workflow can connect what entered the tool, who checked the output and what supports any improvement claim.",
    };
  if (
    answers.managers === "unclear" &&
    isKnown(answers, "tools") &&
    isKnown(answers, "tasks") &&
    !hasGap(answers, "information") &&
    !hasGap(answers, "review") &&
    !hasGap(answers, "evidence")
  )
    return {
      headline:
        "AI use and affected work are known, but managers lack a dependable view.",
      introduction:
        "Compare recent work examples with what managers can currently describe.",
    };
  if (hasGap(answers, "information") && hasGap(answers, "review"))
    return {
      headline:
        "AI use is identified, but information inputs and human review need a clearer account.",
      introduction:
        "Trace one workflow from input through the human decision point.",
    };
  if (hasGap(answers, "information") && hasGap(answers, "evidence"))
    return {
      headline:
        "AI use is identified, but inputs and improvement claims need checking.",
      introduction:
        "The same work example can test both what went into the tool and what changed in the result.",
    };
  if (hasGap(answers, "review") && hasGap(answers, "evidence"))
    return {
      headline: "Human review and evidence of improvement are both incomplete.",
      introduction:
        "Check an actual output before treating an improvement claim as dependable.",
    };
  if (hasGap(answers, "outcomes") && hasGap(answers, "evidence"))
    return {
      headline:
        "AI use is identified, but its effect on work is not yet well evidenced.",
      introduction:
        "Compare an outcome with and without AI, including checking and rework.",
    };
  if (answers.outcomes === "visible" && hasGap(answers, "evidence"))
    return {
      headline:
        "Work outcomes are described, but improvement claims need a firmer basis.",
      introduction:
        "A balanced account of outcomes still needs work evidence behind claims of improvement.",
    };
  if (hasGap(answers, "information"))
    return {
      headline:
        "Current AI use is described, but what enters the tools needs checking.",
      introduction:
        "Connect the expectations people apply to inputs from a real task.",
    };
  if (hasGap(answers, "review"))
    return {
      headline:
        "Current AI use is described, but its human review point is less clear.",
      introduction:
        "Locate who checks an important output and who makes the decision.",
    };
  if (hasGap(answers, "outcomes"))
    return {
      headline:
        "AI use is identified, but its effect on work is only partly understood.",
      introduction:
        "Look beyond activity to recent outcomes, including work that stayed the same or worsened.",
    };
  if (hasGap(answers, "evidence"))
    return {
      headline:
        "AI use is identified, but improvement claims need stronger work evidence.",
      introduction:
        "Test a specific claim against outcome, checking and rework.",
    };
  if (hasGap(answers, "capacity"))
    return {
      headline:
        "AI use is identified, but net capacity and its use are less clear.",
      introduction:
        "Time saved in one step is not yet a dependable picture of capacity after checking and rework.",
    };
  if (hasGap(answers, "action"))
    return {
      headline:
        "The work is visible, but follow-up on findings is less settled.",
      introduction:
        "A named owner and review point can turn a finding into a management decision.",
    };
  if (hasGap(answers, "consistency"))
    return {
      headline:
        "AI-assisted work is visible, but similar approaches have not been compared.",
      introduction:
        "Compare real examples before deciding which method is worth repeating.",
    };
  if (hasGap(answers, "managers"))
    return {
      headline: "AI-assisted work is known, but management's view is uneven.",
      introduction:
        "Recent examples from the people doing the work can make the account more dependable.",
    };
  if (hasGap(answers, "tasks"))
    return {
      headline:
        "AI tools are known, but affected tasks and decisions are only partly traced.",
      introduction:
        "Follow a recurring task through to the decision it supports.",
    };
  if (hasGap(answers, "tools"))
    return {
      headline:
        "Affected work is described, but the tool picture is incomplete.",
      introduction: "Check the tools used in those tasks across teams.",
    };
  return {
    headline: "You have a clear current view across the areas you assessed.",
    introduction:
      "Keep the evidence current and test whether a specific change improves the work.",
  };
}

export function buildResult(answers) {
  const noUse = answers?.tools === "none";
  if (
    !answers ||
    areas.some(({ id, na }) =>
      noUse
        ? id !== "tools" && answers[id] !== "na"
        : !["visible", "partial", "unclear", ...(na ? ["na"] : [])].includes(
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
    statusLabel:
      noUse && area.id !== "tools" ? "Not assessed" : labels[answers[area.id]],
    detail: noUse
      ? area.id === "tools"
        ? area.none
        : null
      : answers[area.id] === "na"
        ? area.na
        : area.options[
            ["visible", "partial", "unclear"].indexOf(answers[area.id])
          ],
  }));
  const gaps = noUse ? [] : areas.filter(({ id }) => hasGap(answers, id));
  gaps.sort(
    (a, b) => priorityOrder.indexOf(a.id) - priorityOrder.indexOf(b.id),
  );
  const priorities = gaps.slice(0, 3).map((area) => ({
    id: area.id,
    title: area.label + ": " + labels[answers[area.id]].toLowerCase(),
    body: area.finding[answers[area.id] === "partial" ? 0 : 1],
    action: area.action,
    capability: area.capability,
  }));
  const actions = priorities.length
    ? priorities.map(({ id, action }) => ({ id, text: action }))
    : noUse
      ? [
          {
            id: "reconfirm",
            text: "Check periodically with team leads and people doing recurring work that no AI use has started in this scope.",
          },
          {
            id: "record",
            text: "If a new use case appears, record the tool, task, information entered and human decision point before assessing its effect.",
          },
        ]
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
    : noUse
      ? [areas[0]]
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
  return {
    ...conclusion(answers),
    noUse,
    summary,
    priorities,
    actions,
    capabilities,
    noFindingTitle: noUse
      ? "What to check next"
      : "Keep the current view useful",
    noFindingText: noUse
      ? "The later practice and value questions were not assessed because no current AI use was confirmed in this scope. No operational gap is inferred from them."
      : "All applicable areas were marked visible. Keep checking what the evidence shows over time.",
    capabilityIntro: noUse
      ? "A baseline can help you revisit the position if AI use starts in this scope."
      : "These WAIA capabilities relate to the findings and next steps above.",
    detailsIntro: noUse
      ? "The remaining areas were not assessed because no current AI use was confirmed in this scope."
      : "These are the responses you selected. They describe your current view of the work.",
  };
}
