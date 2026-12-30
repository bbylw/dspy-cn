import { SITE } from "../../data/site";
import { Link } from "../../lib/router";
import { CopyButton } from "../ui/CopyButton";

const INSTALL = "pip install -U dspy";

export function ClosingCta() {
  return (
    <section className="closing" aria-labelledby="closing-title">
      <div className="closing__mesh" aria-hidden="true" />
      <div className="container closing__inner">
        <div className="closing__top" data-reveal>
          <span className="closing__index">07 / FINAL PASS</span>
          <span className="closing__latin">compile once. improve often.</span>
        </div>

        <div className="closing__main">
          <h2 className="closing__title" id="closing-title" data-reveal>
            把提示词，
            <br />
            交给<span>编译器</span>。
          </h2>

          <div className="closing__side" data-reveal>
            <p className="closing__lead">
              从一条签名开始。读完第一章，你会得到一个能运行、能替换模块、也能被指标编译的 DSPy
              程序。
            </p>

            <div className="closing__install">
              <div className="closing__install-label">在终端里开始</div>
              <div className="closing__command ink-code">
                <code>
                  <span aria-hidden="true">$ </span>
                  {INSTALL}
                </code>
                <CopyButton
                  text={INSTALL}
                  className="closing__copy"
                  label="复制命令"
                  copiedLabel="已复制"
                />
              </div>
            </div>

            <div className="closing__actions">
              <Link to="/docs/first-program" className="btn btn--accent">
                进入手册
              </Link>
              <a href={SITE.github} target="_blank" rel="noreferrer" className="btn btn--line">
                在 GitHub 查看
              </a>
            </div>

            <p className="closing__fine">
              DSPy {SITE.version} · Python {SITE.python} · {SITE.license} · Stanford NLP
            </p>
          </div>
        </div>

        <div className="closing__ticker" aria-hidden="true">
          <span>SIGNATURE</span>
          <i />
          <span>MODULE</span>
          <i />
          <span>METRIC</span>
          <i />
          <span>COMPILE</span>
          <i />
          <span>SAVE</span>
          <i />
          <span>SHIP</span>
        </div>
      </div>
    </section>
  );
}
