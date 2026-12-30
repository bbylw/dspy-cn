## 什么是 DSPy

DSPy 是一个用于**编程——而非提示——语言模型**的框架，全称 Declarative Self-improving Python（声明式自我改进的 Python）。它源自斯坦福 NLP 的 Demonstrate–Search–Predict（DSP）研究（2022 年 2 月起步），当前版本为 3.5.1，以 MIT 许可发布。

用 DSPy 的方式描述任务，不再是写一段提示词字符串，而是：

- 用**签名（Signature）**声明输入与输出；
- 用**模块（Module）**实现"怎么做"——直接调用、思维链、工具调用、递归探索；
- 用**优化器（Optimizer）**在数据与指标上把提示词（乃至代码、权重）调到更好。

提示词构建、上下文管理、响应解析与优化搜索由框架负责；你负责用普通 Python 把任务拆成可检查、可替换、可单独调优的步骤。

## 提示词工程的问题，DSPy 的取舍

| 维度 | 手写提示词 | DSPy 程序 |
|---|---|---|
| 任务单元 | 一段提示词字符串 | 带类型标注的签名与模块 |
| 换模型 | 重新试词、重新调格式 | 优化器针对新模型重新编译 |
| 多步流程 | 字符串拼接与手工编排 | 普通 Python 控制流与子模块 |
| 如何改进 | 凭直觉改措辞 | 写指标，在数据上做搜索 |
| 结果保存 | 复制粘贴提示词文本 | 保存程序状态，加载后直接调用 |

这套取舍并不等于"自动写提示词"。签名里的字段名与描述、度量好坏的指标仍然由你决定，优化器只会朝着指标指引的方向改进；程序结构不合理、指标不可靠时，先修程序和指标，再谈优化。

## 三个核心抽象

| 抽象 | 回答的问题 | 入口 | 展开阅读 |
|---|---|---|---|
| 签名 Signature | 输入输出是什么 | `dspy.Signature`、`"question -> answer"` | [签名 Signatures](signatures.md) |
| 模块 Module | 怎么做（策略与控制流） | `dspy.Predict`、`dspy.ChainOfThought`、`dspy.ReAct`、`dspy.RLM`、`dspy.Flex` | [模块](modules.md)、[组合自己的模块](composing.md) |
| 优化器 Optimizer | 怎么变得更好 | `dspy.GEPA`、`dspy.MIPROv2`、`dspy.BootstrapFewShot`、`dspy.BootstrapFinetune` | [优化器选择](optimizers.md)、[GEPA](gepa.md) |

两个支撑件把上述抽象接到真实模型上：

- **适配器（Adapter）**：把签名、指令、示例与输入渲染成模型消息，再把模型回复解析回签名字段。3.5 的默认是 `XMLAdapter(use_native_function_calling=True)`。
- **LM 引擎**：`dspy.LM("provider/model")` 统一接入各家模型，默认走内置的原生 lm15 引擎，LiteLLM 变成可选的兼容路径。

## 一个程序的最小闭环

```python
import dspy

lm = dspy.LM("openai/gpt-5-nano", api_key="YOUR_OPENAI_API_KEY")
dspy.configure(lm=lm)

qa = dspy.Predict("question -> answer")
print(qa(question="Where did the Apollo 11 land?").answer)
```

这四行已经是一个完整的 DSPy 程序：签名声明了 `question` 与 `answer`，`Predict` 负责把它变成一次模型调用，返回值是可以按字段访问的 `Prediction`。接下来可以：

- 把 `dspy.Predict` 换成 `dspy.ChainOfThought`，同一个签名就多出推理过程；
- 把 `dspy.Predict` 换成 `dspy.ReAct(签名, tools=[...])`，让模型在循环中调用 Python 函数；
- 继承 `dspy.Module`，把多个子模块按普通 Python 控制流串起来；
- 写一个 metric，再用优化器在训练集上编译出更好的版本（以 GEPA 为例，它需要一个反思 LM，指标返回 `dspy.Prediction(score, feedback)`）：

```python
def metric(example, pred, trace=None, pred_name=None, pred_trace=None):
    return dspy.Prediction(score=float(example.answer.lower() in pred.answer.lower()),
                           feedback="答案应包含参考答案中的关键实体。")

optimizer = dspy.GEPA(metric=metric, reflection_lm=dspy.LM("openai/gpt-5.4"), auto="light")
optimized = optimizer.compile(qa, trainset=trainset)
```

更完整的逐行拆解见[第一个 DSPy 程序](first-program.md)。

