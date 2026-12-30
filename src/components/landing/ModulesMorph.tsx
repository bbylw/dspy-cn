import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { highlightCode } from "../../lib/highlight";
import { Link } from "../../lib/router";
import { CopyButton } from "../ui/CopyButton";

type StrategyId = "predict" | "cot" | "react" | "rlm";

type Strategy = {
  id: StrategyId;
  name: string;
  zh: string;
  cost: string;
  code: string;
  desc: string;
  points: string[];
  doc: string;
};

const STRATEGIES: Strategy[] = [
  {
    id: "predict",
    name: "Predict",
    zh: "直接作答",
    cost: "1 次 LM 调用",
    code: "program = dspy.Predict(Triage)",
    desc: "把签名直接交给一次 LM 调用。没有额外推理层，延迟最低，适合分类、抽取与格式明确的短任务。",
    points: ["接口最薄，行为最可预测", "最低延迟与最少 token", "优化器可直接改写它的指令与示例"],
    doc: "modules",
  },
  {
    id: "cot",
    name: "ChainOfThought",
    zh: "先推理，再作答",
    cost: "1 次调用 · 推理预算",
    code: "program = dspy.ChainOfThought(Triage)",
    desc: "DSPy 在内部为签名加入推理步骤。3.5 默认优先使用模型的原生 reasoning，也可以显式要求文本推理字段。",
    points: [
      "原生 reasoning 优先，回退为简短计划",
      "reasoning 为 dspy.Reasoning 或 None",
      "适合多步推导与需要解释的任务",
    ],
    doc: "modules",
  },
  {
    id: "react",
    name: "ReAct",
    zh: "思考、行动、观察",
    cost: "≤ max_iters 轮",
    code: "program = dspy.ReAct(Triage, tools=[lookup, search])",
    desc: "模型每轮先思考再行动，DSPy 顺序执行工具调用并把结果写入结构化 History；完成后通过 submit 工具直接提交类型化输出。",
    points: [
      "工具是带类型与 docstring 的 Python 函数",
      "结构化 History 保留思考、调用与结果",
      "submit 失败会重试，预算耗尽则报错",
    ],
    doc: "tools-react",
  },
  {
    id: "rlm",
    name: "RLM",
    zh: "用代码探索长上下文",
    cost: "max_llm_calls 预算",
    code: "program = dspy.RLM(GroundedAnswer, max_iters=20)",
    desc: "上下文留在 Python REPL 的变量里，模型只看到元数据，通过写代码、print 与 llm_query 按需读取片段。默认在 Deno 与 Pyodide 沙箱中运行。",
    points: [
      "上下文不进入每一轮提示词",
      "llm_query_batched 并发调用子模型",
      "循环耗尽时由 extract 步骤兜底",
    ],
    doc: "rlm",
  },
];

