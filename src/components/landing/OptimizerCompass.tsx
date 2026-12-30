import { useMemo, useState, type CSSProperties } from "react";
import { highlightCode } from "../../lib/highlight";
import { Link } from "../../lib/router";

type Bottleneck = "instruction" | "demos" | "both" | "weights";
type Budget = "light" | "heavy";

type Rec = {
  id: string;
  name: string;
  zh: string;
  desc: string;
  bullets: string[];
  code: string;
  note: string;
  doc: string;
  docLabel: string;
};

const BOTTLENECKS: { id: Bottleneck; label: string; desc: string }[] = [
  { id: "instruction", label: "指令措辞不对", desc: "示例不错，但模型总误解任务或格式" },
  { id: "demos", label: "缺少好示例", desc: "输出风格摇摆，需要示范来锚定" },
  { id: "both", label: "两者都弱", desc: "指令与示例都需要系统搜索" },
  { id: "weights", label: "模型本身到上限", desc: "有可微调模型，准备动参数" },
];

const BUDGETS: { id: Budget; label: string; desc: string }[] = [
  { id: "light", label: "轻量", desc: "少量调用，快速验证方向" },
  { id: "heavy", label: "充足", desc: "愿意投入更多调用换质量上限" },
];

const RECS: Record<string, Rec> = {
  copro: {
    id: "copro",
    name: "COPRO",
    zh: "轻量指令搜索",
    desc: "固定示例不动，让提示模型广度优先生成候选指令，再逐层筛选；成本清晰可控。",
    bullets: ["指令别扭、示例已经不错", "还没有反馈型 metric", "先做一轮低成本验证"],
    code: `opt = dspy.COPRO(
    metric=metric, breadth=8, depth=2)
compiled = opt.compile(
    program, trainset=trainset)`,
    note: "总调用量大约是 breadth × depth × 预测器数量。",
    doc: "optimizers",
    docLabel: "优化器选择",
  },
  gepa: {
    id: "gepa",
    name: "GEPA",
    zh: "反思式提示词演化",
    desc: "维护候选种群，沿每个样本的帕累托前沿采样；反思模型读取失败反馈，变异指令并合并互补候选。",
    bullets: [
      "metric 返回 Prediction(score, feedback)",
      "可以用更强的 reflection_lm",
      "Agent、工具任务或指令是主要瓶颈",
    ],
    code: `opt = dspy.GEPA(
    metric=feedback_metric, auto="medium",
    reflection_lm=dspy.LM("openai/gpt-5.4"),
)
compiled = opt.compile(
    program, trainset=train, valset=val)`,
    note: "auto 可取 light / medium / heavy，且不能与 max_full_evals、max_metric_calls 同时设置。",
    doc: "gepa",
    docLabel: "GEPA 优化",
  },
  bootstrap: {
    id: "bootstrap",
    name: "BootstrapFewShot",
    zh: "安全的起点",
    desc: "用 metric 筛出成功的执行轨迹，作为 few-shot 示例附加到预测器上；几乎总是优于零样本。",
    bullets: ["刚开始，不知道什么有效", "metric 可靠，想先拿一个基线", "不想在编译阶段调用太多 LM"],
    code: `opt = dspy.BootstrapFewShot(
    metric=metric, max_bootstrapped_demos=4,
)
compiled = opt.compile(
    program, trainset=trainset)`,
    note: "示例调优容易贴合训练集；验证集要单独留出。",
    doc: "optimizers",
    docLabel: "优化器选择",
  },
  bootstrap_rs: {
    id: "bootstrap_rs",
    name: "BootstrapRS",
    zh: "示例集合随机搜索",
    desc: "多次运行 BootstrapFewShot，用不同随机种子得到不同的示例组合，再按验证分数挑出最好的一份。",
    bullets: ["示例质量随尝试波动很大", "愿意多评估几个候选程序", "只需要优化示例，不改指令"],
    code: `opt = dspy.BootstrapRS(
    metric=metric, num_candidate_programs=16,
)
compiled = opt.compile(
    program, trainset=trainset)`,
    note: "它是 BootstrapFewShotWithRandomSearch 的别名，可用 stop_at_score 提前停止。",
    doc: "optimizers",
    docLabel: "优化器选择",
  },
  mipro: {
    id: "mipro",
    name: "MIPROv2",
    zh: "指令与示例联合搜索",
    desc: "把指令和示例放进同一个搜索空间，用贝叶斯优化在两者之间分配预算，适合两者都弱的阶段。",
    bullets: ["指令与示例同时拖后腿", "预算足以支持多轮提议与评估", "需要一个稳健的联合基线"],
    code: `opt = dspy.MIPROv2(
    metric=metric, auto="medium")
compiled = opt.compile(
    program, trainset=trainset)`,
    note: "auto 档位翻译为提议与评估预算；如果 metric 富含文字反馈，也可以对照 GEPA。",
    doc: "optimizers",
    docLabel: "优化器选择",
  },
  finetune: {
    id: "finetune",
    name: "BootstrapFinetune",
    zh: "把轨迹写进权重",
    desc: "把 metric 筛选出的成功轨迹转成训练数据，微调学生模型；它是提示词优化触顶后的最后一根杠杆。",
    bullets: ["提示词优化已经收敛或触顶", "LM 具备 .finetune() 接口", "愿意承担训练与部署成本"],
    code: `opt = dspy.BootstrapFinetune(
    metric=metric)
compiled = opt.compile(
    program, trainset=trainset)`,
    note: "可微调的 LM 才能使用；dspy.BetterTogether 能把提示优化与权重微调编排为组合流程。",
    doc: "optimizers",
    docLabel: "优化器选择",
  },
};

