import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import {
  DOC_SECTIONS,
  DOCS,
  docNumber,
  getDoc,
  getDocNeighbours,
  type DocEntry,
} from "../data/docs";
import { loadMarkdown, renderMarkdown, type TocItem } from "../data/docsContent";
import { writeClipboard } from "../lib/clipboard";
import { useDocumentScrollProgress, useEscape } from "../lib/hooks";
import { Link, navigate, scrollToHash, usePageMeta, useRoute } from "../lib/router";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { NotFound } from "./NotFound";

const EMPTY_TOC: TocItem[] = [];

function openSearch() {
  window.dispatchEvent(new CustomEvent("dspy:open-search"));
}

function DocNav({ activeSlug, onSelect }: { activeSlug: string; onSelect?: () => void }) {
  return (
    <nav className="docs-nav" aria-label="手册章节">
      {DOC_SECTIONS.map((section) => {
        const items = DOCS.filter((doc) => doc.section === section.id);
        if (!items.length) return null;
        return (
          <div key={section.id} className="docs-nav__group">
            <div className="docs-nav__group-head">
              <span>{section.label}</span>
              <em className="italic-la">{section.latin}</em>
            </div>
            <ul>
              {items.map((doc) => {
                const active = doc.slug === activeSlug;
                return (
                  <li key={doc.slug}>
                    <Link
                      to={`/docs/${doc.slug}`}
                      className={`docs-nav__link${active ? " is-active" : ""}`}
                      aria-current={active ? "page" : undefined}
                      onClick={onSelect}
                    >
                      <span className="docs-nav__num">{docNumber(doc.slug)}</span>
                      <span>{doc.nav}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function SidebarTop({ onSearch }: { onSearch?: () => void }) {
  return (
    <div className="docs-side__top">
      <div className="docs-side__brand">
        <span className="docs-side__brand-label">MANUAL / 手册</span>
        <span className="docs-side__brand-ver">DSPy 3.5.1</span>
      </div>
      <button type="button" className="docs-side__search" onClick={onSearch ?? openSearch}>
        <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="8.6" cy="8.6" r="5.4" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M12.7 12.7 17 17"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        <span>搜索手册</span>
        <kbd>⌘K</kbd>
      </button>
    </div>
  );
}

function MenuIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2 4h12M2 8h12M2 12h8" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function DocsPage() {
  const route = useRoute();
  const slug = route.path === "/docs" ? "overview" : route.path.replace(/^\/docs\//, "");
  const doc = getDoc(slug) as DocEntry | undefined;

  const [rendered, setRendered] = useState<{ html: string; toc: TocItem[]; chars: number } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const articleRef = useRef<HTMLElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const drawerToggleRef = useRef<HTMLButtonElement | null>(null);
  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);

  useDocumentScrollProgress();
  usePageMeta(
    doc ? `${doc.title} · DSPy 手册` : "未找到页面 · DSPy",
    doc?.description ?? "未找到对应章节。",
    `/docs/${slug}`,
  );
  useEscape(drawerOpen, () => setDrawerOpen(false));

  useEffect(() => {
    setDrawerOpen(false);
    if (!doc) {
      setRendered(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setRendered(null);
    setActiveId("");
    loadMarkdown(slug)
      .then((raw) => {
        if (cancelled) return;
        if (!raw) {
          setRendered(null);
          setLoading(false);
          return;
        }
        const result = renderMarkdown(raw);
        setRendered({
          ...result,
          chars: raw.replace(/\s+/g, "").length,
        });
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setRendered(null);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug, doc]);

  useEffect(() => {
    if (!drawerOpen) return;
    document.body.classList.add("menu-open");
    const drawer = drawerRef.current;
    const timer = window.setTimeout(() => drawerCloseRef.current?.focus(), 40);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !drawer) return;
      const focusable = Array.from(
        drawer.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
      ).filter((node) => node.offsetParent !== null);
      if (!focusable.length) return;
      const current = focusable.indexOf(document.activeElement as HTMLElement);
      if (event.shiftKey && current <= 0) {
        event.preventDefault();
        focusable[focusable.length - 1]?.focus();
      } else if (!event.shiftKey && current === focusable.length - 1) {
        event.preventDefault();
        focusable[0]?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.classList.remove("menu-open");
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      drawerToggleRef.current?.focus({ preventScroll: true });
    };
  }, [drawerOpen]);

  // Scrollspy for the right-hand table of contents
  const toc = rendered?.toc ?? EMPTY_TOC;
  useEffect(() => {
    if (!toc.length || typeof IntersectionObserver === "undefined") return;
    setActiveId((current) => current || toc[0]?.id || "");
    const headings = toc
      .map((item) => document.getElementById(item.id))
      .filter((node): node is HTMLElement => Boolean(node));
    if (!headings.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) setActiveId(visible[0].target.id);
      },
      { rootMargin: "-100px 0px -68% 0px", threshold: [0, 1] },
    );
    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, [toc, slug]);

  // Clipboard + internal links inside rendered markdown
  useEffect(() => {
    if (!rendered) return;
    const root = articleRef.current;
    if (!root) return;

    const onClick = async (event: Event) => {
      const target = event.target as HTMLElement;

      const copyButton = target.closest<HTMLButtonElement>(".doc-code__copy");
      if (copyButton) {
        const code = copyButton.dataset.code ?? "";
        try {
          await writeClipboard(code);
          copyButton.textContent = "已复制";
          copyButton.classList.add("is-done");
        } catch {
          copyButton.textContent = "复制失败";
        }
        window.setTimeout(() => {
          if (copyButton.isConnected) {
            copyButton.textContent = "复制";
            copyButton.classList.remove("is-done");
          }
        }, 1700);
        return;
      }

      const anchor = target.closest<HTMLAnchorElement>("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";

      if (anchor.dataset.internal === "true") {
        const to = anchor.dataset.to;
        if (to) {
          event.preventDefault();
          navigate(to);
        }
        return;
      }

      if (href.startsWith("#")) {
        const id = href.slice(1);
        const heading = document.getElementById(id);
        if (heading) {
          event.preventDefault();
          const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          heading.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${window.location.search}#${id}`,
          );
          setActiveId(id);
        }
      }
    };

    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [rendered, slug]);

  useEffect(() => {
    if (!rendered || !doc) return;
    if (route.hash) {
      const cancel = scrollToHash(route.hash, "instant");
      return cancel;
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [rendered, doc, slug, route.hash]);

  if (!doc) return <NotFound />;

  const section = DOC_SECTIONS.find((item) => item.id === doc.section);
  const { prev, next } = getDocNeighbours(slug);
  const minutes = rendered ? Math.max(2, Math.round(rendered.chars / 420)) : null;

  const scrollToToc = (event: ReactMouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault();
    const node = document.getElementById(id);
    if (!node) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}#${id}`,
    );
    setActiveId(id);
  };

  const closeDrawer = () => setDrawerOpen(false);

  return (
    <div className="docs-shell">
      <SiteHeader />

      <div className="docs-mobile-bar">
        <div className="container docs-mobile-bar__inner">
          <button
            ref={drawerToggleRef}
            type="button"
            className="docs-mobile-bar__btn"
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            aria-controls="docs-drawer"
          >
            <MenuIcon />
            目录
          </button>
          <span className="docs-mobile-bar__title">{doc.nav}</span>
          <button type="button" className="docs-mobile-bar__btn" onClick={openSearch}>
            搜索
          </button>
        </div>
      </div>

      <div className="container docs-layout">
        <aside className="docs-sidebar" aria-label="手册导航">
          <div className="docs-sidebar__sticky">
            <SidebarTop />
            <DocNav activeSlug={slug} />
          </div>
        </aside>

        {drawerOpen && (
          <div
            className="docs-drawer-overlay"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeDrawer();
            }}
          >
            <aside
              id="docs-drawer"
              ref={drawerRef}
              className="docs-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="手册导航"
            >
              <div className="docs-drawer__head">
                <span className="kicker">Manual Index</span>
                <button
                  ref={drawerCloseRef}
                  type="button"
                  className="docs-drawer__close"
                  onClick={closeDrawer}
                >
                  关闭
                </button>
              </div>
              <div className="docs-drawer__body">
                <SidebarTop
                  onSearch={() => {
                    closeDrawer();
                    openSearch();
                  }}
                />
                <DocNav activeSlug={slug} onSelect={closeDrawer} />
              </div>
            </aside>
          </div>
        )}

        <main className="docs-main" id="main">
          <div className="docs-crumb">
            <span>手册</span>
            <span className="docs-crumb__sep" aria-hidden="true">
              /
            </span>
            <span>{section?.label}</span>
            <span className="docs-crumb__sep" aria-hidden="true">
              /
            </span>
            <span className="docs-crumb__num">{docNumber(slug)}</span>
          </div>

          <header className="doc-hero">
            <div className="doc-hero__meta">
              <span className="doc-hero__eyebrow">{doc.eyebrow}</span>
              <span className="doc-hero__meta-item italic-la">{section?.latin}</span>
              {minutes && <span className="doc-hero__meta-item">阅读约 {minutes} 分钟</span>}
            </div>
            <h1 className="doc-hero__title">{doc.title}</h1>
            <p className="doc-hero__desc">{doc.description}</p>
            <div className="doc-hero__rule" aria-hidden="true">
              <span />
            </div>
          </header>

          {loading ? (
            <div className="doc-skeleton" aria-hidden="true">
              <span style={{ width: "28%" }} />
              <span style={{ width: "94%" }} />
              <span style={{ width: "88%" }} />
              <span style={{ width: "96%" }} />
              <span style={{ width: "52%" }} />
              <span className="doc-skeleton__block" />
              <span style={{ width: "90%" }} />
              <span style={{ width: "84%" }} />
            </div>
          ) : rendered ? (
            <article
              ref={articleRef}
              className="doc-article"
              dangerouslySetInnerHTML={{ __html: rendered.html }}
            />
          ) : (
            <p className="doc-missing">这一章暂时没有内容。</p>
          )}

          <nav className="doc-pager" aria-label="章节翻页">
            {prev ? (
              <Link to={`/docs/${prev.slug}`} className="doc-pager__link doc-pager__link--prev">
                <span className="doc-pager__label">上一章 · {docNumber(prev.slug)}</span>
                <span className="doc-pager__title">{prev.title}</span>
                <span className="doc-pager__desc">{prev.description}</span>
              </Link>
            ) : (
              <span className="doc-pager__empty" aria-hidden="true" />
            )}
            {next ? (
              <Link to={`/docs/${next.slug}`} className="doc-pager__link doc-pager__link--next">
                <span className="doc-pager__label">下一章 · {docNumber(next.slug)}</span>
                <span className="doc-pager__title">{next.title}</span>
                <span className="doc-pager__desc">{next.description}</span>
              </Link>
            ) : (
              <Link to="/" className="doc-pager__link doc-pager__link--next">
                <span className="doc-pager__label">读完了</span>
                <span className="doc-pager__title">回到首页</span>
                <span className="doc-pager__desc">回顾 DSPy 的三层原语与核心互动。</span>
              </Link>
            )}
          </nav>

          <div className="doc-footnote">
            <span>DSPy 3.5.1</span>
            <span>MIT License</span>
            <span>依据 Stanford NLP 公开文档整理</span>
          </div>
        </main>

        <aside className="docs-toc" aria-label="本页目录">
          <div className="docs-toc__sticky">
            <span className="docs-toc__label">本页目录 / On this page</span>
            {toc.length > 0 ? (
              <ul className="docs-toc__list">
                {toc.map((item) => (
                  <li key={item.id} className={item.level === 3 ? "is-level-3" : ""}>
                    <a
                      href={`#${item.id}`}
                      className={activeId === item.id ? "is-active" : ""}
                      onClick={(event) => scrollToToc(event, item.id)}
                    >
                      {item.text}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="docs-toc__empty">{loading ? "正在整理目录…" : "本章没有分节。"}</p>
            )}
            <div className="docs-toc__meta">
              <span>CHAPTER</span>
              <b>
                {docNumber(slug)} / {String(DOCS.length).padStart(2, "0")}
              </b>
              <span>VERSION</span>
              <b>DSPy 3.5.1</b>
            </div>
          </div>
        </aside>
      </div>

      <SiteFooter />
    </div>
  );
}
