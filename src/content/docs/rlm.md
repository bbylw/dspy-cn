## RLM 解决什么问题

RLM（Recursive Language Model，递归语言模型）面向上下文过长、过杂或相关性分布不均、无法整体塞进模型的任务。`dspy.RLM` 不把全部上下文放进提示词，而是把上下文作为变量交给一个 Python REPL，由模型自己写代码切片、检索、正则过滤，并在代码里递归调用子 LM 处理片段。当程序出现上下文退化，或你希望由模型决定如何拆解问题时，用 RLM。

核心要点：

- 上下文以 REPL 变量形式存在，模型只看到每个变量的名称、类型、长度和简短预览。
- 整个调用共享一个解释器会话，状态在各轮之间保留。
- 沙箱内内置 `llm_query`、`llm_query_batched` 两个递归调用入口，外加 `SUBMIT` 与 `print`。
- 子 LM 调用次数与 REPL 轮数都有独立预算上限。

## 与 ChainOfThought、ReAct 的定位差异

| 模块 | 执行形态 | 上下文处理 | 循环结构 |
|---|---|---|---|
| `dspy.ChainOfThought` | 单次 LM 调用，附带推理 | 全部输入进入提示词 | 无循环 |
| `dspy.ReAct` | 围绕一组工具的调用循环 | 输入与工具结果进入消息历史 | 模型决定下一步调哪个工具 |
| `dspy.RLM` | 代码驱动的 REPL 循环 | 上下文留在变量里，按需用代码取出 | 模型写 Python 代码，在共享会话里迭代，可递归拉起子代理 |

RLM 与它们共用同一套签名：输入字段成为 REPL 变量，输出字段定义最终提交值与类型。替换模块不改任务定义，可以在现有程序上改一行试用，也可以一行退回。

## 构造参数与调用方式

```python
dspy.RLM(
    signature,
    max_iters=20,
    max_llm_calls=50,
    max_output_chars=10_000,
    verbose=False,
    tools=None,
    sub_lm=None,
    interpreter_factory=PythonInterpreter,
    *,
    history_processor=None,
)
```

| 参数 | 默认值 | 含义 |
|---|---|---|
| `signature` | 无 | 字符串签名或 `dspy.Signature`，定义输入与输出 |
| `max_iters` | `20` | REPL 最大轮数；耗尽后走 extract 兜底 |
| `max_llm_calls` | `50` | 整次运行内递归子 LM 调用的上限，含子代理的 LM 调用 |
| `max_output_chars` | `10_000` | 每条 REPL 输出进入下一轮历史的字符上限 |
| `verbose` | `False` | 是否输出详细执行日志 |
| `tools` | `None` | 普通函数或 `dspy.Tool` 对象列表，按名称在沙箱内可用 |
| `sub_lm` | `None` | `llm_query`、`llm_query_batched` 与子代理使用的 LM；未设则回退 `dspy.settings.lm` |
| `interpreter_factory` | `PythonInterpreter` | 返回全新解释器的零参工厂；`dspy.configure(interpreter_factory=...)` 可改全局默认 |
| `history_processor` | `None` | 每轮历史处理函数，见下文 |

调用方式：`rlm(**inputs)` 或异步版本 `rlm.acall(**inputs)`；二者都可以在关键字参数里再传 `interpreter_factory=` 做单次调用覆盖。调用时接受签名声明的输入字段，另可传入只读的 `history`（`dspy.History`）。

## 最小示例

把超长文档作为 `context` 传入，模型在 REPL 里先查看结构，再用代码定位相关片段，必要时交给子 LM 做语义判断：

```python
import dspy

dspy.configure(lm=dspy.LM("openai/gpt-5-nano"))

class ExtractAnswer(dspy.Signature):
    context: str = dspy.InputField(desc="超长文档全文")
    query: str = dspy.InputField()
    answer: str = dspy.OutputField()

rlm = dspy.RLM(ExtractAnswer, max_iters=10, max_llm_calls=20)

long_document = open("large_document.txt").read()
result = rlm(context=long_document, query="找出文档中提到的编号并说明出处")
print(result.answer)
```

模型在 REPL 内可能写出的代码形态：

