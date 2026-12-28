// A meeting prompt for the private result only. Keep the ranked actions intact.
const questions = {
  tools: "Which tools did we use on this task last time?",
  tasks: "Where did AI affect the work or a decision someone made?",
  managers: "What did the people doing the work notice that we missed?",
  consistency: "Which difference between the two approaches mattered most?",
  outcomes: "What changed for the person who used the finished work?",
  capacity: "How much time, if any, was left after checking and corrections?",
  action: "Who will check what changed and report back to the team?",
};

export function meetingGuide({ noUse, summary, priorities }) {
  if (noUse)
    return {
      step: "Check again with the team when the work changes or someone introduces a new tool.",
      question: "Who will check with the team next time the work changes?",
    };

  const status = Object.fromEntries(
    summary.map(({ id, status }) => [id, status]),
  );
  if (status.tools === "unclear" && status.tasks === "unclear")
    return {
      step: "Ask two colleagues to walk you through a recent task. Find out where they used AI, if at all, before asking what improved.",
      question: "At which point, if any, did you use an AI tool?",
    };
  if (status.tools === "unclear")
    return {
      step: "Pick a recent example of work that AI affected. Ask the people involved which tools they used at each step.",
      question: "Which tool did each person use and what did it do?",
    };
  if (status.tasks === "unclear")
    return {
      step: "Pick one AI tool you know people use. Ask a colleague to show how it fits into a recurring task.",
      question: questions.tasks,
    };

  const [first] = priorities;
  if (!first && status.consistency === "na")
    return {
      step: "Next time the team uses AI, check that you can still describe the work and who reviews it.",
      question: "What should we record the next time we use AI?",
    };
  if (!first)
    return {
      step: "Pick a useful practice and test it on another example of the same task. Check whether it works as well the second time.",
      question: "What would tell us this practice is worth repeating?",
    };

  if (first.id === "information" || first.id === "review") {
    if (
      status.capacity === "visible" &&
      status.evidence !== "na" &&
      status.outcomes !== "na"
    )
      return {
        step: "Take one reported time saving. Check the inputs, the human review and the final quality before using that approach more widely.",
        question:
          "What did we have to check or correct before the work was ready?",
      };
    return {
      step: "Trace one recent example. Find out what went into the tool and who checked the output before it was used.",
      question: "What would we need to check before relying on that output?",
    };
  }

  if (
    first.id === "evidence" &&
    status.outcomes !== "na" &&
    priorities.some(({ id }) => id === "capacity")
  )
    return {
      step: "Compare the total effort for one task with and without AI. Count everyone's time, including checking and rework.",
      question:
        status.action === "visible"
          ? "Which parts of the task took more or less time?"
          : "Who will follow up to check whether the task took less time overall?",
    };

  if (first.id === "evidence")
    return {
      step: "Choose one improvement claim. Find the example behind it and agree what evidence you would need before relying on it.",
      question:
        "What would we need to see to tell whether AI made the difference?",
    };

  return { step: first.action, question: questions[first.id] };
}
