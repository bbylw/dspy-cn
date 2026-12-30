import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "../../lib/router";

type Candidate = { step: number; score: number; label: string };

type Generation = {
  name: string;
  summary: string;
  feedback: string;
  minus: string;
  plus: string;
  added: Candidate[];
};

const GENS: Generation[] = [
  {
    name: "基线",
    summary: "先执行，再打分",
    feedback: "3 个训练样本里，有 2 个把输入中的季节词原样写进了诗里。",
    minus: "写一首关于给定地点、季节与情绪的俳句。",
    plus: "先按签名执行并收集失败样本，不改写指令。",
    added: [
      { step: 0, score: 0.72, label: "seed" },
      { step: 5, score: 0.74, label: "bootstrap" },
    ],
  },
  {
    name: "反思",
    summary: "反馈进入指令",
    feedback: "反馈：“不要直接写出季节词或情绪词，用具体意象暗示它们。”",
    minus: "直接表达季节与情绪。",
    plus: "用具体意象暗示季节；不要复述输入中的词。",
    added: [
      { step: 16, score: 0.785, label: "mutation A" },
      { step: 21, score: 0.77, label: "mutation B" },
    ],
  },
  {
    name: "合并",
    summary: "互补候选融合",
    feedback: "两个候选分别在“地点锚点”和“稀疏措辞”上胜出，触发 merge。",
    minus: "堆叠形容词来营造氛围。",
    plus: "少用形容词与冠词；优先具体名词与现在时动词。",
    added: [
      { step: 34, score: 0.825, label: "mutation C" },
      { step: 40, score: 0.806, label: "mutation D" },
      { step: 47, score: 0.846, label: "merge C+D" },
    ],
  },
  {
    name: "聚焦",
    summary: "修正地点锚点",
    feedback: "音节已经稳定，但有两个诗节读不出具体地点。",
    minus: "泛化的自然意象。",
    plus: "每首诗至少锚定一个地点特有的物件、声音或表面。",
    added: [
      { step: 62, score: 0.872, label: "mutation E" },
      { step: 71, score: 0.851, label: "mutation F" },
    ],
  },
  {
    name: "收敛",
    summary: "帕累托前沿胜出",
    feedback: "候选在不重复输入、音节与地点锚点三类样本上互补；合并后聚合分数最高。",
    minus: "继续一般性润色。",
    plus: "整合胜出候选：具体地点锚点 + 稀疏意象 + 严格 5-7-5。",
    added: [
      { step: 88, score: 0.896, label: "mutation G" },
      { step: 95, score: 0.881, label: "mutation H" },
      { step: 103, score: 0.908, label: "final merge" },
    ],
  },
];

const CHART = { w: 620, h: 330, left: 64, right: 28, top: 26, bottom: 48 };
const X_MAX = 110;
const Y_MIN = 0.68;
const Y_MAX = 0.95;

function xScale(step: number) {
  return CHART.left + (step / X_MAX) * (CHART.w - CHART.left - CHART.right);
}

function yScale(score: number) {
  return CHART.top + ((Y_MAX - score) / (Y_MAX - Y_MIN)) * (CHART.h - CHART.top - CHART.bottom);
}

