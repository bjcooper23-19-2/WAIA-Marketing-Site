export const steps = [
  {
    title: "Visibility",
    intro:
      "Start with what you and your managers know about AI use in your chosen organisation or team.",
  },
  {
    title: "Working practices",
    intro:
      "Consider what information people enter, how they review outputs and whether similar tasks follow a consistent approach.",
  },
  {
    title: "Evidence and value",
    intro:
      "Consider outcomes, the evidence for improvement and how any time saved is used.",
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
    question: "How clearly can you identify which AI tools people use in your organisation or team?",
    options: [
      "We can name the tools in use, the teams using them and recent work examples.",
      "We know some of the tools and have examples, but we don't have the full picture across teams.",
      "We can't reliably identify which tools people use in their work.",
    ],
    none: "We've checked with the people doing the work and confirmed that no one currently uses AI tools in this area.",
    finding: [
      "Your view may omit some teams or tools, making it harder to target guidance where it is needed.",
      "Without a reliable tool inventory, it is difficult to know where guidance or support is needed. This does not establish that tools are being misused.",
    ],
    action:
      "Ask two people who perform a recurring task to name their tools and describe a recent example. Add any missing tools to your existing list.",
    capability: "Use WAIA's AI Baseline and evidence features to establish a clearer starting point for adoption.",
  },
  {
    id: "tasks",
    step: 0,
    label: "Tasks and decisions affected",
    question: "How clearly can you identify the recurring tasks and decisions that AI affects?",
    options: [
      "We can point to recurring tasks, the AI contribution and decisions that still need a person.",
      "We have examples of tasks affected, but haven't followed the work through to the decisions people make.",
      "We can't yet say which recurring tasks or decisions AI affects.",
    ],
    finding: [
      "Individual examples may miss downstream decisions or handovers where AI changes how the task is completed.",
      "A list of tools alone cannot tell you which processes or decisions need support.",
    ],
    action:
      "Map one recurring task from input to final outcome. Mark where AI contributes, where a person decides and who receives the result.",
    capability: "Use practical learning and evidence features to connect AI use to recurring tasks and decisions.",
  },
  {
    id: "managers",
    step: 0,
    label: "Manager visibility",
    question: "How reliably can managers describe recent examples of AI use, including their outcomes?",
    options: [
      "Managers can discuss recent examples, corrections and outcomes with the people doing the work.",
      "Managers hear some examples, but their view depends on informal or uneven reporting.",
      "Managers have little to go on beyond general impressions.",
    ],
    finding: [
      "Informal reporting may favour successful examples, leaving managers without a balanced picture of where support is needed.",
      "Managers may struggle to distinguish isolated successes from repeatable practice without recent examples from their teams.",
    ],
    action:
      "At the next team meeting, compare a manager's account of one recurring AI-assisted task with two recent examples. Record differences and any support needed.",
    capability: "Use organisation-level evidence to support manager conversations about adoption and learning.",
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
      "Guidance alone does not establish whether people can apply it to real inputs. You may be missing opportunities to clarify what information is appropriate.",
      "Without knowing what information is entered and why, you cannot reliably judge whether existing guidance is practical. This is a visibility gap, not proof of unsafe use.",
    ],
    action:
      "Review a sanitised example of the inputs for one recurring task with its owner. Agree which information is appropriate, what must be excluded and where people can ask for help.",
    capability: "Use practical learning and the AI Toolkit to help employees make informed choices about information entered into AI tools.",
  },
  {
    id: "review",
    step: 1,
    label: "Human review and judgement",
    question: "How clearly can you identify who checks AI outputs and makes the final decision?",
    options: [
      "We can name who reviews important outputs, what they check and who makes the final decision.",
      "People check the work, but who checks it, what they check or who decides varies by task.",
      "We can't identify a reliable point where someone checks the work or makes the decision.",
    ],
    finding: [
      "Variation in review may make it harder to reproduce a reliable outcome or explain who is accountable for a decision.",
      "Without a visible review and decision point, it is difficult to establish who is accountable or whether errors would be caught before an output is used.",
    ],
    action:
      "Choose one output used by colleagues or customers. Name the reviewer and decision owner, agree two or three acceptance checks and test them on a recent example.",
    capability: "Build employee capability in checking AI outputs and retaining human judgement through practical learning.",
  },
  {
    id: "consistency",
    step: 1,
    label: "Approaches to similar tasks",
    question: "Have you compared how people approach similar AI-assisted tasks?",
    options: [
      "We've compared similar tasks and can explain which approaches improve the work.",
      "We know people take different approaches, but haven't compared their effect on the work.",
      "We don't know whether people approach similar tasks differently.",
    ],
    finding: [
      "Different approaches may produce different levels of quality or rework. Comparing them can identify practices worth repeating without imposing unnecessary uniformity.",
      "You may be missing useful practices already developed by individual employees, or variations that increase rework.",
    ],
    na: "There are no comparable AI-assisted tasks in our current scope.",
    action:
      "Compare two examples of the same type of task using inputs, review effort and final quality. Record one practice worth repeating or one difference to investigate.",
    capability: "Develop shared approaches through practical learning and reusable guidance in the AI Toolkit.",
  },
  {
    id: "outcomes",
    step: 2,
    label: "Effect on work outcomes",
    question:
      "Can you tell whether AI improves, worsens or leaves task outcomes unchanged?",
    options: [
      "We can describe recent outcomes, including where work improved, worsened or stayed the same.",
      "We have examples of outcomes, but they don't cover all the work AI affects.",
      "We can't yet tell whether AI makes the work better, worse or leaves it unchanged.",
    ],
    finding: [
      "Local improvements may not carry through to the final outcome, particularly when other people must review or correct the output.",
      "Without comparing outcomes, it is difficult to tell whether AI improves the process, shifts effort elsewhere or makes no material difference.",
    ],
    na: "AI isn't currently used in work whose outcomes we can assess.",
    action:
      "Choose one recurring task and compare comparable examples with and without AI. Record final quality, total effort, corrections and any downstream effects.",
    capability: "Use WAIA's evidence features to record examples of outcomes and support further investigation.",
  },
  {
    id: "evidence",
    step: 2,
    label: "Evidence behind improvement claims",
    question: "What evidence supports any improvements you attribute to AI?",
    options: [
      "Improvement claims are supported by work examples that include outcome, checking and rework.",
      "We have examples or impressions, but haven't checked the outcome, checking and rework across the full task.",
      "We can't back up current improvement claims with evidence from the work.",
    ],
    finding: [
      "A faster individual step can still create more checking or rework elsewhere. Your current evidence may not establish a net improvement across the full process.",
      "Improvement claims are difficult to use for investment or scaling decisions until they can be tested against observable outcomes and total effort.",
    ],
    na: "We aren't making an improvement claim about current AI use.",
    action:
      "Choose one improvement claim. Compare a recent AI-assisted example with a comparable baseline, recording final quality, total time and rework. Decide whether the evidence supports repeating the approach.",
    capability: "Use structured evidence to support discussions about improvement claims and their limitations.",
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
      "Reported time savings may overstate usable capacity if checking and rework absorb the benefit.",
      "Without net time savings and an account of how capacity is used, it is difficult to translate efficiency into operational value.",
    ],
    na: "We aren't claiming or expecting time savings from current AI use.",
    action:
      "Track total minutes for comparable examples, including checking and corrections. If time is genuinely saved, agree what priority that capacity supports.",
    capability: "Use indicative capacity evidence to inform discussions about time savings, without treating estimates as proven ROI.",
  },
  {
    id: "action",
    step: 3,
    label: "Ownership and follow-up",
    question:
      "Who acts on opportunities or problems identified through AI use, and checks whether the changes helped?",
    options: [
      "Someone is responsible for acting on findings and checking whether the change helped.",
      "Some findings lead to action, but it isn't always clear who owns the work or checks the result.",
      "We can't identify who acts on findings or checks the result.",
    ],
    finding: [
      "Without consistent ownership, useful findings may remain isolated examples rather than lead to repeatable improvements.",
      "Even useful evidence may not change practice if nobody is responsible for acting on it and reviewing the outcome.",
    ],
    action:
      "Assign one finding to a named owner, agree the change and a measurable outcome, and set a review date within the next month.",
    capability: "Use management visibility and learning evidence to identify where further support or follow-up is needed.",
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
        "You need clearer visibility of inputs, human review and evidence of improvement before deciding what to repeat.",
      introduction:
        "Gaps in visibility of inputs, human review and improvement evidence can make it harder to know which AI-assisted practices are worth repeating. " +
        (answers.capacity === "visible"
          ? "Your reported ability to account for net time savings gives you a useful starting point, but does not establish wider improvement. "
          : "") +
        "Focus on one existing process before extending its use: establish what goes in, who reviews the output and whether the final outcome improves.",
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
      : "These WAIA capabilities can help you act on the findings. They support learning and evidence gathering, not independent verification of business impact.",
    detailsIntro: noUse
      ? "You didn't assess the remaining areas because you confirmed no current AI use here."
      : "Your original responses are retained here for reference, within the scope you assessed.",
  };
}
