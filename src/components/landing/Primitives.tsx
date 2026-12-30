import { useMemo } from "react";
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
        <header className="grammar__head" data-reveal>
          <div className="grammar__index">
            <span className="grammar__index-num">01</span>
            <span>GRAMMAR / 语法</span>
          </div>
          <div className="grammar__head-grid">
            <h2 className="grammar__title" id="grammar-title">
              三种原语，
              <br />
              一整套<span>编程语言</span>。
            </h2>
            <div className="grammar__intro">
              <p>
                DSPy
                不要求你写更长的提示词。它给你一套更小的语言：用签名说清任务，用模块决定策略，用优化器把程序编译到指标上。
              </p>
              <p className="grammar__note">
                SIGNATURE / MODULE / OPTIMIZER · 任何规模的 DSPy 程序都由这三层组成
              </p>
            </div>
          </div>
        </header>

        <div className="primitives">
          <article className="prim prim--signature" data-reveal>
            <div className="prim__id">
              <span className="prim__num" aria-hidden="true">
                01
              </span>
              <div>
                <h3 className="prim__name">Signatures</h3>
                <p className="prim__role">声明任务 · Declare the task</p>
              </div>
            </div>
            <div className="prim__copy">
              <p className="prim__say">
                把“我要什么”写成带类型的输入与输出契约，而不是一段容易失灵的提示词。
              </p>
              <p className="prim__foot">
                字段名、类型和描述本身就是模型读到的规格。命名，是最便宜的一次优化。
              </p>
              <Link to="/docs/signatures" className="link-underline">
                签名
              </Link>
            </div>
            <div className="prim__spec">
              <CodeSpecimen code={SIGNATURE_CODE} label="triage.py · signature" copyLabel="复制" />
            </div>
          </article>

          <article className="prim prim--modules" data-reveal>
            <div className="prim__id">
              <span className="prim__num" aria-hidden="true">
                02
              </span>
              <div>
                <h3 className="prim__name">Modules</h3>
                <p className="prim__role">替换策略 · Swap the strategy</p>
              </div>
            </div>
            <div className="prim__copy">
              <p className="prim__say">
                同一份签名，可以交给不同的执行策略：直接回答、先推理再作答、调用工具，或者进入递归
                REPL。
              </p>
              <p className="prim__foot">改一个类名就能换掉推理方式；接口不变，调用方式也不变。</p>
              <Link to="/docs/modules" className="link-underline">
                模块
              </Link>
            </div>
            <div className="prim__spec">
              <CodeSpecimen code={MODULE_CODE} label="triage.py · module" copyLabel="复制" />
            </div>
          </article>

          <article className="prim prim--optimizers" data-reveal>
            <div className="prim__id">
              <span className="prim__num" aria-hidden="true">
                03
              </span>
              <div>
                <h3 className="prim__name">Optimizers</h3>
                <p className="prim__role">编译程序 · Compile the program</p>
              </div>
            </div>
            <div className="prim__copy">
              <p className="prim__say">
                给程序一份训练样本与一个指标函数，优化器会自动改写指令、挑选示例，直到验证分数收敛。
              </p>
              <div
                className="prim__ledger"
                aria-label="官方文档示例：使用 GEPA 后语义 F1 从 0.41 提升到 0.63"
              >
                <div className="prim__ledger-item">
                  <span>编译前</span>
                  <b>0.41</b>
                </div>
                <i className="prim__ledger-rule" aria-hidden="true" />
                <div className="prim__ledger-item is-after">
                  <span>编译后</span>
                  <b>0.63</b>
                </div>
                <small>官方文档示例 · F1</small>
              </div>
              <p className="prim__foot">
                <code>.compile()</code> 返回新程序；<code>.save()</code> 留下可移植的优化状态。
              </p>
              <Link to="/docs/gepa" className="link-underline">
                GEPA
              </Link>
            </div>
            <div className="prim__spec">
              <CodeSpecimen code={OPTIMIZER_CODE} label="optimize.py · GEPA" copyLabel="复制" />
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