export function GepaLab() {
  const [gen, setGen] = useState(GENS.length - 1);
  const [playing, setPlaying] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return;
    timerRef.current = window.setInterval(() => {
      setGen((value) => {
        if (value >= GENS.length - 1) {
          setPlaying(false);
          return value;
        }
        return value + 1;
      });
    }, 1350);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [playing]);

  const cumulative = useMemo(() => GENS.slice(0, gen + 1).flatMap((item) => item.added), [gen]);
  const currentAdded = GENS[gen]!.added;
  const currentSet = useMemo(
    () => new Set(currentAdded.map((item) => `${item.step}-${item.score}`)),
    [currentAdded],
  );
  const frontier = useMemo(() => {
    let best = -Infinity;
    return [...cumulative]
      .sort((a, b) => a.step - b.step)
      .filter((item) => {
        if (item.score > best) {
          best = item.score;
          return true;
        }
        return false;
      });
  }, [cumulative]);
  const best = frontier[frontier.length - 1] ?? cumulative[0]!;
  const bestKey = `${best.step}-${best.score}`;
  const yTicks = [0.7, 0.75, 0.8, 0.85, 0.9, 0.95];
  const xTicks = [0, 25, 50, 75, 100];

  const next = () => {
    setPlaying(false);
    setGen((value) => Math.min(GENS.length - 1, value + 1));
  };
  const prev = () => {
    setPlaying(false);
    setGen((value) => Math.max(0, value - 1));
  };
  const reset = () => {
    setPlaying(false);
    setGen(0);
  };

  const active = GENS[gen]!;
  const liveText = `第 ${gen} 代，${active.name}：${active.summary}。当前最佳分数 ${best.score.toFixed(3)}。${active.feedback}`;

  return (
    <div className="gepa-lab" aria-label="GEPA 反思演化演示">
      <div className="gepa-lab__head">
        <div className="gepa-lab__title">
          <span className="gepa-lab__dot" aria-hidden="true" />
          <span>GEPA · 反思演化实验</span>
        </div>
        <div className="gepa-lab__head-actions">
          <span className="gepa-lab__chip">机制演示</span>
          <button type="button" className="gepa-lab__reset" onClick={reset}>
            从头开始
          </button>
        </div>
      </div>

      <div className="gepa-lab__steps" role="group" aria-label="演化代数">
        {GENS.map((item, index) => (
          <button
            key={item.name}
            type="button"
            className={`gepa-lab__step${index === gen ? " is-active" : ""}${index < gen ? " is-passed" : ""}`}
            aria-current={index === gen ? "step" : undefined}
            onClick={() => {
              setPlaying(false);
              setGen(index);
            }}
          >
            <span>G{index}</span>
            <em>{item.name}</em>
          </button>
        ))}
      </div>

      <div className="gepa-lab__chart">
        <svg
          viewBox={`0 0 ${CHART.w} ${CHART.h}`}
          role="img"
          aria-label={`GEPA 候选分布与帕累托前沿。${liveText}`}
        >
          <defs>
            <linearGradient id="gepa-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {yTicks.map((tick) => (
            <g key={tick}>
              <line
                x1={CHART.left}
                x2={CHART.w - CHART.right}
                y1={yScale(tick)}
                y2={yScale(tick)}
                className="gepa-chart__grid"
              />
              <text
                x={CHART.left - 12}
                y={yScale(tick) + 3}
                textAnchor="end"
                className="gepa-chart__tick"
              >
                {tick.toFixed(2)}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <g key={tick}>
              <line
                x1={xScale(tick)}
                x2={xScale(tick)}
                y1={CHART.top}
                y2={CHART.h - CHART.bottom}
                className="gepa-chart__grid"
              />
              <text
                x={xScale(tick)}
                y={CHART.h - CHART.bottom + 22}
                textAnchor="middle"
                className="gepa-chart__tick"
              >
                {tick}
              </text>
            </g>
          ))}
          <line
            x1={CHART.left}
            x2={CHART.left}
            y1={CHART.top}
            y2={CHART.h - CHART.bottom}
            className="gepa-chart__axis"
          />
          <line
            x1={CHART.left}
            x2={CHART.w - CHART.right}
            y1={CHART.h - CHART.bottom}
            y2={CHART.h - CHART.bottom}
            className="gepa-chart__axis"
          />
          <text x={CHART.left} y={16} className="gepa-chart__label">
            VALIDATION SCORE
          </text>
          <text
            x={CHART.w - CHART.right}
            y={CHART.h - 8}
            textAnchor="end"
            className="gepa-chart__label"
          >
            SEARCH STEPS
          </text>

          {frontier.length > 1 && (
            <path
              d={`M${frontier.map((item) => `${xScale(item.step)} ${yScale(item.score)}`).join(" L ")}`}
              className="gepa-chart__frontier"
            />
          )}

          {cumulative.map((item) => {
            const key = `${item.step}-${item.score}`;
            const isNew = currentSet.has(key);
            const isBest = key === bestKey;
            const inFrontier = frontier.some(
              (point) => point.step === item.step && point.score === item.score,
            );
            return (
              <g
                key={key}
                className={`gepa-chart__point${isNew ? " is-new" : ""}${isBest ? " is-best" : ""}`}
              >
                <circle
                  cx={xScale(item.step)}
                  cy={yScale(item.score)}
                  r={isBest ? 6 : isNew ? 5 : 4}
                  className={isNew || inFrontier ? "is-front" : "is-back"}
                />
                <title>{`${item.label} · step ${item.step} · score ${item.score.toFixed(3)}`}</title>
              </g>
            );
          })}

          <g key={`${bestKey}-label`} className="gepa-chart__best">
            <circle
              cx={xScale(best.step)}
              cy={yScale(best.score)}
              r="11"
              className="gepa-chart__ring"
            />
            <text
              x={Math.min(xScale(best.step), CHART.w - CHART.right - 8)}
              y={yScale(best.score) - 18}
              textAnchor={best.step > 82 ? "end" : "middle"}
              className="gepa-chart__best-label"
            >
              best {best.score.toFixed(3)}
            </text>
          </g>
        </svg>
        <span className="gepa-lab__chart-note">
          候选点的分数与步数为机制演示，用于说明帕累托采样；真实运行消耗 metric 调用预算。
        </span>
      </div>

      <div className="gepa-lab__readout">
        <div className="gepa-lab__reflect">
          <div className="gepa-lab__readout-head">
            <span>REFLECT / 反思</span>
            <span className="gepa-lab__gen-label">
              G{gen} · {active.name}
            </span>
          </div>
          <p className="gepa-lab__feedback">{active.feedback}</p>
          <div className="gepa-lab__diff" aria-label="指令变更">
            <p className="is-minus">
              <span aria-hidden="true">−</span>
              {active.minus}
            </p>
            <p className="is-plus">
              <span aria-hidden="true">+</span>
              {active.plus}
            </p>
          </div>
        </div>

        <div className="gepa-lab__stats">
          <div className="gepa-lab__stat gepa-lab__stat--best">
            <span>当前最佳</span>
            <b className="italic-la">{best.score.toFixed(3)}</b>
            <small>聚合验证分数</small>
          </div>
          <div className="gepa-lab__mini">
            <div>
              <span>已评估候选</span>
              <b>{cumulative.length}</b>
            </div>
            <div>
              <span>前沿候选</span>
              <b>{frontier.length}</b>
            </div>
          </div>
        </div>
      </div>

      <div className="gepa-lab__controls">
        <button type="button" className="gepa-lab__btn" onClick={prev} disabled={gen === 0}>
          上一代
        </button>
        <button
          type="button"
          className={`gepa-lab__btn gepa-lab__btn--play${playing ? " is-playing" : ""}`}
          onClick={() => {
            if (gen >= GENS.length - 1) setGen(0);
            setPlaying((value) => !value);
          }}
        >
          {playing ? "暂停演化" : gen >= GENS.length - 1 ? "从头演化" : "自动演化"}
        </button>
        <button
          type="button"
          className="gepa-lab__btn"
          onClick={next}
          disabled={gen === GENS.length - 1}
        >
          下一代
        </button>
      </div>

      <p className="sr-only" aria-live="polite">
        {liveText}
      </p>
    </div>
  );
}