function Diagram({ id }: { id: StrategyId }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    vectorEffect: "non-scaling-stroke" as const,
  };
  if (id === "predict") {
    return (
      <svg
        viewBox="0 0 640 280"
        role="img"
        aria-label="Predict 拓扑：输入经过一次 Predict 调用得到输出"
      >
        <g className="diagram-node">
          <rect x="20" y="104" width="138" height="72" />
          <text x="36" y="132" className="diagram-label">
            INPUT
          </text>
          <text x="36" y="156" className="diagram-value">
            ticket
          </text>
        </g>
        <g className="diagram-node is-hot">
          <rect x="224" y="92" width="194" height="96" />
          <text x="244" y="124" className="diagram-label is-dark">
            MODULE
          </text>
          <text x="244" y="158" className="diagram-value is-dark italic-la">
            Predict
          </text>
          <text x="398" y="158" className="diagram-num is-dark">
            01
          </text>
        </g>
        <g className="diagram-node">
          <rect x="482" y="104" width="138" height="72" />
          <text x="498" y="132" className="diagram-label">
            OUTPUT
          </text>
          <text x="498" y="156" className="diagram-value">
            Triage
          </text>
        </g>
        <g {...common} className="diagram-wire">
          <path d="M158 140H224" />
          <path d="M418 140H482" />
          <circle cx="158" cy="140" r="3.5" />
          <circle cx="418" cy="140" r="3.5" />
        </g>
        <text x="160" y="126" className="diagram-note">
          signature
        </text>
        <text x="424" y="126" className="diagram-note">
          prediction
        </text>
        <text x="224" y="232" className="diagram-caption">
          ONE CALL · NO EXTRA LAYERS
        </text>
      </svg>
    );
  }
  if (id === "cot") {
    return (
      <svg
        viewBox="0 0 640 280"
        role="img"
        aria-label="ChainOfThought 拓扑：输入先经过推理，再得到答案"
      >
        <g className="diagram-node">
          <rect x="20" y="104" width="126" height="72" />
          <text x="34" y="132" className="diagram-label">
            INPUT
          </text>
          <text x="34" y="156" className="diagram-value">
            Triage
          </text>
        </g>
        <g className="diagram-node is-hot">
          <rect x="216" y="26" width="210" height="78" />
          <text x="236" y="56" className="diagram-label is-dark">
            REASONING
          </text>
          <text x="236" y="84" className="diagram-value is-dark italic-la">
            native or plan
          </text>
        </g>
        <g className="diagram-node">
          <rect x="216" y="176" width="210" height="78" />
          <text x="236" y="206" className="diagram-label">
            ANSWER
          </text>
          <text x="236" y="234" className="diagram-value italic-la">
            ChainOfThought
          </text>
        </g>
        <g className="diagram-node">
          <rect x="494" y="104" width="126" height="72" />
          <text x="508" y="132" className="diagram-label">
            OUTPUT
          </text>
          <text x="508" y="156" className="diagram-value">
            fields
          </text>
        </g>
        <g className="diagram-wire">
          <path d="M146 140H180V65H216" />
          <path d="M321 104V176" />
          <path d="M426 215H458V140H494" />
          <circle cx="146" cy="140" r="3.5" />
          <circle cx="321" cy="140" r="3.5" />
          <circle cx="426" cy="140" r="3.5" />
        </g>
        <text x="226" y="150" className="diagram-note">
          ONE CALL
        </text>
        <text x="335" y="58" className="diagram-note">
          reasoning ≠ answer
        </text>
        <text x="494" y="232" className="diagram-caption">
          SAME SIGNATURE · MORE THOUGHT
        </text>
      </svg>
    );
  }
  if (id === "react") {
    return (
      <svg
        viewBox="0 0 640 300"
        role="img"
        aria-label="ReAct 拓扑：思考与工具之间循环，最后通过 submit 提交输出"
      >
        <g className="diagram-node">
          <rect x="14" y="118" width="112" height="72" />
          <text x="26" y="146" className="diagram-label">
            INPUT
          </text>
          <text x="26" y="170" className="diagram-value">
            ticket
          </text>
        </g>
        <g className="diagram-node">
          <rect x="190" y="24" width="196" height="74" />
          <text x="208" y="54" className="diagram-label">
            THINK
          </text>
          <text x="208" y="80" className="diagram-value italic-la">
            choose action
          </text>
        </g>
        <g className="diagram-node is-hot">
          <rect x="190" y="202" width="196" height="74" />
          <text x="208" y="232" className="diagram-label is-dark">
            ACT · OBSERVE
          </text>
          <text x="208" y="258" className="diagram-value is-dark italic-la">
            tools + History
          </text>
        </g>
        <g className="diagram-node">
          <rect x="466" y="118" width="160" height="72" />
          <text x="480" y="146" className="diagram-label">
            SUBMIT
          </text>
          <text x="480" y="170" className="diagram-value italic-la">
            typed fields
          </text>
        </g>
        <g className="diagram-wire">
          <path d="M126 154H164V61H190" />
          <path d="M288 98V202" />
          <path d="M250 202C196 170 196 134 250 98" className="is-dashed" />
          <path d="M348 202C404 168 404 132 348 98" />
          <path d="M386 154H466" />
          <circle cx="288" cy="150" r="3.5" />
          <circle cx="386" cy="154" r="3.5" />
        </g>
        <text x="300" y="156" className="diagram-note">
          act / observe
        </text>
        <text x="424" y="140" className="diagram-note">
          submit
        </text>
        <text x="466" y="230" className="diagram-caption">
          TURNS ≠ TOOL CALLS
        </text>
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 640 300"
      role="img"
      aria-label="RLM 拓扑：上下文留在 REPL，模型写代码并通过 llm_query 调用子模型"
    >
      <g className="diagram-node">
        <rect x="16" y="42" width="142" height="72" />
        <text x="30" y="70" className="diagram-label">
          VARIABLES
        </text>
        <text x="30" y="94" className="diagram-value">
          long context
        </text>
      </g>
      <g className="diagram-node">
        <rect x="16" y="188" width="142" height="72" />
        <text x="30" y="216" className="diagram-label">
          QUESTION
        </text>
        <text x="30" y="240" className="diagram-value">
          signature
        </text>
      </g>
      <g className="diagram-node is-hot">
        <rect x="212" y="40" width="210" height="220" />
        <text x="232" y="72" className="diagram-label is-dark">
          PYTHON REPL
        </text>
        <text x="232" y="112" className="diagram-value is-dark italic-la">
          inspect()
        </text>
        <text x="232" y="144" className="diagram-value is-dark italic-la">
          slice + code
        </text>
        <text x="232" y="176" className="diagram-value is-dark italic-la">
          print()
        </text>
        <text x="232" y="226" className="diagram-note is-dark">
          metadata + preview only
        </text>
      </g>
      <g className="diagram-node">
        <rect x="478" y="48" width="146" height="76" />
        <text x="492" y="76" className="diagram-label">
          SUB-LLM
        </text>
        <text x="492" y="102" className="diagram-value italic-la">
          llm_query
        </text>
      </g>
      <g className="diagram-node">
        <rect x="478" y="190" width="146" height="72" />
        <text x="492" y="218" className="diagram-label">
          SUBMIT
        </text>
        <text x="492" y="242" className="diagram-value italic-la">
          typed fields
        </text>
      </g>
      <g className="diagram-wire">
        <path d="M158 78H186V110H212" />
        <path d="M158 224H186V190H212" />
        <path d="M422 100H478" />
        <path d="M478 124H446V178H422" className="is-dashed" />
        <path d="M422 226H478" />
        <circle cx="422" cy="100" r="3.5" />
        <circle cx="422" cy="226" r="3.5" />
      </g>
      <text x="432" y="90" className="diagram-note">
        query
      </text>
      <text x="432" y="152" className="diagram-note">
        answer
      </text>
      <text x="478" y="286" className="diagram-caption">
        CONTEXT LIVES IN VARIABLES
      </text>
    </svg>
  );
}