## DSPy 3.5 的关键变化

3.5 改变了默认提示格式、推理字段与集成接口，即使签名一字未改，已有优化过的程序也应重新评估。最值得先知道的几点：

- **XML 成为默认输出格式**：默认适配器是 `XMLAdapter(use_native_function_calling=True)`，显式写 `dspy.XMLAdapter()` 时原生函数调用默认关闭；想保留旧分隔符可显式使用 `dspy.ChatAdapter()`。详见[适配器与 LM 引擎](adapters.md)。
- **原生 lm15 引擎**：`engine="auto"` 默认优先原生引擎，仅在发起模型 I/O 前对不支持的组合选择可选的 LiteLLM 兼容路径；`engine="litellm"` 显式走兼容路径。详见[安装与模型接入](installation.md)。
- **推理字段变为结构化对象**：`ChainOfThought` 的 `reasoning` 现在是 `dspy.Reasoning` 或 `None`，需要纯文本推理时用 `rationale_field_type=str`。详见[模块](modules.md)。
- **`dspy.ReAct` 重做**：返回结构化 `history` 与 `termination_reason`，通过带类型的 `submit` 工具提交答案，旧的 `trajectory` 字典不再可用。详见[ReAct 与工具](tools-react.md)。
- **`dspy.RLM`**：把上下文放进 Python REPL，让模型写代码切片、检索并递归调用子 LM，用于超长输入。详见 [RLM](rlm.md)。
- **`dspy.Flex`**：把模块源码本身变成搜索参数，让 GEPA 直接改写控制流与预测器数量。详见 [Flex](flex.md)。

完整迁移清单（移除的 API、缓存、候选与用量统计等）可对照[官方升级指南](https://dspy.ai/current/community/upgrading-to-3-5/)。

## 按什么顺序学与用

官方把构建 DSPy 系统分成三个阶段，建议按顺序推进：

1. **编程**：定义任务、约束，看一些样例，定下最初的流水线结构。
2. **评估**：程序能跑之后，收集开发集、写好 metric，用它们系统性地迭代。
3. **优化**：有了可靠的评估方式，再用优化器调提示词或权重。

顺序反了通常白费功夫：拿设计糟糕的程序或糟糕的指标去跑优化，只会更快地朝着错误方向前进。

## 适合与不适合的情形

适合：

- 任务有相对明确的输入输出，且能用代码或少量标注数据判断好坏（分类、抽取、改写、排序、RAG、Agent 流程）。
- 需要换模型、降成本：把大模型上的行为迁移到更小更便宜的模型。
- 多步骤流程需要分阶段检查、替换与独立调优。

不太适合：

- 只有一两次调用、且没有评估数据的一次性脚本——直接写提示词更快。
- 需求本身还没想清楚：DSPy 让"改程序"变便宜，但不会替你定义正确的任务。

## 文档地图

| 分区 | 篇目 | 解决什么问题 |
|---|---|---|
| 开始 | [DSPy 概览](overview.md)、[安装与模型接入](installation.md)、[第一个 DSPy 程序](first-program.md) | 理解范式、装好并接入模型、跑通第一段程序 |
| 语法 | [签名](signatures.md)、[模块](modules.md)、[组合自己的模块](composing.md)、[ReAct 与工具](tools-react.md) | 签名、内置策略、自定义模块与工具调用 |
| 编译 | [指标与评估](metrics.md)、[GEPA 优化](gepa.md)、[优化器选择](optimizers.md) | 写可优化的指标，选对优化器 |
| 进阶 | [RLM](rlm.md)、[Flex](flex.md)、[适配器与 LM 引擎](adapters.md)、[保存、上下文与生产](production.md) | 长上下文、可改写的模块代码、引擎与上线 |
| 参考 | [DSPy 速查表](cheatsheet.md)、[许可证与致谢](license.md) | 速查 API、许可与引用 |

## 生态与研究

DSPy 已用于 Shopify、Databricks、Dropbox、Microsoft AI、Moody's、AWS、Sephora、VMware、Nubank 等公司的生产系统；官方收录的案例包括 Shopify 用 DSPy + GEPA 做店铺结构化元数据抽取、把年度成本降低约 550 倍，以及 Dropbox 用 DSPy 优化检索相关性评判模型。案例列表见[用例页面](https://dspy.ai/community/use-cases/)。

支撑这个框架的论文从 2022 年的 DSP 一直到 2025 年的 GEPA，完整列表与 BibTeX 引用见[许可证与致谢](license.md)。
