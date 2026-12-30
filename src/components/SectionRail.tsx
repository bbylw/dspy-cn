import { useEffect, useState } from "react";
import { SECTION_RAIL } from "../data/site";
import { usePrefersReducedMotion } from "../lib/hooks";

export function SectionRail() {
  const [active, setActive] = useState("top");
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: "-42% 0px -54% 0px", threshold: 0 },
    );
    SECTION_RAIL.forEach((section) => {
      const node = document.getElementById(section.id);
      if (node) observer.observe(node);
    });
    return () => observer.disconnect();
  }, []);

  const go = (id: string) => {
    const node = document.getElementById(id);
    if (!node) return;
    node.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    window.history.replaceState(null, "", id === "top" ? window.location.pathname : `#${id}`);
    setActive(id);
  };

  return (
    <nav className="section-rail" aria-label="章节索引">
      <ol>
        {SECTION_RAIL.map((section) => {
          const isActive = section.id === active;
          return (
            <li key={section.id}>
              <a
                href={section.id === "top" ? "#top" : `#${section.id}`}
                className={`section-rail__link${isActive ? " is-active" : ""}`}
                aria-label={`${section.index} ${section.label}`}
                aria-current={isActive ? "true" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  go(section.id);
                }}
              >
                <span className="section-rail__num">{section.index}</span>
                <span className="section-rail__tick" aria-hidden="true" />
                <span className="section-rail__label">{section.label}</span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