```python
# 查看变量结构
print(len(context), type(context))

# 代码切片与正则定位
lines = [line for line in context.splitlines() if "编号" in line]
print(lines[:5])

# 把聚焦后的片段交给子 LM 做语义判断
snippet = "\n".join(lines[:20])
verdict = llm_query(f"根据以下片段回答：{query}\n\n{snippet}")
print(verdict)

# 校验后提交
SUBMIT(answer=verdict)
```

## REPL 内可用的内置入口

模型写进代码块的是以下函数；你不需要直接调用，但需要知道模型能做什么。

- **`llm_query(prompt)`**：单次子 LM 调用。`prompt` 为字符串，或字符串与 DSPy 值（如 `dspy.Image(pil_image)`）组成的列表，作为一条多模态消息发送。返回响应文本；空提示、预算耗尽或值无可读内容时抛错。
- **`llm_query_batched(prompts)`**：并发子 LM 调用，运行在八线程池上，按输入顺序返回列表；单个调用失败时对应槽位返回 `[ERROR] ...` 字符串，不会中断整批。多个独立片段要读时，优于写 Python 循环逐个 `llm_query`。列表里每个提示分别计数，三条提示占三档预算。
- **`SUBMIT(...)`**：结束运行并提交最终输出。提交字典会按签名输出字段校验并解析到声明类型；字段缺失或类型错误时，错误信息回传给模型再试，而不是直接失败。
- **`print(...)`**：模型看到结果的唯一途径。REPL 标准输出被捕获并截断到 `max_output_chars`，进入下一轮历史；只计算不打印的代码块返回 `(no output - did you forget to print?)`。

`tools` 列表会被规范化为 `dspy.Tool`；工具名必须是合法标识符、不能是关键字，也不能与内置入口或保留名冲突。工具在代码里按普通 Python 函数调用。

## 返回字段与轨迹

`forward()` 返回一个 `Prediction`，携带签名输出字段，外加三个调试字段：

- `history`：累积的 `dspy.History`，包含输入历史与每轮 REPL 事件；可作为下一次调用的 `history=` 回传。
- `final_reasoning`：最后一轮的推理摘要字符串；无摘要时为空字符串。
- `trajectory`：每轮一个字典的列表，字典含 `reasoning`、`code`、`output`，可据此查看跑过什么代码、得到什么结果。

若模型耗尽 `max_iters` 仍未 `SUBMIT`，RLM 会走第二个预测器 `extract` 兜底：读取变量元数据与完整 REPL 历史，直接产出输出字段。即使模型从未声明完成，也能返回轨迹所能支撑的最佳答案。

## History 序列化与重放

History 是 pydantic 模型，可转 JSON 保存，下次调用时还原：

```python
saved = result.history.model_dump_json()
history = dspy.History.model_validate_json(saved)

result2 = rlm(query="接下来还有哪些变更？", history=history)
```

需要注意：

- History 重放的是对话证据（文本、代码、执行结果），**不恢复 REPL 内的 Python 变量**；每次调用都使用全新解释器，之前会话里的局部变量、临时对象不会回来。
- 传入的 `history` 是只读输入，不会被修改；RLM 追加事件到私有拷贝后作为 `result.history` 返回。
- 启动快照是预构建环境，不是保存下来的用户会话。

### 保留字段名

RLM 占用以下输入输出名，签名字段不能与之冲突：`history`、`repl_entry`、`variables_info`、`iteration`；输入侧还保留 `history_processor`。运行时选项 `interpreter_factory`、`history_processor` 也不能作为签名输入字段名。

### history_processor

`history_processor` 在每轮之前对历史的深拷贝调用：返回新的 History，或原地修改拷贝后返回 `None`；抛错时记录日志并继续使用未处理的历史。适合按轮次截断或摘要历史。

## 预算与子模型