export function GepaSection() {
  return (
    <section className="section gepa theme-dark" id="gepa" aria-labelledby="gepa-title">
      <div className="container">
        <header className="sec-head" data-reveal>
          <span className="sec-head__index">03 / Reflection</span>
          <span className="sec-head__latin italic-la">Let failure teach the prompt.</span>
        </header>
        <div className="sec-head__body" data-reveal>
          <h2 className="sec-head__title" id="gepa-title">
            不猜提示词，
            <br />
            让失败教你改写。
          </h2>
          <div className="sec-head__side">
            <p className="sec-head__lead">
              GEPA
              不靠随机排列组合碰运气。它把每条失败轨迹的分数与文字反馈交给反思模型，改写指令、合并互补候选，再沿着帕累托前沿继续演化。
            </p>
            <p className="sec-head__note">REFLECTIVE PROMPT EVOLUTION · GEPA · ARXIV 2507.19457</p>
          </div>
        </div>

        <div className="gepa__body">
          <div className="gepa__side" data-reveal>
            <ol className="gepa__loop">
              <li>
                <span className="gepa__loop-num">01</span>
                <div>
                  <h3>执行并打分</h3>
                  <p>
                    在学生模型上运行训练样本，让 metric 返回{" "}
                    <code>Prediction(score, feedback)</code>。
                  </p>
                </div>
              </li>
              <li>
                <span className="gepa__loop-num">02</span>
                <div>
                  <h3>反思失败轨迹</h3>
                  <p>
                    反思模型读取低分样本与具体反馈，提出新的任务指令；它只在变异时调用，通常可以用更强的模型。
                  </p>
                </div>
              </li>
              <li>
                <span className="gepa__loop-num">03</span>
                <div>
                  <h3>前沿采样与合并</h3>
                  <p>
                    每个候选按验证集评估；在至少一个样本上胜出的候选留在前沿，合并操作把不同候选的优势拼到一起。
                  </p>
                </div>
              </li>
              <li>
                <span className="gepa__loop-num">04</span>
                <div>
                  <h3>返回聚合最优</h3>
                  <p>
                    <code>.compile()</code> 返回聚合分数最高的新程序，优化后的指令随{" "}
                    <code>.save()</code> 写入 JSON。
                  </p>
                </div>
              </li>
            </ol>

            <div className="gepa__proof">
              <div className="gepa__proof-head">
                <span>官方教程实测</span>
                <span className="italic-la">Haiku benchmark</span>
              </div>
              <div className="gepa__proof-grid">
                <div>
                  <span>gpt-5.4-nano 基线</span>
                  <b className="italic-la">
                    78.1<small>%</small>
                  </b>
                </div>
                <div className="is-accent">
                  <span>GEPA 编译后</span>
                  <b className="italic-la">
                    90.1<small>%</small>
                  </b>
                </div>
              </div>
              <p>
                未优化的 <code>gpt-5.4</code> 在同一条完整俳句指标上是 <strong>82.4%</strong>
                。更小的模型经 GEPA 编译后，更快、更便宜，也更准。
              </p>
              <Link to="/docs/gepa" className="link-underline">
                阅读 GEPA 完整章节
              </Link>
            </div>
          </div>

          <div
            className="gepa__lab-wrap"
            data-reveal
            style={{ "--reveal-delay": "100ms" } as CSSProperties}
          >
            <GepaLab />
          </div>
        </div>
      </div>
    </section>
  );
}
