export const steps = [
  {
    title: "Visibility",
    intro:
      "Start with what people and managers know about the work being done.",
  },
  {
    title: "Working practices",
    intro:
      "Look at what goes into AI tools, who checks the work and how people handle similar tasks.",
  },
  {
    title: "Evidence and value",
    intro:
      "Look at what changes in the work, what backs up improvement claims and where any time saved goes.",
  },
  {
    title: "Management action",
    intro:
      "Finish with who acts on what you find and checks whether it helped.",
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
      "We know some of the tools and have examples, but we don't have the full picture across teams.",
      "We can't reliably identify which tools people use in their work.",
    ],
    none: "We've checked with the people doing the work and confirmed that no one currently uses AI tools in this area.",
    finding: [
      "Some teams or tools may be missing from what you know so far.",
      "You don't yet have a reliable view of which tools people use.",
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
      "We have examples of tasks affected, but haven't followed the work through to the decisions people make.",
      "We can't yet say which recurring tasks or decisions AI affects.",
    ],
    finding: [
      "You have examples, but haven't followed those tasks through to the decisions people make.",
      "You can't yet connect AI use to specific recurring tasks and decisions.",
    ],
    action:
      "Follow one recurring task from input to outcome. Note where AI helps and where a person decides.",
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
      "Managers have little to go on beyond general impressions.",
    ],
    finding: [
      "Managers may be relying on informal updates rather than examples of recurring work.",
      "Managers don't have recent work examples to check against their view.",
    ],
    action:
      "Ask a manager to describe one AI-assisted task, then compare that account with examples from the people doing it.",
    capability: "Evidence for managers",
  },
  {
    id: "information",
    step: 1,
    label: "Information entered into AI tools",
    question:
      "What information do people enter into AI tools, and how do they decide what's appropriate?",
    options: [
      "We can describe what people enter for common tasks and what they check before doing so.",
      "We have some guidance or examples, but can't consistently connect them to what people actually enter.",
      "We can't tell what people enter or how they decide whether it's appropriate.",
    ],
    finding: [
      "You have guidance or examples, but they don't consistently reflect what people enter.",
      "You don't yet know what people enter or how they decide what's appropriate.",
    ],
    action:
      "Look at what people enter for one real task, then agree what's appropriate for that tool and purpose.",
    capability: "Practical guidance tied to work",
  },
  {
    id: "review",
    step: 1,
    label: "Human review and judgement",
    question: "Where do people check AI-assisted work and exercise judgement?",
    options: [
      "We can name who reviews important outputs, what they check and who makes the final decision.",
      "People check the work, but who checks it, what they check or who decides varies by task.",
      "We can't identify a reliable point where someone checks the work or makes the decision.",
    ],
    finding: [
      "People check the work, but who does it or when it happens varies across tasks.",
      "You can't yet point to a reliable check or human decision point.",
    ],
    action:
      "Choose one AI-assisted output other people use. Agree who checks it, what they check and who makes the final decision.",
    capability: "Human review and judgement in workflows",
  },
  {
    id: "consistency",
    step: 1,
    label: "Approaches to similar tasks",
    question: "How do you compare approaches to similar AI-assisted tasks?",
    options: [
      "We've compared similar tasks and can explain which approaches improve the work.",
      "We know people take different approaches, but haven't compared their effect on the work.",
      "We don't know whether people approach similar tasks differently.",
    ],
    finding: [
      "You know people take different approaches, but haven't checked whether they change the result.",
      "You don't yet know whether people handle similar tasks differently.",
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
      "We have examples of outcomes, but they don't cover all the work AI affects.",
      "We can't yet tell whether AI makes the work better, worse or leaves it unchanged.",
    ],
    finding: [
      "You have some examples, but they don't cover all the work AI affects.",
      "You don't yet know whether AI is making the work better or worse, or leaving it unchanged.",
    ],
    na: "AI isn't currently used in work whose outcomes we can assess.",
    action:
      "Compare a recent task outcome with and without AI, including quality, checking and rework.",
    capability: "Evidence of work outcomes",
  },
  {
    id: "evidence",
    step: 2,
    label: "Evidence behind improvement claims",
    question: "If you say AI improves the work, what evidence backs that up?",
    options: [
      "Improvement claims are supported by work examples that include outcome, checking and rework.",
      "We have examples or impressions, but haven't checked the outcome, checking and rework across the full task.",
      "We can't back up current improvement claims with evidence from the work.",
    ],
    finding: [
      "You have some evidence, but it doesn't cover the full task behind an improvement claim.",
      "You can't yet test current improvement claims against evidence from the work.",
    ],
    na: "We aren't making an improvement claim about current AI use.",
    action:
      "Choose one claim that AI improved the work. Write down the outcome, checking and rework that support or challenge it.",
    capability: "Evidence strength and value direction",
  },
  {
    id: "capacity",
    step: 2,
    label: "Time saved and how it's used",
    question:
      "After checking and rework, does AI save time, and where does that time go?",
    options: [
      "We can show how much time AI saves after checking and rework, and what we do with that time.",
      "We hear examples of time saved, but aren't sure how much remains after checking and rework or how it is used.",
      "We don't know whether AI saves time after checking and rework, or what happens to that time.",
    ],
    finding: [
      "Examples of time saved don't yet show what remains after checking and rework, or where it goes.",
      "You don't yet know how much time AI saves after checking and rework, or where that time goes.",
    ],
    na: "We aren't claiming or expecting time savings from current AI use.",
    action:
      "For one recurring task, compare time saved with checking and rework, then decide how to use any time left over.",
    capability: "Indicative capacity evidence",
  },
  {
    id: "action",
    step: 3,
    label: "Ownership and follow-up",
    question:
      "Who acts on opportunities and problems found in AI-assisted work, and checks what happened?",
    options: [
      "Someone is responsible for acting on findings and checking whether the change helped.",
      "Some findings lead to action, but it isn't always clear who owns the work or checks the result.",
      "We can't identify who acts on findings or checks the result.",
    ],
    finding: [
      "Some findings lead to action, but it isn't always clear who follows through or checks the result.",
      "You can't yet identify who acts on findings or checks whether the action helped.",
    ],
    action:
      "Give one person responsibility for a specific finding, agree what to change and set a date to check whether it helped.",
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
      headline: "You confirmed no current AI use in the work you checked.",
      introduction:
        "That tells you about the work you checked, not every team or what may happen later. Check again when the work changes.",
    };
  if (answers.tools === "unclear" && answers.tasks === "unclear")
    return {
      headline: "You don't yet know where AI enters recurring work.",
      introduction:
        "Start with a real task to find out which tools people use and what work they affect.",
    };
  if (answers.tools === "unclear" && isKnown(answers, "tasks"))
    return {
      headline:
        "You have examples of work AI affects, but not all the tools people use.",
      introduction:
        "Check which tools people used in a recent task before comparing how they work.",
    };
  if (answers.tasks === "unclear" && isKnown(answers, "tools"))
    return {
      headline:
        "You know some AI tools, but not which recurring work they affect.",
      introduction:
        "A tool list won't tell you which tasks and decisions have changed.",
    };
  if (
    hasGap(answers, "information") &&
    hasGap(answers, "review") &&
    hasGap(answers, "evidence")
  )
    return {
      headline:
        "You know AI is in use, but need to check inputs, human review and evidence of improvement.",
      introduction:
        "Follow one task to see what went into the tool, who checked the output and what backs up any claim of improvement.",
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
        "You have examples of AI use, but managers can't yet describe the work reliably.",
      introduction:
        "Compare recent examples with what managers can currently tell you.",
    };
  if (hasGap(answers, "information") && hasGap(answers, "review"))
    return {
      headline:
        "You know AI is in use, but need a clearer view of inputs and human review.",
      introduction:
        "Follow one task from what goes into the tool to the person who makes the decision.",
    };
  if (hasGap(answers, "information") && hasGap(answers, "evidence"))
    return {
      headline:
        "You know AI is in use, but need to check inputs and improvement claims.",
      introduction:
        "One work example can show both what went into the tool and what changed in the result.",
    };
  if (hasGap(answers, "review") && hasGap(answers, "evidence"))
    return {
      headline:
        "You need a clearer view of human review and the evidence for improvement.",
      introduction:
        "Check a real output and the review it received before relying on an improvement claim.",
    };
  if (hasGap(answers, "outcomes") && hasGap(answers, "evidence"))
    return {
      headline:
        "You know AI is in use, but can't yet tell how it changes the work.",
      introduction:
        "Compare a result with and without AI, including checking and rework.",
    };
  if (answers.outcomes === "visible" && hasGap(answers, "evidence"))
    return {
      headline:
        "You can describe outcomes, but improvement claims need stronger evidence.",
      introduction:
        "Knowing what happened isn't enough to show that AI caused an improvement.",
    };
  if (hasGap(answers, "information"))
    return {
      headline:
        "You have examples of AI use, but need to check what people put into the tools.",
      introduction:
        "Check the information used in a real task against the guidance people follow.",
    };
  if (hasGap(answers, "review"))
    return {
      headline:
        "You have examples of AI use, but need a clearer view of who checks the work.",
      introduction:
        "For one important output, find out who checks it and who makes the decision.",
    };
  if (hasGap(answers, "outcomes"))
    return {
      headline:
        "You know AI is in use, but its effect on the work is still unclear.",
      introduction:
        "Look at recent outcomes, including work that stayed the same or got worse.",
    };
  if (hasGap(answers, "evidence"))
    return {
      headline:
        "You know AI is in use, but need more evidence for claims that it improves the work.",
      introduction: "Check one claim against the outcome, checking and rework.",
    };
  if (hasGap(answers, "capacity"))
    return {
      headline:
        "You know AI is in use, but not how much time it saves overall or where that time goes.",
      introduction:
        "Time saved in one step may disappear once you include checking and rework.",
    };
  if (hasGap(answers, "action"))
    return {
      headline:
        "You can see the work, but follow-up on findings is less clear.",
      introduction:
        "Give someone responsibility for a finding and agree when to check what changed.",
    };
  if (hasGap(answers, "consistency"))
    return {
      headline:
        "You can see AI-assisted work, but haven't compared approaches to similar tasks.",
      introduction:
        "Compare real examples before deciding which approach to repeat.",
    };
  if (hasGap(answers, "managers"))
    return {
      headline:
        "You know AI is being used, but managers have an uneven view of the work.",
      introduction:
        "Use recent examples from the people doing the work to check what managers know.",
    };
  if (hasGap(answers, "tasks"))
    return {
      headline:
        "You know the AI tools, but haven't fully traced the tasks and decisions they affect.",
      introduction:
        "Follow a recurring task through to the decision someone makes.",
    };
  if (hasGap(answers, "tools"))
    return {
      headline:
        "You have examples of work AI affects, but not all the tools people use.",
      introduction:
        "Check which tools people use for those tasks across teams.",
    };
  return {
    headline: "You have a clear view of the areas you assessed today.",
    introduction:
      "Keep checking the evidence and test whether a specific change improves the work.",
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
            text: "Check from time to time with team leads and people doing recurring work whether AI use has started here.",
          },
          {
            id: "record",
            text: "If AI use starts, note the tool, the task, what people enter and where a person decides before assessing its effect.",
          },
        ]
      : [
          {
            id: "maintain",
            text: "Review recent examples with the people doing the work so managers' view stays current.",
          },
          {
            id: "test",
            text: "Test one way to improve a recurring task, including the outcome, checking and rework.",
          },
          {
            id: "followup",
            text: "Look at the evidence again and decide whether the change is worth repeating.",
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
      ? "You didn't answer the later questions because you confirmed no current AI use in this area. Those unanswered areas aren't evidence of a problem."
      : "You marked every applicable area visible. Keep checking that your view matches the work.",
    capabilityIntro: noUse
      ? "A baseline can help you check what changes if AI use starts here."
      : "These parts of WAIA relate to the findings and next steps above.",
    detailsIntro: noUse
      ? "You didn't assess the remaining areas because you confirmed no current AI use here."
      : "These are the answers you chose about the work as you see it today.",
  };
}
