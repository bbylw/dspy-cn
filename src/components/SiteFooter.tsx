import { DOC_SECTIONS, DOCS } from "../data/docs";
import { NAV_LINKS, SITE } from "../data/site";
import { Link } from "../lib/router";
import { LogoMark } from "./ui/Logo";

const footerDocs = [
  "overview",
  "first-program",
  "signatures",
  "gepa",
  "optimizers",
  "rlm",
  "cheatsheet",
];

export function SiteFooter() {
  const docs = footerDocs
    .map((slug) => DOCS.find((item) => item.slug === slug))
    .filter((item): item is (typeof DOCS)[number] => Boolean(item));

  return (
    <footer className="site-footer theme-dark">
      <div className="container">
        <div className="site-footer__masthead" data-reveal>
          <p className="site-footer__statement">
            <span className="site-footer__statement-zh">程序是写出来的。</span>
            <span className="site-footer__statement-en italic-la">
              Better programs are compiled.
            </span>
          </p>
          <div className="site-footer__brand" aria-hidden="true">
            <span className="site-footer__brand-word italic-la">dspy</span>
            <span className="site-footer__brand-ver">3.5.1</span>
          </div>
        </div>

        <div className="site-footer__grid">
          <div className="site-footer__col site-footer__col--about">
            <div className="site-footer__logo">
              <LogoMark size={26} />
              <span>dspy</span>
            </div>
            <p>
              DSPy 是用于<em>编程而非提示</em>语言模型的 Python
              框架。声明签名，替换模块，再让优化器按指标编译它们。
            </p>
            <p className="site-footer__fine">
              Declarative Self-improving Python. 由 Stanford NLP 团队发起与维护。
            </p>
          </div>

          <div className="site-footer__col">
            <h3 className="site-footer__col-title">页面</h3>
            <ul>
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link to={link.href}>{link.label}</Link>
                </li>
              ))}
              <li>
                <Link to="/docs/overview">手册</Link>
              </li>
            </ul>
          </div>

          <div className="site-footer__col">
            <h3 className="site-footer__col-title">手册</h3>
            <ul>
              {docs.map((doc) => (
                <li key={doc.slug}>
                  <Link to={`/docs/${doc.slug}`}>{doc.nav}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="site-footer__col">
            <h3 className="site-footer__col-title">项目</h3>
            <ul>
              <li>
                <a href={SITE.github} target="_blank" rel="noreferrer">
                  Stanford NLP / DSPy
                </a>
              </li>
              <li>
                <a href={SITE.pypi} target="_blank" rel="noreferrer">
                  PyPI · dspy
                </a>
              </li>
              <li>
                <a href={SITE.officialDocs} target="_blank" rel="noreferrer">
                  dspy.ai
                </a>
              </li>
              <li>
                <Link to="/docs/license">MIT License</Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="site-footer__bottom">
          <p>
            <span>DSPy</span>
            <span>{SITE.version}</span>
            <span>{SITE.license}</span>
            <span>Stanford NLP</span>
          </p>
          <p className="site-footer__bottom-note">
            页面内容依据 DSPy {SITE.version} 的公开资料整理 · 标识由 Chuyi Zhang 设计
            <span className="site-footer__section-count">
              {DOC_SECTIONS.length} 卷 · {DOCS.length} 篇
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
