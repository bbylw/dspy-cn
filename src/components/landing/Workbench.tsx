import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildWorkbenchCode,
  getTask,
  OPTIMIZERS,
  STRATEGIES,
  TASKS,
  type OptimizerId,
  type StrategyId,
  type TaskId,
} from "../../data/workbench";
import { highlightCode } from "../../lib/highlight";
import { CopyButton } from "../ui/CopyButton";

type Phase = "idle" | "running" | "done";

function stepLabels(signature: string, strategy: StrategyId, optimizer: OptimizerId) {
  const moduleLabel =
    strategy === "predict"
      ? "Predict 前向调用"
      : strategy === "cot"
        ? "ChainOfThought 推理轨迹"
        : "ReAct 工具循环";
  const optimizerLabel =
    optimizer === "gepa"
      ? "GEPA 反思演化"
      : optimizer === "mipro"
        ? "MIPROv2 联合搜索"
        : "BootstrapFewShot 引导示例";
  return [
    `解析 ${signature} 签名`,
    `渲染适配器并执行 ${moduleLabel}`,
    `${optimizerLabel} · 按 metric 编译`,
    "写入可复用的程序状态",
  ];
}

export function Workbench() {
  const [taskId, setTaskId] = useState<TaskId>("triage");
  const [strategy, setStrategy] = useState<StrategyId>("cot");
  const [optimizer, setOptimizer] = useState<OptimizerId>("gepa");
  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState(0);
  const timers = useRef<number[]>([]);
  const task = getTask(taskId);

  const code = useMemo(
    () => buildWorkbenchCode(task, strategy, optimizer),
    [task, strategy, optimizer],
  );
  const html = useMemo(() => highlightCode(code, "python"), [code]);
  const lineCount = code.split("\n").length;
  const steps = useMemo(
    () => stepLabels(task.signatureName, strategy, optimizer),
    [task.signatureName, strategy, optimizer],
  );

  const clearTimers = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  };

  useEffect(() => {
    clearTimers();
    setPhase("idle");
    setStep(0);
  }, [taskId, strategy, optimizer]);

  useEffect(() => () => clearTimers(), []);

  const run = () => {
    if (phase === "running") return;
    clearTimers();
    setPhase("running");
    setStep(0);
    const delays = [480, 960, 1460, 1840];
    delays.forEach((delay, index) => {
      timers.current.push(
        window.setTimeout(() => {
          if (index === delays.length - 1) {
            setPhase("done");
            setStep(4);
          } else {
            setStep(index + 1);
          }
        }, delay),
      );
    });
  };

  const selectedScores = task.scores[optimizer];
  const delta = selectedScores.after - selectedScores.before;

  const outputLines = useMemo(() => {
    const lines = [task.prediction];
    if (strategy === "cot") lines.push(task.reasoning);
    if (strategy === "react") lines.push(task.history);
    return lines;
  }, [task, strategy]);

  const outputHtml = useMemo(
    () => outputLines.map((line) => highlightCode(line, "python")),
    [outputLines],
  );

  const progress = phase === "done" ? 1 : Math.min(0.94, 0.12 + step * 0.25);

  return (
    <div
      className={`wb${phase === "running" ? " is-running" : ""}${phase === "done" ? " is-done" : ""}`}
      id="workbench"
    >
      <div className="wb__top">
        <div className="wb__title">
          <span className="wb__lamp" aria-hidden="true" />
          <span>编译器工作台</span>
          <em className="italic-la">Compiler Workbench</em>
        </div>
        <span className="wb__badge">交互演示</span>
      </div>

      <div className="wb__controls">
        <div className="wb__group" role="group" aria-labelledby="wb-task-label">
          <span className="wb__label" id="wb-task-label">
            <b>01</b> 任务
          </span>
          <div className="wb__seg">
            {TASKS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={taskId === item.id ? "is-active" : ""}
                aria-pressed={taskId === item.id}
                onClick={() => setTaskId(item.id)}
              >
                {item.tab}
              </button>
            ))}
          </div>
        </div>

        <div className="wb__group" role="group" aria-labelledby="wb-strategy-label">
          <span className="wb__label" id="wb-strategy-label">
            <b>02</b> 模块策略
          </span>
          <div className="wb__seg">
            {STRATEGIES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={strategy === item.id ? "is-active" : ""}
                aria-pressed={strategy === item.id}
                onClick={() => setStrategy(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="wb__group" role="group" aria-labelledby="wb-opt-label">
          <span className="wb__label" id="wb-opt-label">
            <b>03</b> 优化器
          </span>
          <div className="wb__seg">
            {OPTIMIZERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={optimizer === item.id ? "is-active" : ""}
                aria-pressed={optimizer === item.id}
                onClick={() => setOptimizer(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="wb__editor ink-code">
        <div className="wb__editor-bar">
          <div className="wb__file">
            <span className="wb__file-dot" aria-hidden="true" />
            <span>{task.file}</span>
            <span className="wb__file-lang">PYTHON</span>
          </div>
          <CopyButton text={code} className="wb__copy" label="复制代码" copiedLabel="已复制" />
        </div>
        <div className="wb__editor-scroll" tabIndex={0} aria-label={`${task.file} 代码`}>
          <div className="wb__nums" aria-hidden="true">
            {Array.from({ length: lineCount }, (_, index) => (
              <span key={index}>{index + 1}</span>
            ))}
          </div>
          <pre className="wb__pre">
            <code dangerouslySetInnerHTML={{ __html: html }} />
          </pre>
        </div>
        <div className="wb__stamp" aria-hidden="true">
          <span>{phase === "done" ? "COMPILED" : phase === "running" ? "COMPILING" : "DRAFT"}</span>
          <small>DSPy 3.5.1</small>
        </div>
      </div>

      <div className="wb__runbar">
        <button
          type="button"
          className={`wb__run${phase === "running" ? " is-running" : ""}`}
          onClick={run}
          disabled={phase === "running"}
        >
          <span className="wb__run-icon" aria-hidden="true" />
          {phase === "running" ? "正在编译…" : phase === "done" ? "重新编译" : "编译并运行"}
        </button>
        <div className="wb__runinfo">
          <span className="wb__hint">{task.hint}</span>
          <span className="wb__bar" aria-hidden="true">
            <i style={{ transform: `scaleX(${progress})` }} />
          </span>
        </div>
      </div>

      <div className="wb__output" aria-live="polite">
        <div className="wb__output-bar">
          <span>OUTPUT / 运行结果</span>
          <span className="wb__output-mode">
            {task.tabEn} · {STRATEGIES.find((item) => item.id === strategy)?.label} ·{" "}
            {OPTIMIZERS.find((item) => item.id === optimizer)?.label}
          </span>
        </div>

        {phase === "idle" ? (
          <div className="wb__idle">
            <p className="wb__idle-en italic-la">Awaiting compile.</p>
            <p>选择任务、模块策略与优化器，然后按下“编译并运行”。</p>
          </div>
        ) : phase === "running" ? (
          <ol className="wb__steps">
            {steps.map((label, index) => (
              <li
                key={label}
                className={index < step ? "is-done" : index === step ? "is-active" : ""}
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
                <span>{label}</span>
                <i aria-hidden="true" />
              </li>
            ))}
          </ol>
        ) : (
          <div className="wb__result">
            <div className="wb__result-code">
              <div className="wb__result-label">预测与轨迹</div>
              {outputHtml.map((line, index) => (
                <pre key={index} className="wb__result-line">
                  <span className="wb__chevron" aria-hidden="true">
                    &gt;
                  </span>
                  <code dangerouslySetInnerHTML={{ __html: line }} />
                </pre>
              ))}
            </div>
            <div className="wb__score">
              <div className="wb__score-head">
                <span>metric</span>
                <span className="wb__score-delta">+{delta.toFixed(2)}</span>
              </div>
              <div className="wb__score-row">
                <span className="wb__score-name">基线</span>
                <span className="wb__score-track">
                  <i style={{ transform: `scaleX(${selectedScores.before})` }} />
                </span>
                <span className="wb__score-val">{selectedScores.before.toFixed(2)}</span>
              </div>
              <div className="wb__score-row is-after">
                <span className="wb__score-name">编译后</span>
                <span className="wb__score-track">
                  <i style={{ transform: `scaleX(${selectedScores.after})` }} />
                </span>
                <span className="wb__score-val">{selectedScores.after.toFixed(2)}</span>
              </div>
              <p className="wb__score-note">分数为界面机制演示，并非实测基准。</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
