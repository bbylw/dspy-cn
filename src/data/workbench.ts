export type TaskId = "triage" | "extract" | "research";
export type StrategyId = "predict" | "cot" | "react";
export type OptimizerId = "gepa" | "mipro" | "bootstrap";

export type WorkbenchTask = {
  id: TaskId;
  tab: string;
  tabEn: string;
  file: string;
  signatureName: string;
  docstring: string;
  usesLiteral: boolean;
  inputs: string[];
  outputs: string[];
  toolsCode: string;
  toolNames: string[];
  callLine: string;
  prediction: string;
  reasoning: string;
  history: string;
  scores: Record<OptimizerId, { before: number; after: number }>;
  hint: string;
};

export const TASKS: WorkbenchTask[] = [
  {
    id: "triage",
    tab: "工单分诊",
    tabEn: "Triage",
    file: "triage.py",
    signatureName: "Triage",
    docstring: "Route a support ticket to the right team.",
    usesLiteral: true,
    inputs: [
      "ticket: str = dspy.InputField()",
      'account_tier: Literal["free", "pro", "enterprise"] = dspy.InputField()',
    ],
    outputs: [
      'urgency: Literal["low", "normal", "high"] = dspy.OutputField()',
      "team: str = dspy.OutputField()",
      "summary: str = dspy.OutputField()",
    ],
    toolsCode: `def lookup_account(account_id: str) -> str:
    """Fetch plan tier and recent account events."""
    return accounts[account_id]

def check_incidents(service: str) -> list[str]:
    """List open incidents for a service."""
    return incidents.get(service, [])`,
    toolNames: ["lookup_account", "check_incidents"],
    callLine: 'result = program(ticket=message, account_tier="enterprise")',
    prediction:
      "Prediction(urgency='high', team='Payments', summary='企业账户结算接口连续超时，需立即转支付团队值班。')",
    reasoning: "Reasoning('账户为 enterprise，工单提到结算接口连续超时，属于高优先级支付故障。')",
    history: "History(2 events: lookup_account, check_incidents), termination_reason='submit'",
    scores: {
      gepa: { before: 0.58, after: 0.87 },
      mipro: { before: 0.58, after: 0.84 },
      bootstrap: { before: 0.58, after: 0.73 },
    },
    hint: "先查账单与接口状态，再确定分诊结果。",
  },
  {
    id: "extract",
    tab: "邮件抽取",
    tabEn: "Extract",
    file: "extract_event.py",
    signatureName: "ExtractEvent",
    docstring: "Extract event details from an email.",
    usesLiteral: false,
    inputs: ["email: str = dspy.InputField()"],
    outputs: [
      "event_name: str = dspy.OutputField()",
      "date: str = dspy.OutputField()",
      "attendees: list[str] = dspy.OutputField()",
    ],
    toolsCode: `def search_calendar(participants: list[str]) -> str:
    """Find shared availability on the team calendar."""
    return calendar.find(participants)

def lookup_contact(name: str) -> str:
    """Resolve a name to its canonical email address."""
    return contacts.get(name, name)`,
    toolNames: ["search_calendar", "lookup_contact"],
    callLine: "result = program(email=inbox_message)",
    prediction:
      "Prediction(event_name='Q3 Planning Offsite', date='Thursday, June 5', attendees=['Maya', 'Jon', 'Priya'])",
    reasoning: "Reasoning('邮件确认了活动名与日期，并在抄送列表里找到三位参会人。')",
    history: "History(2 events: lookup_contact, search_calendar), termination_reason='submit'",
    scores: {
      gepa: { before: 0.56, after: 0.85 },
      mipro: { before: 0.56, after: 0.82 },
      bootstrap: { before: 0.56, after: 0.71 },
    },
    hint: "从一封邮件里抽出结构化字段。",
  },
  {
    id: "research",
    tab: "带引用问答",
    tabEn: "Research",
    file: "answer_question.py",
    signatureName: "GroundedAnswer",
    docstring: "Answer a question with citations from context.",
    usesLiteral: false,
    inputs: ["question: str = dspy.InputField()", "context: list[str] = dspy.InputField()"],
    outputs: ["answer: str = dspy.OutputField()", "citations: list[int] = dspy.OutputField()"],
    toolsCode: `def search_index(query: str) -> list[str]:
    """Search the document index and return passage ids."""
    return index.search(query)

def fetch_page(passage_id: str) -> str:
    """Load the full text for a passage id."""
    return index.load(passage_id)`,
    toolNames: ["search_index", "fetch_page"],
    callLine: "result = program(question=question, context=passages)",
    prediction:
      "Prediction(answer='DSPy 3.5 默认使用 XMLAdapter，并内置 lm15 原生引擎。', citations=[2, 4])",
    reasoning: "Reasoning('第 2 段说明默认适配器，第 4 段说明原生引擎与可选兼容层。')",
    history: "History(3 events: search_index, fetch_page, fetch_page), termination_reason='submit'",
    scores: {
      gepa: { before: 0.54, after: 0.86 },
      mipro: { before: 0.54, after: 0.83 },
      bootstrap: { before: 0.54, after: 0.7 },
    },
    hint: "从检索片段中作答，并标出引用编号。",
  },
];

