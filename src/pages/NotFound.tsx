import { useRef } from "react";
import { useRevealOnScroll } from "../lib/hooks";
import { Link, usePageMeta } from "../lib/router";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";

export function NotFound() {
  const rootRef = useRef<HTMLDivElement>(null);
  usePageMeta("未找到页面 · DSPy", "这一页没有被编译出来。", "/404");
  useRevealOnScroll(rootRef);

  return (
    <div className="notfound-page" ref={rootRef}>
      <SiteHeader />
      <main className="notfound" id="main">
        <div className="container notfound__inner">
          <span className="notfound__code italic-la" aria-hidden="true">
            404
          </span>
          <div className="notfound__copy" data-reveal>
            <span className="kicker">Unresolved reference</span>
            <h1 className="notfound__title">
              这一页，
              <br />
              没有被编译出来。
            </h1>
            <p className="notfound__desc">
              地址可能已经变动，或者这条路径从未存在。回到首页，或从概览重新进入手册。
            </p>
            <div className="notfound__actions">
              <Link to="/" className="btn btn--solid">
                回到首页
              </Link>
              <Link to="/docs/overview" className="btn btn--line">
                打开手册
              </Link>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
