import { SITE } from "../../data/site";
import { Link } from "../../lib/router";
import { Workbench } from "./Workbench";

export function Hero() {
  return (
    <section className="hero" id="top" aria-labelledby="hero-title">
      <div className="hero__grid" aria-hidden="true" />
      <div className="container hero__inner">
        <div className="hero__copy">
          <p className="hero__eyebrow">
            <span className="hero__eyebrow-dot" aria-hidden="true" />
            <span>Stanford NLP</span>
            <span className="hero__slash">/</span>
            <span>DSPy {SITE.version}</span>
            <span className="hero__slash">/</span>
            <span>MIT</span>
          </p>

          <h1 className="hero__title" id="hero-title">
            <span className="hero__line">别写提示词。</span>
            <span className="hero__line">
              去写<span className="hero__accent">程序</span>。
            </span>
          </h1>

          <p className="hero__en italic-la">Program, don't prompt, your LLMs.</p>

          <p className="hero__lead">
            DSPy 把任务声明成<strong>签名</strong>，把策略封装进<strong>模块</strong>，再让
            <strong>优化器</strong>
            依据指标，把整份程序编译到更好的状态。少一点脆弱的咒语，多一点可以维护、组合与演进的软件。
          </p>

          <div className="hero__actions">
            <Link to="/docs/first-program" className="btn btn--solid">
              写第一个程序
            </Link>
            <Link to="/docs/overview" className="btn btn--line">
              阅读概览
            </Link>
          </div>

          <dl className="hero__meta">
            <div>
              <dt>语言</dt>
              <dd>Python {SITE.python}</dd>
            </div>
            <div>
              <dt>版本</dt>
              <dd>{SITE.version}</dd>
            </div>
            <div>
              <dt>许可证</dt>
              <dd>{SITE.license}</dd>
            </div>
            <div>
              <dt>起点</dt>
              <dd>Stanford NLP</dd>
            </div>
          </dl>
        </div>

        <div className="hero__stage" data-reveal>
          <Workbench />
        </div>
      </div>

      <div className="hero__baseline container" aria-hidden="true">
        <span className="hero__baseline-line" />
        <span className="hero__baseline-label">Declarative</span>
        <span className="hero__baseline-dot" />
        <span className="hero__baseline-label">Self-improving</span>
        <span className="hero__baseline-dot" />
        <span className="hero__baseline-label">Python</span>
        <span className="hero__baseline-line" />
      </div>
    </section>
  );
}
