import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { highlightCode } from "../../lib/highlight";
import { Link } from "../../lib/router";

type Program = {
  id: string;
  tab: string;
  latin: string;
  title: string;
  file: string;
  tag: string;
  code: string;
  output: string[];
  flow: string[];
  notes: string[];
  doc: string;
  docLabel: string;
};

const PROGRAMS: Program[] = [
  {
    id: "extract",
    tab: "抽取",
    latin: "Extract",
    title: "把消息变成字段。",
    file: "extract.py",
    tag: "Predict · 8 行",
    code: `class Contact(dspy.Signature):
    """Extract contact info from a message."""
    message: str = dspy.InputField()
    name: str = dspy.OutputField()
    email: str | None = dspy.OutputField()
    intent: Literal["meeting", "intro", "follow-up"] = dspy.OutputField()

extract = dspy.Predict(Contact)
contact = extract(message=inbox)`,
    output: ["Prediction(name='Ava Chen', email='ava@northwind.co', intent='meeting')"],
    flow: ["message", "Contact", "Prediction"],
    notes: [
      "从一段非结构化消息里得到带类型的字段。",
      "intent 被约束在三个字面量里，越界值会在解析时暴露。",
      "换模型或换模块，都不需要重写字段契约。",
    ],
    doc: "signatures",
    docLabel: "签名 Signatures",
  },
  {
    id: "pipeline",
    tab: "流水线",
    latin: "Pipeline",
    title: "用 Python 组织多个预测器。",
    file: "fact_check.py",
    tag: "自定义 Module · 2 个子模块",
    code: `class FactCheck(dspy.Module):
    def __init__(self):
        self.find_claims = dspy.ChainOfThought("answer -> claims: list[str]")
        self.verify = dspy.ChainOfThought("claim -> verdict: bool, evidence: str")

    def forward(self, answer: str):
        found = self.find_claims(answer=answer)
        checks = [self.verify(claim=c) for c in found.claims]
        return dspy.Prediction(
            claims=found.claims,
            supported=all(check.verdict for check in checks),
        )

program = FactCheck()`,
    output: [
      "Prediction(claims=['Revenue grew 18% in Q4', 'Churn fell to 3.1%'], supported=False)",
    ],
    flow: ["answer", "find_claims", "verify × n", "supported"],
    notes: [
      "模块就是普通 Python 类，分支、循环与重试都写在 forward 里。",
      "每个子模块都可以用 dspy.context 临时切换更强或更便宜的模型。",
      "整个对象仍然是一个可评估、可编译的 DSPy 程序。",
    ],
    doc: "composing",
    docLabel: "组合自己的模块",
  },
  {
    id: "agent",
    tab: "代理",
    latin: "Agent",
    title: "把工具交给推理循环。",
    file: "research_agent.py",
    tag: "ReAct · tools + submit",
    code: `def search(query: str) -> list[str]:
    """Search the indexed docs and return matching passages."""
    return index.search(query)

program = dspy.ReAct(
    "question -> answer: str, citations: list[int]",
    tools=[search],
    max_iters=6,
)
result = program(question="What changed in DSPy 3.5?")`,
    output: [
      "Prediction(answer='原生 lm15 引擎、默认 XMLAdapter、结构化 ReAct History。', citations=[2, 5])",
      "termination_reason='submit' · History(2 events)",
    ],
    flow: ["question", "Think", "Tool × n", "submit"],
    notes: [
      "工具是带类型标注与 docstring 的普通 Python 函数。",
      "3.5 中每一轮可以请求多个工具，DSPy 按顺序执行并保留调用 ID。",
      "submit 直接提交类型化字段，不需要单独的抽取调用。",
    ],
    doc: "tools-react",
    docLabel: "ReAct 与工具",
  },
  {
    id: "multimodal",
    tab: "多模态",
    latin: "Multimodal",
    title: "图像也只是签名字段。",
    file: "inspect_chart.py",
    tag: "dspy.Image · ChainOfThought",
    code: `class ChartReading(dspy.Signature):
    """Read a chart image and return the headline trend."""
    chart: dspy.Image = dspy.InputField()
    question: str = dspy.InputField()
    trend: str = dspy.OutputField()
    series: list[str] = dspy.OutputField()

program = dspy.ChainOfThought(ChartReading)
result = program(
    chart=dspy.Image("quarterly_revenue.png"),
    question="What is driving the change?",
)`,
    output: [
      "Prediction(trend='Enterprise renewals lifted Q4 revenue.', series=['Q1 12.4', 'Q2 13.1', 'Q3 14.8', 'Q4 18.6'])",
    ],
    flow: ["chart + question", "ChainOfThought", "trend, series"],
    notes: [
      "dspy.Image 是签名字段的一种类型，不是额外拼装的提示词片段。",
      "图像、文本与结构化输出可以写进同一份签名。",
      "3.5 用 Image.from_path() / from_url() 明确加载方式，不再隐式下载。",
    ],
    doc: "signatures",
    docLabel: "类型化签名",
  },
  {
    id: "optimize",
    tab: "编译",
    latin: "Compile",
    title: "把整份程序交给指标。",
    file: "optimize_rag.py",
    tag: "GEPA · compile + save",
    code: `program = FactCheck()
optimizer = dspy.GEPA(
    metric=factual_f1,
    reflection_lm=dspy.LM("openai/gpt-5.4"),
    auto="medium",
)
compiled = optimizer.compile(
    program, trainset=train, valset=val,
)
compiled.save("factcheck.gepa.json")`,
    output: ["semantic_f1_before = 0.41", "semantic_f1_after  = 0.63"],
    flow: ["student", "reflect", "Pareto", "compiled"],
    notes: [
      "优化器读取程序、训练集与 metric，返回一个全新的程序副本。",
      "训练集用于反思，验证集用于选择候选，测试集应始终单独保留。",
      "compiled.save() 只保存学到的指令与示例，体积小、可读、可入版本库。",
    ],
    doc: "gepa",
    docLabel: "GEPA 优化",
  },
];

