import { SITE } from "../../data/site";
import { Link } from "../../lib/router";
import { CopyButton } from "../ui/CopyButton";

const INSTALL = "pip install -U dspy";

export function ClosingCta() {
  return (
    <section className="closing" aria-labelledby="closing-title">
      <div className="container closing__inner">
        <div className="closing__head" data-reveal>
          <div className="closing__kicker">
            <span>07 / Final Note</span>
            <span className="italic-la">Compile once. Improve often.</span>
          </div>
          <h2 className="closing__title" id="closing-title">
            把提示词，
            <br />
            交给<em className="italic-la">编译器</em>。
          </h2>
        </div>

        <div className="closing__side" data-reveal>
          <p className="closing__lead">
            从一条签名开始。读完第一章，你会得到一个能运行、能替换模块、也能被指标编译的 DSPy 程序。
          </p>

          <div className="closing__install">
            <div className="closing__install-label">在终端里开始</div>
            <div className="closing__command">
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

        <span className="closing__ghost italic-la" aria-hidden="true">
          dspy
        </span>
      </div>
    </section>
  );
}
