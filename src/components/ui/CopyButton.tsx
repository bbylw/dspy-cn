import { useState } from "react";
import { writeClipboard } from "../../lib/clipboard";

export function CopyButton({
  text,
  label = "复制",
  copiedLabel = "已复制",
  className = "copy-btn",
}: {
  text: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");

  const copy = async () => {
    try {
      await writeClipboard(text);
      setState("done");
    } catch {
      setState("failed");
    }
    window.setTimeout(() => setState("idle"), 1700);
  };

  return (
    <button
      type="button"
      className={`${className}${state === "done" ? " is-done" : ""}`}
      onClick={copy}
      aria-live="polite"
    >
      {state === "done" ? copiedLabel : state === "failed" ? "复制失败" : label}
    </button>
  );
}