const DOSSIER = [
  {
    code: "A",
    name: "RLM",
    zh: "递归语言模型",
    text: "上下文留在 REPL 变量里，模型写代码并按需调用子模型，默认运行在 Deno + Pyodide 沙箱。",
    doc: "rlm",
  },
  {
    code: "B",
    name: "Flex",
    zh: "可优化的模块代码",
    text: "把模块源码交给 GEPA 搜索：预测器数量、控制流与 Python 逻辑都可以被重写。",
    doc: "flex",
  },
  {
    code: "C",
    name: "lm15",
    zh: "原生 LM 引擎",
    text: "内置原生引擎，不再依赖 LiteLLM 运行时；兼容层改为按需安装的 dspy[litellm]。",
    doc: "adapters",
  },
  {
    code: "D",
    name: "XMLAdapter",
    zh: "新的默认适配器",
    text: "3.5 默认启用 XMLAdapter 与原生函数调用；依赖旧字段分隔时显式选择 ChatAdapter。",
    doc: "adapters",
  },
];

export function ProgramsGallery() {
  const [activeId, setActiveId] = useState("extract");
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const active = PROGRAMS.find((item) => item.id === activeId) ?? PROGRAMS[0]!;
  const html = useMemo(() => highlightCode(active.code, "python"), [active.code]);
  const outputHtml = useMemo(
    () => active.output.map((line) => highlightCode(line, "python")),
    [active.output],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % PROGRAMS.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + PROGRAMS.length) % PROGRAMS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = PROGRAMS.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const target = PROGRAMS[next]!;
    setActiveId(target.id);
    tabRefs.current[target.id]?.focus();
  };

  return (
    <section className="section programs theme-dark" id="programs" aria-labelledby="programs-title">
      <div className="container">
        <header className="sec-head" data-reveal>
          <span className="sec-head__index">05 / Compositions</span>
          <span className="sec-head__latin italic-la">From four lines to a system.</span>
        </header>
        <div className="sec-head__body" data-reveal>
          <h2 className="sec-head__title" id="programs-title">
            先写出四行，
            <br />
            再长成一个系统。
          </h2>
          <div className="sec-head__side">
            <p className="sec-head__lead">
              同一套原语可以是一次字段抽取，也可以是多步核验流水线、工具代理与多模态程序。结构不藏在提示词里，它就在你能读懂的
              Python 里。
            </p>
            <p className="sec-head__note">FIVE FORMS · ONE SET OF PRIMITIVES</p>
          </div>
        </div>

        <div className="gallery" data-reveal>
          <div className="gallery__tabs" role="tablist" aria-label="程序形态">
            {PROGRAMS.map((item, index) => {
              const selected = item.id === activeId;
              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    tabRefs.current[item.id] = node;
                  }}
                  id={`gallery-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="gallery-panel"
                  tabIndex={selected ? 0 : -1}
                  className={`gallery__tab${selected ? " is-active" : ""}`}
                  onClick={() => setActiveId(item.id)}
                  onKeyDown={(event) => onKeyDown(event, index)}
                >
                  <span className="gallery__tab-num">{String(index + 1).padStart(2, "0")}</span>
                  <span className="gallery__tab-label">{item.tab}</span>
                  <span className="gallery__tab-en italic-la">{item.latin}</span>
                </button>
              );
            })}
          </div>

          <div
            className="gallery__panel"
            id="gallery-panel"
            role="tabpanel"
            aria-labelledby={`gallery-tab-${active.id}`}
            key={active.id}
          >
            <div className="gallery__code ink-code">
              <div className="gallery__code-bar">
                <span className="gallery__file">{active.file}</span>
                <span className="gallery__tag">{active.tag}</span>
              </div>
              <pre tabIndex={0} aria-label={`${active.file} 代码`}>
                <code dangerouslySetInnerHTML={{ __html: html }} />
              </pre>
            </div>

            <div className="gallery__notes">
              <div className="gallery__notes-head">
                <span className="gallery__kicker">PROGRAM NOTE / {active.latin.toUpperCase()}</span>
                <h3 className="gallery__title">{active.title}</h3>
              </div>

              <ol className="gallery__flow" aria-label="数据流">
                {active.flow.map((step, index) => (
                  <li key={step}>
                    <span className="gallery__flow-index">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="gallery__flow-name">{step}</span>
                  </li>
                ))}
              </ol>

              <ul className="gallery__bullets">
                {active.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>

              <div className="gallery__output">
                <div className="gallery__output-bar">
                  <span>OUTPUT</span>
                  <span>Python</span>
                </div>
                {outputHtml.map((line, index) => (
                  <pre key={index} className="gallery__output-line">
                    <code dangerouslySetInnerHTML={{ __html: line }} />
                  </pre>
                ))}
              </div>

              <Link to={`/docs/${active.doc}`} className="link-underline gallery__link">
                {active.docLabel}
              </Link>
            </div>
          </div>
        </div>

        <div className="dossier" data-reveal>
          <div className="dossier__head">
            <span className="dossier__title">DSPy {`3.5`} · 值得先认识的新语法</span>
            <span className="dossier__note">VERSION NOTES · 2026</span>
          </div>
          <div className="dossier__grid">
            {DOSSIER.map((item) => (
              <Link key={item.code} to={`/docs/${item.doc}`} className="dossier__item">
                <span className="dossier__code">{item.code}</span>
                <h3 className="dossier__name italic-la">{item.name}</h3>
                <p className="dossier__zh">{item.zh}</p>
                <p className="dossier__text">{item.text}</p>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