function recommend(bottleneck: Bottleneck, budget: Budget): { rec: Rec; meta: string } {
  if (bottleneck === "weights") {
    return { rec: RECS.finetune!, meta: "瓶颈：模型权重 · 先让提示词优化触顶，再微调参数" };
  }
  if (bottleneck === "instruction") {
    return budget === "light"
      ? { rec: RECS.copro!, meta: "瓶颈：指令 · 预算：轻量" }
      : { rec: RECS.gepa!, meta: "瓶颈：指令 · 预算：充足" };
  }
  if (bottleneck === "demos") {
    return budget === "light"
      ? { rec: RECS.bootstrap!, meta: "瓶颈：示例 · 预算：轻量" }
      : { rec: RECS.bootstrap_rs!, meta: "瓶颈：示例 · 预算：充足" };
  }
  const rec = budget === "light" ? RECS.mipro! : { ...RECS.mipro! };
  return {
    rec,
    meta: `瓶颈：指令与示例 · 预算：${budget === "light" ? "轻量" : "充足"}`,
  };
}

export function OptimizerCompass() {
  const [bottleneck, setBottleneck] = useState<Bottleneck>("instruction");
  const [budget, setBudget] = useState<Budget>("heavy");
  const { rec, meta } = recommend(bottleneck, budget);
  const code = useMemo(() => {
    if (rec.id === "mipro") {
      return `opt = dspy.MIPROv2(
    metric=metric, auto="${budget === "light" ? "light" : "heavy"}")
compiled = opt.compile(
    program, trainset=trainset)`;
    }
    return rec.code;
  }, [rec, budget]);
  const html = useMemo(() => highlightCode(code, "python"), [code]);
  const leverActive = {
    instruction: bottleneck === "instruction" || bottleneck === "both",
    demos: bottleneck === "demos" || bottleneck === "both",
    weights: bottleneck === "weights",
  };

  return (
    <section className="section compass" id="compass" aria-labelledby="compass-title">
      <div className="container">
        <header className="sec-head" data-reveal>
          <span className="sec-head__index">04 / Compass</span>
          <span className="sec-head__latin italic-la">
            Find the bottleneck, then turn the lever.
          </span>
        </header>
        <div className="sec-head__body" data-reveal>
          <h2 className="sec-head__title" id="compass-title">
            先找瓶颈，
            <br />
            再选优化器。
          </h2>
          <div className="sec-head__side">
            <p className="sec-head__lead">
              十几个优化器其实只转动三根杠杆：指令、示例与权重。回答两个问题，找到一个值得先试的方向。
            </p>
            <p className="sec-head__note">
              DSPy 不会自动挑选优化器；auto 参数只决定某个优化器自己的预算
            </p>
          </div>
        </div>

        <div className="compass__body">
          <div className="compass__controls" data-reveal>
            <div className="compass__question" role="group" aria-labelledby="compass-q1">
              <div className="compass__q-head">
                <span className="compass__q-num">Q1</span>
                <h3 id="compass-q1">现在最拖后腿的是什么？</h3>
              </div>
              <div className="compass__options compass__options--four">
                {BOTTLENECKS.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`compass__option${bottleneck === item.id ? " is-active" : ""}`}
                    aria-pressed={bottleneck === item.id}
                    onClick={() => setBottleneck(item.id)}
                  >
                    <span className="compass__option-index">0{index + 1}</span>
                    <span className="compass__option-label">{item.label}</span>
                    <span className="compass__option-desc">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="compass__question" role="group" aria-labelledby="compass-q2">
              <div className="compass__q-head">
                <span className="compass__q-num">Q2</span>
                <h3 id="compass-q2">编译预算有多少？</h3>
              </div>
              <div className="compass__options compass__options--two">
                {BUDGETS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`compass__option compass__option--wide${budget === item.id ? " is-active" : ""}`}
                    aria-pressed={budget === item.id}
                    onClick={() => setBudget(item.id)}
                  >
                    <span className="compass__option-label">{item.label}</span>
                    <span className="compass__option-desc">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="compass__levers" aria-label="优化器作用的三根杠杆">
              <div className="compass__levers-head">
                <span>LEVERS / 被优化的对象</span>
                <span>每一次编译只动其中一根或两根</span>
              </div>
              {(
                [
                  {
                    id: "instruction",
                    en: "Instructions",
                    zh: "指令",
                    pos: "改写签名里的自然语言指令",
                  },
                  { id: "demos", en: "Demos", zh: "示例", pos: "挑选并注入 few-shot 示范" },
                  { id: "weights", en: "Weights", zh: "权重", pos: "把成功轨迹写进模型参数" },
                ] as const
              ).map((lever) => (
                <div key={lever.id} className={`lever${leverActive[lever.id] ? " is-active" : ""}`}>
                  <span className="lever__name">
                    <b className="italic-la">{lever.en}</b>
                    <em>{lever.zh}</em>
                  </span>
                  <span className="lever__track" aria-hidden="true">
                    <i style={{ transform: `scaleX(${leverActive[lever.id] ? 1 : 0.12})` }} />
                  </span>
                  <span className="lever__desc">
                    {leverActive[lever.id] ? lever.pos : "本次不触碰"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div
            className="compass__result-wrap"
            data-reveal
            style={{ "--reveal-delay": "100ms" } as CSSProperties}
          >
            <div className="compass__result theme-dark" key={`${rec.id}-${budget}`}>
              <div className="compass__result-top">
                <span className="compass__result-kicker">RECOMMENDATION</span>
                <span className="compass__result-meta">{meta}</span>
              </div>
              <div className="compass__result-head">
                <h3 className="compass__result-name italic-la">{rec.name}</h3>
                <span className="compass__result-zh">{rec.zh}</span>
              </div>
              <p className="compass__result-desc">{rec.desc}</p>

              <div className="compass__result-grid">
                <div>
                  <h4>什么时候先选它</h4>
                  <ul className="compass__bullets">
                    {rec.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                </div>
                <div className="compass__code ink-code">
                  <div className="compass__code-bar">
                    <span>compile.py</span>
                    <span>{rec.name}</span>
                  </div>
                  <pre tabIndex={0} aria-label={`${rec.name} 编译示例`}>
                    <code dangerouslySetInnerHTML={{ __html: html }} />
                  </pre>
                </div>
              </div>

              <div className="compass__result-foot">
                <p>
                  <span>注意</span>
                  {rec.note}
                </p>
                <Link to={`/docs/${rec.doc}`} className="compass__result-link">
                  {rec.docLabel}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