export const STRATEGIES: { id: StrategyId; label: string }[] = [
  { id: "predict", label: "Predict" },
  { id: "cot", label: "ChainOfThought" },
  { id: "react", label: "ReAct" },
];

export const OPTIMIZERS: { id: OptimizerId; label: string }[] = [
  { id: "gepa", label: "GEPA" },
  { id: "mipro", label: "MIPROv2" },
  { id: "bootstrap", label: "BootstrapFewShot" },
];

export function getTask(id: TaskId) {
  return TASKS.find((task) => task.id === id) ?? TASKS[0]!;
}

export function buildWorkbenchCode(
  task: WorkbenchTask,
  strategy: StrategyId,
  optimizer: OptimizerId,
) {
  const lines: string[] = ["import dspy"];
  if (task.usesLiteral) lines.push("from typing import Literal");
  lines.push("");
  lines.push('lm = dspy.LM("openai/gpt-5.4-nano")');
  lines.push("dspy.configure(lm=lm)");
  lines.push("");
  if (strategy === "react") {
    lines.push(task.toolsCode);
    lines.push("");
  }
  lines.push(`class ${task.signatureName}(dspy.Signature):`);
  lines.push(`    """${task.docstring}"""`);
  task.inputs.forEach((line) => lines.push(`    ${line}`));
  task.outputs.forEach((line) => lines.push(`    ${line}`));
  lines.push("");
  if (strategy === "predict") {
    lines.push(`program = dspy.Predict(${task.signatureName})`);
  } else if (strategy === "cot") {
    lines.push(`program = dspy.ChainOfThought(${task.signatureName})`);
  } else {
    lines.push(
      `program = dspy.ReAct(${task.signatureName}, tools=[${task.toolNames.join(", ")}], max_iters=4)`,
    );
  }
  lines.push(task.callLine);
  lines.push("");
  const base = task.signatureName.toLowerCase();
  if (optimizer === "gepa") {
    lines.push("optimizer = dspy.GEPA(");
    lines.push('    metric=metric, reflection_lm=dspy.LM("openai/gpt-5.4"), auto="medium"');
    lines.push(")");
    lines.push("compiled = optimizer.compile(program, trainset=trainset, valset=valset)");
    lines.push(`compiled.save("${base}.gepa.json")`);
  } else if (optimizer === "mipro") {
    lines.push('optimizer = dspy.MIPROv2(metric=metric, auto="medium")');
    lines.push("compiled = optimizer.compile(program, trainset=trainset)");
    lines.push(`compiled.save("${base}.mipro.json")`);
  } else {
    lines.push("optimizer = dspy.BootstrapFewShot(metric=metric, max_bootstrapped_demos=4)");
    lines.push("compiled = optimizer.compile(program, trainset=trainset)");
    lines.push(`compiled.save("${base}.bootstrap.json")`);
  }
  return lines.join("\n");
}