export function ModulesMorph() {
  const [activeId, setActiveId] = useState<StrategyId>("cot");
  const tabRefs = useRef<Record<StrategyId, HTMLButtonElement | null>>({
    predict: null,
    cot: null,
    react: null,
    rlm: null,
  });
  const active = STRATEGIES.find((item) => item.id === activeId) ?? STRATEGIES[1]!;
  const codeHtml = useMemo(() => highlightCode(active.code, "python"), [active.code]);

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      next = (index + 1) % STRATEGIES.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      next = (index - 1 + STRATEGIES.length) % STRATEGIES.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = STRATEGIES.length - 1;
    }
    if (next < 0) return;
    event.preventDefault();
    const target = STRATEGIES[next]!;
    setActiveId(target.id);
    tabRefs.current[target.id]?.focus();
  };

  return (
    <section className="section morph theme-oxblood" id="modules" aria-labelledby="modules-title">
      <div className="container">
        <header className="sec-head" data-reveal>
          <span className="sec-head__index">02 / Metamorphosis</span>
          <span className="sec-head__latin italic-la">Same signature, different mind.</span>
        </header>
        <div className="sec-head__body" data-reveal>
          <h2 className="sec-head__title" id="modules-title">
            换一个模块，
            <br />
            换一种思维。
          </h2>
          <div className="sec-head__side">
            <p className="sec-head__lead">
              签名描述任务，模块决定模型怎样完成它：直接作答、先推理、调用工具，还是把上下文放进
              REPL 里用代码探索。
            </p>
            <p className="sec-head__note">SAME INTERFACE · DIFFERENT INFERENCE-TIME STRATEGY</p>
          </div>
        </div>

        <div className="morph__body" data-reveal>
          <div
            className="morph__tabs"
            role="tablist"
            aria-label="选择模块策略"
            aria-orientation="vertical"
          >
            {STRATEGIES.map((item, index) => {
              const selected = item.id === activeId;
              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    tabRefs.current[item.id] = node;
                  }}
                  id={`morph-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="morph-panel"
                  tabIndex={selected ? 0 : -1}
                  className={`morph__tab${selected ? " is-active" : ""}`}
                  onClick={() => setActiveId(item.id)}
                  onKeyDown={(event) => onTabKeyDown(event, index)}
                >
                  <span className="morph__tab-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="morph__tab-main">
                    <span className="morph__tab-name italic-la">{item.name}</span>
                    <span className="morph__tab-zh">{item.zh}</span>
                  </span>
                  <span className="morph__tab-cost">{item.cost}</span>
                </button>
              );
            })}
            <p className="morph__tabs-note">
              模块只改变推理时的执行方式，不会改写你的任务契约。优化器仍然可以作用于模块内部的预测器。
            </p>
          </div>

          <div
            className="morph__panel"
            id="morph-panel"
            role="tabpanel"
            aria-labelledby={`morph-tab-${active.id}`}
            key={active.id}
            data-strategy={active.id}
          >
            <div className="morph__panel-head">
              <div>
                <span className="morph__eyebrow">SELECTED MODULE · {active.cost}</span>
                <h3 className="morph__title italic-la">{active.name}</h3>
              </div>
              <span className="morph__zh">{active.zh}</span>
            </div>

            <div className="morph__code ink-code">
              <div className="morph__code-bar">
                <span>program.py</span>
                <CopyButton
                  text={active.code}
                  className="wb__copy"
                  label="复制"
                  copiedLabel="已复制"
                />
              </div>
              <pre tabIndex={0} aria-label={`${active.name} 模块代码`}>
                <code dangerouslySetInnerHTML={{ __html: codeHtml }} />
              </pre>
            </div>

            <div className="morph__grid">
              <div className="morph__figure">
                <span className="morph__figure-label">执行拓扑 / Execution topology</span>
                <Diagram id={active.id} />
              </div>
              <div className="morph__explain">
                <p className="morph__desc">{active.desc}</p>
                <ul className="morph__points">
                  {active.points.map((point, index) => (
                    <li key={point}>
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      {point}
                    </li>
                  ))}
                </ul>
                <Link to={`/docs/${active.doc}`} className="morph__link">
                  查看{" "}
                  {active.doc === "rlm"
                    ? "RLM"
                    : active.doc === "tools-react"
                      ? "ReAct 与工具"
                      : "模块"}{" "}
                  章节
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
