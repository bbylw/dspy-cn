export const SITE = {
  name: "DSPy",
  url: "https://dspy.ndjp.net",
  github: "https://github.com/stanfordnlp/dspy",
  repo: "https://github.com/bbylw/dspy-cn",
  pypi: "https://pypi.org/project/dspy/",
  officialDocs: "https://dspy.ai/",
  version: "3.5.1",
  license: "MIT",
  python: "≥ 3.10",
} as const;

export const STATS = [
  { value: "39.8k", label: "GitHub Stars", note: "2026.12" },
  { value: "6.1M", label: "月下载量", note: "PyPI · 2026.12" },
  { value: "400+", label: "Contributors", note: "社区贡献者" },
  { value: "9", label: "Research Papers", note: "DSP 至 GEPA" },
] as const;

export const NAV_LINKS = [
  { href: "/#grammar", label: "语法", index: "01" },
  { href: "/#modules", label: "模块", index: "02" },
  { href: "/#gepa", label: "编译", index: "03" },
  { href: "/#compass", label: "优化器", index: "04" },
  { href: "/#programs", label: "程序", index: "05" },
  { href: "/#field", label: "现场", index: "06" },
] as const;

export const SECTION_RAIL = [
  { id: "top", index: "00", label: "开篇" },
  { id: "grammar", index: "01", label: "语法" },
  { id: "modules", index: "02", label: "模块" },
  { id: "gepa", index: "03", label: "编译" },
  { id: "compass", index: "04", label: "优化器" },
  { id: "programs", index: "05", label: "程序" },
  { id: "field", index: "06", label: "现场" },
] as const;
