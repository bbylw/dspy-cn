import { useMemo, type CSSProperties } from "react";
import { highlightCode } from "../../lib/highlight";
import { Link } from "../../lib/router";
import { CopyButton } from "../ui/CopyButton";

const SIGNATURE_CODE = `class Triage(dspy.Signature):
    """Route a support ticket."""
    ticket: str = dspy.InputField()
    urgency: Literal["low", "high"] = dspy.OutputField()
    team: str = dspy.OutputField()`;

const MODULE_CODE = `# 直接完成
classify = dspy.Predict(Triage)

# 先推理，再回答
classify = dspy.ChainOfThought(Triage)

# 加上工具与循环
classify = dspy.ReAct(Triage, tools=[search])`;

const OPTIMIZER_CODE = `tp = dspy.GEPA(
    metric=semantic_f1,
    auto="medium",
)
compiled = tp.compile(rag, trainset)
compiled.save("rag.v2.json")

# 官方文档示例
# Before 0.41 F1 / After 0.63 F1`;

function CodeSpecimen({
  code,
  label,
  copyLabel,
}: {
  code: string;
  label: string;
  copyLabel: string;
}) {
  const html = useMemo(() => highlightCode(code, "python"), [code]);
  return (
    <div className="spec ink-code">
      <div className="spec__bar">
        <span className="spec__lang">{label}</span>
        <CopyButton text={code} className="spec__copy" label={copyLabel} copiedLabel="已复制" />
      </div>
      <pre tabIndex={0} aria-label={`${label} 代码示例`}>
        <code dangerouslySetInnerHTML={{ __html: html }} />
      </pre>
    </div>
  );
}

export function Primitives() {
  return (
    <section className="section grammar" id="grammar" aria-labelledby="grammar-title">
      <div className="container">
        <header className="sec-head" data-reveal>
          <span className="sec-head__index">01 / Grammar</span>
          <span className="sec-head__latin italic-la">Three primitives, one language.</span>
        </header>
        <div
          className="sec-head__body"
          data-reveal
          style={{ "--reveal-delay": "60ms" } as CSSProperties}
        >
          <h2 className="sec-head__title" id="grammar-title">
            三种原语，
            <br />
            一整套编程语言。
          </h2>
          <div className="sec-head__side">
            <p className="sec-head__lead">
              DSPy
              不要求你写更长的提示词。它给你一套更小的语言：用签名说清任务，用模块决定策略，用优化器把程序编译到指标上。
            </p>
            <p className="sec-head__note">
              SIGNATURE / MODULE / OPTIMIZER · 任何规模的 DSPy 程序都由这三层组成
            </p>
          </div>
        </div>

        <div className="primitives">
          <article
            className="prim"
            data-reveal
            style={{ "--reveal-delay": "40ms" } as CSSProperties}
          >
            <header className="prim__head">
              <span className="prim__roman italic-la" aria-hidden="true">
                I
              </span>
              <div>
                <h3 className="prim__name italic-la">Signatures</h3>
                <p className="prim__role">声明任务 · Declare the task</p>
              </div>
            </header>
            <p className="prim__say">
              把“我要什么”写成带类型的输入与输出契约，而不是一段容易失灵的提示词。
            </p>
            <CodeSpecimen code={SIGNATURE_CODE} label="triage.py · signature" copyLabel="复制" />
            <footer className="prim__foot">
              <span className="prim__foot-num">01</span>
              <p>字段名、类型和描述本身就是模型读到的规格。命名，是最便宜的一次优化。</p>
              <Link to="/docs/signatures" className="link-underline">
                签名
              </Link>
            </footer>
          </article>

          <article
            className="prim"
            data-reveal
            style={{ "--reveal-delay": "120ms" } as CSSProperties}
          >
            <header className="prim__head">
              <span className="prim__roman italic-la" aria-hidden="true">
                II
              </span>
              <div>
                <h3 className="prim__name italic-la">Modules</h3>
                <p className="prim__role">替换策略 · Swap the strategy</p>
              </div>
            </header>
            <p className="prim__say">
              同一份签名，可以交给不同的执行策略：直接回答、先推理再作答、调用工具，或者进入递归
              REPL。
            </p>
            <CodeSpecimen code={MODULE_CODE} label="triage.py · module" copyLabel="复制" />
            <footer className="prim__foot">
              <span className="prim__foot-num">02</span>
              <p>改一个类名就能换掉推理方式；接口不变，调用方式也不变。</p>
              <Link to="/docs/modules" className="link-underline">
                模块
              </Link>
            </footer>
          </article>

          <article
            className="prim"
            data-reveal
            style={{ "--reveal-delay": "200ms" } as CSSProperties}
          >
            <header className="prim__head">
              <span className="prim__roman italic-la" aria-hidden="true">
                III
              </span>
              <div>
                <h3 className="prim__name italic-la">Optimizers</h3>
                <p className="prim__role">编译程序 · Compile the program</p>
              </div>
            </header>
            <p className="prim__say">
              给程序一份训练样本与一个指标函数，优化器会自动改写指令、挑选示例，直到验证分数收敛。
            </p>
            <CodeSpecimen code={OPTIMIZER_CODE} label="optimize.py · GEPA" copyLabel="复制" />
            <div
              className="prim__ledger"
              aria-label="官方文档示例：使用 GEPA 后语义 F1 从 0.41 提升到 0.63"
            >
              <div className="prim__ledger-item">
                <span>编译前</span>
                <b className="italic-la">0.41</b>
                <em>F1</em>
              </div>
              <span className="prim__ledger-rule" aria-hidden="true">
                <i />
              </span>
              <div className="prim__ledger-item is-after">
                <span>编译后</span>
                <b className="italic-la">0.63</b>
                <em>F1</em>
              </div>
              <small>官方文档示例</small>
            </div>
            <footer className="prim__foot">
              <span className="prim__foot-num">03</span>
              <p>
                <code>.compile()</code> 返回新程序；<code>.save()</code> 留下可移植的优化状态。
              </p>
              <Link to="/docs/gepa" className="link-underline">
                GEPA
              </Link>
            </footer>
          </article>
        </div>
      </div>
    </section>
  );
}
