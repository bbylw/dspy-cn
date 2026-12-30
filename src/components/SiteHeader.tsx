import { useEffect, useRef, useState } from "react";
import { NAV_LINKS, SITE } from "../data/site";
import { useEscape, useScrolled } from "../lib/hooks";
import { Link, useRoute } from "../lib/router";
import { Logo } from "./ui/Logo";

function SearchIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="8.6" cy="8.6" r="5.4" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12.7 12.7 17 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function openSearch() {
  window.dispatchEvent(new CustomEvent("dspy:open-search"));
}

export function SiteHeader() {
  const route = useRoute();
  const scrolled = useScrolled(18);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const isDocs = route.path === "/docs" || route.path.startsWith("/docs/");

  useEscape(menuOpen, () => setMenuOpen(false));

  useEffect(() => {
    setMenuOpen(false);
  }, [route.path, route.hash]);

  useEffect(() => {
    if (!menuOpen) return;
    document.body.classList.add("menu-open");
    const menu = menuRef.current;
    const timer = window.setTimeout(() => {
      menu?.querySelector<HTMLElement>("a, button")?.focus();
    }, 40);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !menu) return;
      const focusable = Array.from(
        menu.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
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
      toggleRef.current?.focus({ preventScroll: true });
    };
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header
      className={`site-header${scrolled ? " is-scrolled" : ""}${isDocs ? " is-docs" : ""}${menuOpen ? " is-open" : ""}`}
    >
      <div className="container site-header__inner">
        <Logo onNavigate={closeMenu} />

        <nav className="site-nav" aria-label="页面导航">
          {NAV_LINKS.map((link) => (
            <Link key={link.href} to={link.href} className="site-nav__link">
              {link.label}
            </Link>
          ))}
          <Link
            to="/docs/overview"
            className={`site-nav__link${isDocs ? " is-active" : ""}`}
            aria-current={isDocs ? "page" : undefined}
          >
            手册
          </Link>
        </nav>

        <div className="site-header__actions">
          <button type="button" className="header-search" onClick={openSearch}>
            <SearchIcon />
            <span className="header-search__text">搜索手册</span>
            <kbd className="header-search__kbd">⌘K</kbd>
          </button>
          <a
            className="header-gh"
            href={SITE.github}
            target="_blank"
            rel="noreferrer"
            aria-label="DSPy GitHub"
          >
            GitHub
          </a>
          <Link to={isDocs ? "/" : "/docs/overview"} className="btn btn--solid btn--sm header-cta">
            {isDocs ? "返回首页" : "阅读手册"}
          </Link>
          <button
            ref={toggleRef}
            type="button"
            className="menu-toggle"
            aria-label={menuOpen ? "关闭菜单" : "打开菜单"}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
          </button>
        </div>
      </div>

      <div
        id="mobile-menu"
        ref={menuRef}
        className={`mobile-menu${menuOpen ? " is-open" : ""}`}
        aria-hidden={!menuOpen}
      >
        <div className="container mobile-menu__inner">
          <div className="mobile-menu__head">
            <span className="kicker">Index</span>
            <button type="button" className="mobile-menu__close" onClick={closeMenu}>
              关闭
            </button>
          </div>
          <nav className="mobile-menu__nav" aria-label="移动端导航">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                to={link.href}
                className="mobile-menu__link"
                onClick={closeMenu}
              >
                <span className="mobile-menu__num">{link.index}</span>
                <span className="mobile-menu__label">{link.label}</span>
              </Link>
            ))}
            <Link to="/docs/overview" className="mobile-menu__link" onClick={closeMenu}>
              <span className="mobile-menu__num">07</span>
              <span className="mobile-menu__label">手册</span>
            </Link>
          </nav>
          <div className="mobile-menu__foot">
            <p className="mobile-menu__quote italic-la">Program, don't prompt, your LLMs.</p>
            <div className="mobile-menu__meta">
              <button
                type="button"
                className="link-underline"
                onClick={() => {
                  closeMenu();
                  openSearch();
                }}
              >
                搜索手册
              </button>
              <a className="link-underline" href={SITE.github} target="_blank" rel="noreferrer">
                GitHub
              </a>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
