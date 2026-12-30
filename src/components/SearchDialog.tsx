import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { DOCS, docNumber } from "../data/docs";
import { useEscape } from "../lib/hooks";
import { navigate } from "../lib/router";
import { ensureSearchIndex, searchDocs, SEARCH_SUGGESTIONS, type SearchEntry } from "../lib/search";

type Result = SearchEntry & { score: number };

export function SearchDialog() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [active, setActive] = useState(0);
  const [ready, setReady] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const restoreRef = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    restoreRef.current?.focus?.({ preventScroll: true });
  }, []);

  useEscape(open, close);

  useEffect(() => {
    const onOpen = () => {
      restoreRef.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (open) close();
        else onOpen();
      }
    };
    window.addEventListener("dspy:open-search", onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("dspy:open-search", onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add("menu-open");
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    let cancelled = false;
    ensureSearchIndex().then(() => {
      if (!cancelled) setReady(true);
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>("button, input, a[href]"),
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
      cancelled = true;
      document.body.classList.remove("menu-open");
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchDocs(query).then((next) => {
        if (cancelled) return;
        setResults(next);
        setActive(0);
      });
    }, 70);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open]);

  const quickLinks = useMemo(
    () =>
      ["overview", "installation", "first-program", "signatures", "gepa", "cheatsheet"]
        .map((slug) => DOCS.find((doc) => doc.slug === slug))
        .filter((doc): doc is (typeof DOCS)[number] => Boolean(doc)),
    [],
  );

  const go = (slug: string) => {
    close();
    navigate(`/docs/${slug}`);
  };

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((value) => Math.min(results.length - 1, value + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((value) => Math.max(0, value - 1));
    } else if (event.key === "Enter") {
      const target = results[active];
      if (target) {
        event.preventDefault();
        go(target.slug);
      }
    }
  };

  if (!open) return null;

  return (
    <div
      className="search-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        className="search-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="搜索手册"
        ref={dialogRef}
      >
        <div className="search-dialog__bar">
          <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="8.6" cy="8.6" r="5.4" stroke="currentColor" strokeWidth="1.6" />
            <path
              d="M12.7 12.7 17 17"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          <input
            ref={inputRef}
            className="search-dialog__input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="搜索：签名、GEPA、ReAct、RLM…"
            aria-label="搜索手册"
            autoComplete="off"
            spellCheck={false}
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="search-results"
          />
          <button type="button" className="search-dialog__esc" onClick={close}>
            ESC
          </button>
        </div>

        <div
          className="search-dialog__body"
          id="search-results"
          role="listbox"
          aria-label="搜索结果"
        >
          {!query.trim() ? (
            <div className="search-home">
              <div className="search-home__group">
                <p className="search-home__label">常读章节</p>
                <div className="search-home__links">
                  {quickLinks.map((doc) => (
                    <button
                      key={doc.slug}
                      type="button"
                      className="search-quick"
                      onClick={() => go(doc.slug)}
                    >
                      <span className="search-quick__num">{docNumber(doc.slug)}</span>
                      <span className="search-quick__title">{doc.nav}</span>
                      <span className="search-quick__desc">{doc.description}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="search-home__suggest">
                <p className="search-home__label">试试搜索</p>
                <div className="search-home__tags">
                  {SEARCH_SUGGESTIONS.map((word) => (
                    <button
                      key={word}
                      type="button"
                      className="search-tag"
                      onClick={() => setQuery(word)}
                    >
                      {word}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : !ready ? (
            <p className="search-empty">正在整理手册索引…</p>
          ) : results.length === 0 ? (
            <div className="search-empty">
              <p>没有找到与“{query}”相符的段落。</p>
              <p className="search-empty__hint">
                可以换一个更短的关键词，例如 “GEPA”“工具”或“指标”。
              </p>
            </div>
          ) : (
            results.map((item, index) => (
              <button
                key={`${item.slug}-${item.heading}-${index}`}
                type="button"
                role="option"
                aria-selected={index === active}
                className={`search-result${index === active ? " is-active" : ""}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => go(item.slug)}
              >
                <span className="search-result__meta">
                  <span>{docNumber(item.slug)}</span>
                  <span>{item.docTitle}</span>
                </span>
                <span className="search-result__title">
                  {item.heading === item.docTitle
                    ? item.docTitle
                    : `${item.docTitle} · ${item.heading}`}
                </span>
                <span className="search-result__excerpt">{item.excerpt}</span>
              </button>
            ))
          )}
        </div>

        <div className="search-dialog__foot">
          <span>方向键 选择</span>
          <span>Enter 打开</span>
          <span>Esc 关闭</span>
          <span className="search-dialog__count">{DOCS.length} 篇手册</span>
        </div>
      </div>
    </div>
  );
}