- `max_iters`、`max_llm_calls`、`max_output_chars` 是三个独立上限，分别约束轮数、递归调用次数和单条输出长度。
- `max_llm_calls` 在每次 `forward()` 重新计数；超出上限会抛出错误并回传给模型，提示它改用普通 Python 聚合，而不是继续花钱调用。失控循环无法静默扩散成上百次付费调用。
- `sub_lm` 未设置时与主循环共用 `dspy.settings.lm`。常见拆分是强模型负责规划编排、便宜模型负责读片段：判断性调用才付强模型的成本。
- 沙箱内通过 `import dspy` 可以拉起子代理：`dspy.Predict`、`dspy.ChainOfThought` 单步调用，`dspy.ReAct` 工具代理，或 `dspy.RLM` 递归代理；递归 RLM 共享同一解释器后端，不能再传 `interpreter_factory`。简单一次性提示优先用 `llm_query`。

## 自定义输入：SandboxSerializable

DataFrame、解析后的语料、二进制块这类非纯字符串输入，逐轮重新编组既浪费又有损。`dspy.SandboxSerializable` 让输入通过四个钩子跨越边界：

- `sandbox_setup()`：所需导入；
- `to_sandbox()`：载荷；
- `sandbox_assignment(var_name, data_expr)`：在沙箱内重建变量；
- `rlm_preview(max_chars=500)`：模型看到的元数据预览。

这些钩子在 `forward()` 开始时执行一次，值以原变量名重建并在各轮保持存活。该类型同时可作为签名里的类型化字段。

## 解释器、沙箱与安全边界

默认解释器是 `dspy.PythonInterpreter`：运行在 Deno 与 Pyodide WASM 沙箱内，没有文件系统与网络访问；每次调用创建一个解释器，整段 REPL 循环使用，结束后关闭。

- **工厂约束**：`interpreter_factory` 必须是返回全新 `CodeInterpreter` 的零参可调用对象；裸解释器实例或 `None` 不被接受。工厂可能被并发调用，返回的解释器一律由 RLM 关闭。
- **其他解释器**：`dspy.LocalInterpreter` 在独立本地子进程里跑普通 CPython，隔离了内存、标准输出与生命周期，但不是安全沙箱——工作进程仍保留宿主用户的文件、环境、凭据、子进程与网络权限，只用于可信代码。
- **可用包与隔离**： guest 侧包与宿主侧包相互独立；`PythonInterpreter` 的 `sandbox_packages` 默认包含 `("pillow",)`（`dspy.Image.to_pil()` 需要），传空元组可去掉以缩小包体、加快启动；签名里自己的类型仍留在宿主，沙箱内对应值只是往返用的普通数据。
- **超时**：`execution_timeout` 限制单段执行（含宿主工具调用）的秒数；超时会终止沙箱并丢失状态，正在运行的宿主调用无法被 Python 强行停止。
- **远程沙箱**：需要实现支持可变 `tools` 字典协议的 `CodeInterpreter` 适配器；工厂若暴露 `execution_instructions` 字符串，RLM 会在每次动作调用时刷新提示里的运行时指引。

## 指标、优化与子模块

动作预测器与 extract 预测器都是普通 `dspy.Predict` 实例，通过 `named_predictors` 暴露，RLM 可以像其他模块一样被编译优化。任务指令、输出字段描述、工具文档在构造时编排进动作提示，这就是优化器调整的表面；用 GEPA 或 MIPROv2 配合指标编译，改善的是循环行为，而不只是任务指令。指标写法见 [metrics.md](metrics.md)，优化器选择见 [optimizers.md](optimizers.md)。

## 3.5 迁移要点

- 有序 History 取代了扁平的 action context；保存的内部预测器与提示词样例需要重新评估。
- `CodeAct`、`ProgramOfThought` 已移除，没有兼容别名，需要用 RLM 重建并重新优化。
- 自定义解释器与 Flex 场景下，guest 必须导入真实 DSPy，替换旧的宿主预测器垫片。
- RLM 与 ReAct 不是即插即用的替代关系：迁移时逐项核对工具、输出、模态与运行时要求。
- 图像输入与文本/图像混合子查询已支持；任意用户类、方法与嵌套图像 JSON 不会在 guest 侧自动重建。

## 适合与不适用

适合：长文档、大量日志、多份语料需要切片检索后再做语义判断；模型自己决定探索路径；需要把一个长上下文问题拆成多个短上下文子问题。

不适用：输入本身不大、单轮调用即可完成；任务需要沙箱外的宿主文件、凭据或网络权限且无法提供可信解释器；预算不足以承担递归调用与多轮 REPL。
