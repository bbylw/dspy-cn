export type DocSectionId = "start" | "grammar" | "optimize" | "systems" | "reference";

export type DocSection = {
  id: DocSectionId;
  label: string;
  latin: string;
  note: string;
};

export type DocEntry = {
  slug: string;
  title: string;
  nav: string;
  description: string;
  section: DocSectionId;
  eyebrow: string;
};

export const DOC_SECTIONS: DocSection[] = [
  { id: "start", label: "开始", latin: "Start", note: "理解范式，跑通第一段程序" },
  { id: "grammar", label: "语法", latin: "Grammar", note: "签名、模块、组合与工具" },
  { id: "optimize", label: "编译", latin: "Compile", note: "指标、反思与优化器选择" },
  { id: "systems", label: "进阶", latin: "Systems", note: "长上下文、模块代码与模型接入" },
  { id: "reference", label: "参考", latin: "Reference", note: "速查与许可" },
];

export const DOCS: DocEntry[] = [
  {
    slug: "overview",
    title: "DSPy 概览",
    nav: "概览",
    description:
      "Declarative Self-improving Python：签名、模块与优化器如何把提示词工程变成软件工程。",
    section: "start",
    eyebrow: "01 / Overview",
  },
  {
    slug: "installation",
    title: "安装与模型接入",
    nav: "安装",
    description:
      "安装 DSPy，用 dspy.LM 接入 OpenAI、Anthropic、Gemini、Ollama 与兼容端点，理解 3.5 的原生引擎。",
    section: "start",
    eyebrow: "02 / Installation",
  },
  {
    slug: "first-program",
    title: "第一个 DSPy 程序",
    nav: "第一个程序",
    description:
      "用四行代码写完第一个程序，再逐步拆开看签名、适配器、缓存与 Prediction 的完整执行链。",
    section: "start",
    eyebrow: "03 / First Program",
  },
  {
    slug: "signatures",
    title: "签名 Signatures",
    nav: "签名",
    description: "从字符串签名到类签名字典：字段命名、类型标注、Literal、Pydantic 模式与输出校验。",
    section: "grammar",
    eyebrow: "04 / Signatures",
  },
  {
    slug: "modules",
    title: "模块 Modules",
    nav: "模块",
    description:
      "Predict、ChainOfThought、ReAct、RLM、Flex 等内置策略，以及它们如何共享同一份签名。",
    section: "grammar",
    eyebrow: "05 / Modules",
  },
  {
    slug: "composing",
    title: "组合自己的模块",
    nav: "组合模块",
    description:
      "继承 dspy.Module，用普通 Python 控制流组织子模块、切换模型上下文并对外暴露清晰接口。",
    section: "grammar",
    eyebrow: "06 / Composing",
  },
  {
    slug: "tools-react",
    title: "ReAct 与工具",
    nav: "ReAct 与工具",
    description:
      "把 Python 函数变成工具，理解 3.5 的 dspy.ReAct 结构化 History、submit 工具与 MCP 集成。",
    section: "grammar",
    eyebrow: "07 / ReAct & Tools",
  },
  {
    slug: "metrics",
    title: "指标与评估",
    nav: "指标与评估",
    description:
      "设计可优化的 metric：规则、标注数据、LLM 评审、dspy.Evaluate 与 GEPA 需要的反馈形状。",
    section: "optimize",
    eyebrow: "08 / Metrics",
  },
  {
    slug: "gepa",
    title: "GEPA 优化",
    nav: "GEPA 优化",
    description:
      "用反思式提示词演化改进程序：Prediction(score, feedback)、Pareto 前沿、预算与训练验证集划分。",
    section: "optimize",
    eyebrow: "09 / GEPA",
  },
  {
    slug: "optimizers",
    title: "优化器选择",
    nav: "优化器",
    description:
      "按指令、示例、权重与预算选择 GEPA、MIPROv2、BootstrapFewShot、SIMBA、BootstrapFinetune 等优化器。",
    section: "optimize",
    eyebrow: "10 / Optimizers",
  },
  {
    slug: "rlm",
    title: "RLM：用代码探索长上下文",
    nav: "递归语言模型",
    description:
      "dspy.RLM 把上下文放进 Python REPL，用 llm_query 递归处理超长输入，并以内置沙箱约束执行。",
    section: "systems",
    eyebrow: "11 / RLM",
  },
  {
    slug: "flex",
    title: "Flex：可优化的模块代码",
    nav: "Flex",
    description:
      "dspy.Flex 把模块源码变成搜索参数，让 GEPA 直接重写控制流、预测器数量与 Python 逻辑。",
    section: "systems",
    eyebrow: "12 / Flex",
  },
  {
    slug: "adapters",
    title: "适配器与 LM 引擎",
    nav: "适配器与 LM",
    description:
      "XMLAdapter、JSONAdapter、ChatAdapter 与 3.5 的 lm15 原生引擎、engine 选择及迁移要点。",
    section: "systems",
    eyebrow: "13 / Adapters & LMs",
  },
  {
    slug: "production",
    title: "保存、上下文与生产",
    nav: "保存与生产",
    description:
      "保存优化状态、加载完整程序、使用 dspy.context 与异步接口，并把程序带进可观测的生产环境。",
    section: "systems",
    eyebrow: "14 / Production",
  },
  {
    slug: "cheatsheet",
    title: "DSPy 速查表",
    nav: "速查表",
    description: "按主题快速查阅签名、模块、工具、适配器、评估、优化器与保存加载的关键 API。",
    section: "reference",
    eyebrow: "15 / Cheatsheet",
  },
  {
    slug: "license",
    title: "许可证与致谢",
    nav: "许可证",
    description: "MIT 许可证、论文引用、研究脉络与项目致谢。",
    section: "reference",
    eyebrow: "16 / License",
  },
];

export function getDoc(slug: string) {
  return DOCS.find((doc) => doc.slug === slug);
}

export function getDocNeighbours(slug: string) {
  const index = DOCS.findIndex((doc) => doc.slug === slug);
  if (index < 0) return { prev: undefined, next: undefined };
  return { prev: DOCS[index - 1], next: DOCS[index + 1] };
}

export function docNumber(slug: string) {
  const index = DOCS.findIndex((doc) => doc.slug === slug);
  return index < 0 ? "" : String(index + 1).padStart(2, "0");
}
