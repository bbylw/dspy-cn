import { marked } from "marked";
import { highlightCode } from "../lib/highlight";
import { withBase } from "../lib/router";
import { DOCS } from "./docs";

const loaders = import.meta.glob("../content/docs/*.md", {
  query: "?raw",
  import: "default",
}) as Record<string, () => Promise<string>>;

export async function loadMarkdown(slug: string) {
  const loader = loaders[`../content/docs/${slug}.md`];
  if (!loader) return undefined;
  return loader();
}

export type TocItem = { id: string; text: string; level: 2 | 3 };

const LANG_LABELS: Record<string, string> = {
  python: "PYTHON",
  py: "PYTHON",
  bash: "SHELL",
  sh: "SHELL",
  shell: "SHELL",
  json: "JSON",
  text: "TEXT",
  txt: "TEXT",
};

const ADMONITION_LABELS: Record<string, string> = {
  note: "注",
  info: "说明",
  tip: "提示",
  warning: "注意",
  caution: "注意",
  danger: "警告",
  important: "重要",
  example: "示例",
};

/** Convert MkDocs-style admonitions into blockquotes before parsing. */
function convertAdmonitions(markdown: string) {
  if (!markdown.includes("!!!")) return markdown;
  const lines = markdown.split(/\r?\n/);
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const match = /^!!!\s+([a-zA-Z-]+)(?:\s+"([^"]*)")?\s*$/.exec(line.trim());
    if (!match) {
      out.push(line);
      i += 1;
      continue;
    }
    const kind = match[1]?.toLowerCase() ?? "note";
    const title = match[2] || ADMONITION_LABELS[kind] || "说明";
    const body: string[] = [];
    i += 1;
    while (i < lines.length) {
      const next = lines[i] ?? "";
      if (/^(?: {4}|\t)/.test(next)) {
        body.push(next.replace(/^(?: {4}|\t)/, ""));
        i += 1;
      } else if (next.trim() === "") {
        let j = i + 1;
        while (j < lines.length && (lines[j] ?? "").trim() === "") j += 1;
        if (j < lines.length && /^(?: {4}|\t)/.test(lines[j] ?? "")) {
          body.push("");
          i += 1;
        } else {
          break;
        }
      } else {
        break;
      }
    }
    out.push(`> **${title}**`);
    out.push(">");
    for (const bodyLine of body) {
      out.push(bodyLine.trim() === "" ? ">" : `> ${bodyLine}`);
    }
  }
  return out.join("\n");
}

/**
 * CommonMark refuses to close **strong** when the closing delimiter is preceded by
 * punctuation (e.g. a full-width parenthesis) and followed by a CJK character.
 * Chinese technical prose hits this constantly, so convert bold spans to inline HTML
 * outside fenced blocks and inline code before handing the text to marked.
 */
function normalizeEmphasis(markdown: string) {
  let inFence = false;
  const lines = markdown.split(/\r?\n/);
  const fixed = lines.map((line) => {
    if (/^\s*(?:```|~~~)/.test(line)) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;
    return line
      .split(/(`+[^`]*`+)/g)
      .map((part, index) =>
        index % 2 === 1 ? part : part.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, "<strong>$1</strong>"),
      )
      .join("");
  });
  return fixed.join("\n");
}

export function renderMarkdown(markdown: string): { html: string; toc: TocItem[] } {
  const prepared = normalizeEmphasis(convertAdmonitions(markdown));
  const rawHtml = marked.parse(prepared, { async: false, gfm: true }) as string;
  const doc = new DOMParser().parseFromString(rawHtml, "text/html");
  const toc: TocItem[] = [];

  doc.querySelectorAll("h2, h3").forEach((heading, index) => {
    const id = `section-${index + 1}`;
    const text = heading.textContent?.trim() ?? "";
    heading.id = id;
    const anchor = doc.createElement("a");
    anchor.className = "doc-anchor";
    anchor.href = `#${id}`;
    anchor.setAttribute("aria-label", `链接到 ${text}`);
    anchor.textContent = "#";
    heading.appendChild(anchor);
    toc.push({ id, text, level: heading.tagName === "H2" ? 2 : 3 });
  });

  doc.querySelectorAll("pre").forEach((pre) => {
    const codeEl = pre.querySelector("code");
    const rawCode = (codeEl?.textContent ?? pre.textContent ?? "").replace(/\n$/, "");
    const langClass = codeEl?.className.match(/language-([\w+-]+)/)?.[1] ?? "text";
    const lower = langClass.toLowerCase();
    const label = LANG_LABELS[lower] ?? lower.toUpperCase();
    const wrapper = doc.createElement("div");
    wrapper.className = "doc-code ink-code";
    const bar = doc.createElement("div");
    bar.className = "doc-code__bar";
    const lang = doc.createElement("span");
    lang.className = "doc-code__lang";
    lang.textContent = label;
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "doc-code__copy";
    button.textContent = "复制";
    button.dataset.code = rawCode;
    bar.append(lang, button);
    const newPre = doc.createElement("pre");
    newPre.tabIndex = 0;
    newPre.setAttribute("aria-label", `${label} 代码`);
    const newCode = doc.createElement("code");
    newCode.innerHTML = highlightCode(rawCode, lower);
    newPre.appendChild(newCode);
    wrapper.append(bar, newPre);
    pre.replaceWith(wrapper);
  });

  doc.querySelectorAll("a").forEach((anchor) => {
    const href = anchor.getAttribute("href") ?? "";
    if (!href) return;
    if (/^(https?:|mailto:)/i.test(href)) {
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noreferrer");
      return;
    }
    if (href.startsWith("#")) return;
    let target = href;
    const docMatch = /(?:^|\/)([a-z0-9-]+)\.md(?:#.*)?$/i.exec(href);
    if (docMatch?.[1] && DOCS.some((item) => item.slug === docMatch[1])) {
      target = `/docs/${docMatch[1]}`;
    } else if (/^https?:/i.test(target)) {
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noreferrer");
      return;
    }
    if (target.startsWith("/")) {
      anchor.dataset.internal = "true";
      anchor.dataset.to = target;
      anchor.setAttribute("href", withBase(target));
      if (target === "/" || target.startsWith("/docs")) {
        anchor.dataset.internal = "true";
      } else {
        delete anchor.dataset.internal;
        delete anchor.dataset.to;
        anchor.setAttribute("target", "_blank");
        anchor.setAttribute("rel", "noreferrer");
      }
    }
  });

  doc.querySelectorAll("table").forEach((table) => {
    if (table.parentElement?.classList.contains("doc-table-wrap")) return;
    const wrap = doc.createElement("div");
    wrap.className = "doc-table-wrap";
    table.replaceWith(wrap);
    wrap.appendChild(table);
  });

  doc.querySelectorAll("img").forEach((img) => {
    img.setAttribute("loading", "lazy");
    img.setAttribute("decoding", "async");
  });

  return { html: doc.body.innerHTML, toc };
}
