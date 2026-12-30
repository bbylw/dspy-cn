import { STATS, SITE } from "../../data/site";
import { Link } from "../../lib/router";
import { Workbench } from "./Workbench";

export function Hero() {
  return (
    <section className="hero" id="top" aria-labelledby="hero-title">
      <div className="hero__mesh" aria-hidden="true" />
      <svg
        className="hero__trace"
        viewBox="0 0 1320 760"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0 118H118V228H238" />
        <path d="M0 646H236V548H494V646H1320" />
        <path d="M1124 0V92H1226" />
        <circle cx="238" cy="228" r="4" />
        <circle cx="494" cy="548" r="4" />
        <circle cx="1226" cy="92" r="4" />
        <rect x="236" y="546" width="4" height="4" className="is-solid" />
      </svg>
      <div className="hero__ghost" aria-hidden="true">
        COMPILE
      </div>

      <div className="container hero__inner">
        <div className="hero__copy">
          <p className="hero__eyebrow">
            <span className="hero__status">
              <i aria-hidden="true" />
              Stanford NLP
            </span>
            <span>DSPy {SITE.version}</span>
            <span>MIT</span>
          </p>

          <h1 className="hero__title" id="hero-title">
            <span className="hero__line">别写提示词。</span>
            <span className="hero__line">
              去写<span className="hero__token">程序</span>。
            </span>
          </h1>

          <p className="hero__sub">program, don't prompt, your LLMs.</p>

          <p className="hero__lead">
            DSPy 把任务声明成<strong>签名</strong>，把策略封装进<strong>模块</strong>，再让
            <strong>优化器</strong>
            依据指标，把整份程序编译到更好的状态。少一点脆弱的咒语，多一点可以维护、组合与演进的软件。
          </p>

          <div className="hero__actions">
            <Link to="/docs/first-program" className="btn btn--accent">
              写第一个程序
            </Link>
            <Link to="/docs/overview" className="btn btn--line">
              阅读概览
            </Link>
          </div>

          <div className="hero__pipeline" aria-hidden="true">
            <span className="is-muted">prompt</span>
            <i />
            <span>Signature</span>
            <i />
            <span>Module</span>
            <i />
            <span>Metric</span>
            <i />
            <span className="is-hot">Compiled</span>
          </div>
        </div>

        <div className="hero__stage" data-reveal>
          <Workbench />
        </div>
      </div>

      <div className="container hero__stats-wrap" data-reveal>
        <div className="hero__stats-label">
          <span>PROJECT SIGNAL</span>
          <span>DATA / 2026.12</span>
        </div>
        <dl className="hero__stats">
          {STATS.map((item) => (
            <div key={item.label} className="hero__stat">
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
              <span>{item.note}</span>
            </div>
          ))}
        </dl>
        <p className="hero__stats-source">
          数据截至 2026.12 · 来源：GitHub API、PyPI 下载统计与项目 README
        </p>
      </div>
    </section>
  );
}
