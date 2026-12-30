import { Link } from "../../lib/router";

const PAPERS = [
  {
    date: "Dec 2022",
    name: "DSP",
    title: "Demonstrate–Search–Predict",
    note: "把检索与语言模型组合成知识密集型任务的模块化流水线。",
    href: "https://arxiv.org/abs/2212.14024",
  },
  {
    date: "Oct 2023",
    name: "DSPy",
    title: "Compiling Declarative LM Calls",
    note: "把声明式语言模型调用编译成可自我改进的程序，获 ICLR 2024 收录。",
    href: "https://arxiv.org/abs/2310.03714",
  },
  {
    date: "Jun 2024",
    name: "MIPROv2",
    title: "Optimizing Instructions & Demonstrations",
    note: "为多阶段语言模型程序联合优化指令与示例。",
    href: "https://arxiv.org/abs/2406.11695",
  },
  {
    date: "Jul 2024",
    name: "BetterTogether",
    title: "Fine-tuning + Prompt Optimization",
    note: "微调与提示词优化并不是二选一，交替进行可以互相放大。",
    href: "https://arxiv.org/abs/2407.10930",
  },
  {
    date: "Jul 2025",
    name: "GEPA",
    title: "Reflective Prompt Evolution",
    note: "用自然语言反思演化提示词，在多项任务上胜过强化学习微调。",
    href: "https://arxiv.org/abs/2507.19457",
  },
  {
    date: "Dec 2025",
    name: "RLM",
    title: "Recursive Language Models",
    note: "把超长上下文交给可编程的递归语言模型，在 REPL 中分解问题。",
    href: "https://arxiv.org/abs/2512.24601",
  },
];

const COMPANIES = [
  "Shopify",
  "Databricks",
  "Dropbox",
  "JetBlue",
  "Moody's",
  "Replit",
  "AWS",
  "Sephora",
  "VMware",
];

export function FieldSection() {
  return (
    <section className="section field" id="field" aria-labelledby="field-title">
      <div className="container">
        <header className="field__head" data-reveal>
          <div className="field__index">
            <span>06</span>
            <span>FIELD NOTES / 现场</span>
          </div>
          <div className="field__head-grid">
            <h2 className="field__title" id="field-title">
              从论文里的方法，
              <br />到<span>生产线上的程序</span>。
            </h2>
            <p className="field__lead">
              DSPy
              的研究脉络从组合检索与语言模型开始，一路走到反思式提示词演化。这些方法已经进入不同团队的生产系统，处理抽取、评审、迁移与代理任务。
            </p>
          </div>
        </header>

        <div className="field__cases" data-reveal>
          <article className="case case--lead">
            <div className="case__meta">
              <span>01 / 生产案例</span>
              <span>元数据抽取 · GEPA</span>
            </div>
            <div className="case__body">
              <div className="case__copy">
                <h3 className="case__name">Shopify</h3>
                <p>
                  把单提示词的 GPT-5 任务迁到 DSPy，换用较小的 Qwen 模型并经 GEPA 优化：成本降低约
                  <strong> 75 倍</strong>，可靠性约为原来的 <strong>2 倍</strong>。
                </p>
              </div>
              <div className="case__figure" aria-label="成本降低约 75 倍">
                <b>75×</b>
                <span>更低的成本</span>
              </div>
            </div>
          </article>

          <article className="case case--side">
            <div className="case__meta">
              <span>02 / 生产案例</span>
              <span>Dash 相关性评审</span>
            </div>
            <div className="case__copy">
              <h3 className="case__name">Dropbox</h3>
              <p>
                用 DSPy
                与提示词优化器替换原来的评审提示词，换到更小的模型后准确率翻倍，并在相同成本下标注了
                <strong> 10–100 倍</strong>的数据。
              </p>
            </div>
            <div className="case__figure case__figure--inline">
              <b>2×</b>
              <span>准确率翻倍</span>
            </div>
          </article>
        </div>

        <div className="field__strip" aria-label="使用 DSPy 的团队">
          <span className="field__strip-label">IN PRODUCTION</span>
          <div className="field__companies">
            {COMPANIES.map((company) => (
              <span key={company}>{company}</span>
            ))}
          </div>
          <p>生产环境还使用 MLflow Tracing 做可观测性，并提供异步与流式接口。</p>
        </div>

        <div className="timeline" data-reveal>
          <div className="timeline__head">
            <span>研究脉络 / LINEAGE</span>
            <span>A SHORT LINEAGE OF IDEAS · 2022 — 2025</span>
          </div>
          <ol className="timeline__list">
            {PAPERS.map((paper) => (
              <li key={paper.name} className="timeline__item">
                <div className="timeline__top">
                  <span className="timeline__dot" aria-hidden="true" />
                  <span className="timeline__date">{paper.date}</span>
                </div>
                <h3 className="timeline__name">{paper.name}</h3>
                <span className="timeline__paper">{paper.title}</span>
                <p className="timeline__note">{paper.note}</p>
                <a className="timeline__link" href={paper.href} target="_blank" rel="noreferrer">
                  arXiv
                </a>
              </li>
            ))}
          </ol>
        </div>

        <div className="field__foot">
          <div className="field__links">
            <Link to="/docs/production" className="link-underline">
              生产与可观测性
            </Link>
            <a
              className="link-underline"
              href="https://dspy.ai/community/use-cases/"
              target="_blank"
              rel="noreferrer"
            >
              更多案例
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
