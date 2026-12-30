## 把 Python 函数变成工具

工具（tool）让 DSPy 程序调用由语言模型选择的 Python 代码：模型看到工具的名称、描述与参数 schema，再自行选择工具并给出参数；DSPy 执行可调用对象，把结果交回程序。工具是 DSPy 的共享原语，不只服务于 ReAct：`dspy.ReAct` 在结构化 History 代理循环中使用工具，`dspy.RLM` 在解释器内部暴露工具，`dspy.Flex` 可以把工具接入被优化的程序，适配器（adapter）则用同一套工具 schema 对接原生函数调用。

- 工具的两种创建方式：直接把函数传给接受 `tools=` 的模块，或显式包装成 `dspy.Tool`。
- 3.5 的 `dspy.ReAct` 使用结构化 `dspy.History`、类型化的内部 `submit` 工具，以及同步或异步执行。
- 一轮模型请求可以携带多个工具调用，DSPy 在 Python 中按顺序执行它们，并按调用 ID 保留每一对调用与结果。
- MCP 工具通过 `dspy.Tool.from_mcp_tool` 桥接，LangChain 工具通过 `dspy.Tool.from_langchain` 桥接。

### 从带类型标注的函数定义工具

DSPy 工具可以从一个普通的带类型提示 Python 函数开始：函数名、参数名、类型标注与 docstring 一起被用来组装发给模型的指令。

```python
def search(query: str, limit: int = 5) -> list[str]:
    """Search the knowledge base for relevant passages."""
    return index.search(query, limit=limit)
```

接受 `tools=` 的模块会自动把可调用对象转换成 `dspy.Tool`：

```python
agent = dspy.ReAct("question -> answer", tools=[search])
```

工具命名与签名设计和签名（signature）同等重要：`search`、参数名 `query`、清晰的 docstring 都是模型判断是否调用、如何调用的依据。缺少类型标注的参数会退化为 `Any`，建议为每个参数写明类型与用途。

### 用 dspy.Tool 显式包装并覆盖元数据

需要检查或改写元数据时，显式构造 `dspy.Tool`：

```python
search_tool = dspy.Tool(
    search,
    name="search_docs",
    desc="Search the product documentation.",
)
```

构造器签名如下，未显式给出的字段会从函数推断：

| 参数 | 含义 |
| --- | --- |
| `func` | 被包装的可调用对象 |
| `name` | 工具名，默认取函数 `__name__` |
| `desc` | 工具描述，默认取函数 docstring |
| `args` | 参数名到 JSON schema 的字典，默认从类型提示推断 |
| `arg_types` | 参数名到 Python 类型的字典，默认从类型提示推断 |
| `arg_desc` | 参数名到参数描述的字典，可按字段覆盖推断结果 |

`dspy.Tool` 在 `func` 上保存原始可调用对象，并从函数签名、类型提示与 docstring 推断 `name`、`desc`、`args`、`arg_types`、`arg_desc`。Pydantic 注解会被转换成 JSON schema，本地 `$ref` 路径会被解析，使模型拿到完整的参数形状；构造器显式传入的值按字段覆盖推断结果。

### 参数校验与异步工具

`Tool.__call__(**kwargs)` 与 `Tool.acall(**kwargs)` 都会先按 JSON schema 校验参数，再用 Pydantic 强制转换嵌套的注解值。同步路径直接调用函数；异步路径等待协程结果，也接受普通同步函数。

从同步代码调用异步工具默认会抛出错误。只有在运行时允许时才显式开启异步到同步的转换：

```python
async_search_tool = dspy.Tool(async_search)

with dspy.context(allow_tool_async_sync_conversion=True):
    result = async_search_tool(query="DSPy")
```

这一转换是显式开关，因为在已有事件循环中驱动异步工具在某些环境里可能造成死锁。异步工具请优先走 `acall` 入口。

## 结构化工具调用：dspy.ToolCalls 与 ToolCallResults

`dspy.ToolCalls` 以与提供者线上格式无关的方式表示模型请求的调用。每个 `ToolCalls.ToolCall` 携带可选的提供者调用 ID、工具名与参数字典：

```python
calls = dspy.ToolCalls.from_dict_list([
    {"name": "search", "args": {"query": "DSPy tools"}},
])
```

校验器同时接受 DSPy 的 `{name, args}` 形状与常见的提供者函数调用形状；适配器在提供者边界完成格式转换，应用代码可以始终使用 DSPy 表示。

工具结果在 `ToolCallResults` 中按调用 ID、工具名、返回值与错误标志配对。这一配对让适配器可以回放「原生 assistant 工具调用 + 对应的提供者 `tool` 消息」；也让代理把未知工具或执行异常作为结果回报给模型，而不是丢失这一轮。

未知工具名与执行异常都会进入 History 的错误结果，供下一轮模型回应，而不是直接抛出中断整个循环。

## dspy.ReAct：结构化 History 代理循环

ReAct 是 DSPy 的通用工具使用代理循环：语言模型先推理任务，再选择工具、观察结果，重复直到能够产出签名声明的输出。构造器接受任务签名、工具列表与轮次上限：

```python
import dspy

def lookup(query: str) -> str:
    """Look up information relevant to a query."""
    return search_index(query)

agent = dspy.ReAct("question -> answer", tools=[lookup], max_iters=10)
result = agent(question="What is DSPy?")
```

构造器签名：

```python
dspy.ReAct(signature, tools, max_iters=20)
```

- `signature`：定义输入与输出字段的签名，字符串签名或类签名均可。
- `tools`：函数、可调用对象或 `dspy.Tool` 实例的列表。
- `max_iters`：工具调用轮次上限，默认 `20`，计数的是模型轮次而不是工具调用次数。

### 循环行为与 submit 工具

ReAct 保留一个内部 `submit` 工具，其参数 schema 由原签名的输出字段生成。模型在准备好最终结果时调用 `submit`，最终值与其他动作走同一条结构化调用路径，不再经过单独的抽取模块。

一轮模型请求可以携带多个工具调用，ReAct 按顺序执行返回的调用，并用 ID 保留每一对调用与结果。`parallel_tool_calls` 适配器选项只是请求有能力的提供者在同一轮生成多个独立调用；ReAct 在 Python 中仍然逐个执行，并不并发。

每轮执行完调用后，结果附着到 `ToolCalls`，事件追加进 History。调用 `submit` 成功时，ReAct 返回类型化字段，`termination_reason` 为 `"submit"`；否则再次调用模型，且不重复携带原始输入的副本。如果同一轮中另有工具调用失败，ReAct 会拒绝本次提交，把原因记为 `submit` 结果，再给模型新一轮机会。

### 轮次预算与强制提交

ReAct 每轮都会告诉模型剩余预算。每次 LM 调用都包含一个 `turn_budget` 输入，例如 `Turn 3 of 10 (7 more after this one).`；计数跟随有效的 `max_iters`，包括单次调用时的覆盖值。

当循环到达 `max_iters`、模型不再返回调用、解析失败或超出上下文窗口时，ReAct 会发起最后一次 LM 调用请求 `submit`：开启原生函数调用时把 `tool_choice` 设为 `submit`，由提供者强制该选择；非原生模式下适配器移除 `tool_choice`，改用格式化提示请求提交。强制提交成功时 `termination_reason` 为 `"forced_submit"`；强制提交失败则抛出异常，而不是返回缺少声明输出字段的不完整预测。ReAct 不会在上下文溢出时自动截断旧历史事件。

### 异步执行

异步执行使用 `await agent.acall(...)`。异步循环顺序等待工具调用，支持包括 MCP 工具在内的异步工具；一轮内多个调用不代表并发执行。

### 续跑：把 History 传回去

返回的 Prediction 携带 `history` 字段，即一个 `dspy.History`，其 `messages` 列表每个循环轮次是一个结构化事件。事件可以包含：仅在首个新轮次出现的原始签名输入、模型返回的 `next_thought`、含全部请求调用与调用 ID 的 `dspy.ToolCalls`、配对每个 ID 的 `ToolCallResults`，以及成功调用 `submit` 时的最终输出字段。

```python
for event in result.history.messages:
    print(event)
```

把该 `dspy.History`（或其序列化表示）作为 `history=` 传回下一次调用，即可从先前运行处继续：

```python
saved = result.history.model_dump_json()
history = dspy.History.model_validate_json(saved)
result2 = agent(question="What changed next?", history=history)
```

适配器把每个历史事件展开成多条模型消息，而不是把全部过往活动压成一个 trajectory 字段。开启原生函数调用时，已完成的一轮回放为：`user` 原始输入字段、`assistant` `next_thought` 加原生 `tool_calls`、按 `tool_call_id` 配对的逐条 `tool` 结果消息。调用 ID 从提供者保留；非原生模型输出不提供 ID 时，ReAct 生成确定性 ID。未开启原生调用时，History 内部仍保持结构化，适配器按自身文本 / JSON / XML 格式渲染 assistant 字段，工具结果作为后续 user 消息呈现。

原生调用是适配器设置：

```python
adapter = dspy.ChatAdapter(
    use_native_function_calling=True,
    parallel_tool_calls=True,
)

with dspy.context(adapter=adapter):
    result = agent(question="Compare two releases.")
```

提供者支持情况各不相同：`JSONAdapter` 默认开启原生函数调用，`ChatAdapter` 需要显式设置。结构化历史让每一轮成为只追加的消息组，下一次请求时系统指令与此前的 user/assistant/tool 消息保持稳定前缀，只有最新结果与请求被追加，便于提供者复用缓存前缀。

## MCP 与 LangChain 工具接入

MCP 服务器发布带 JSON schema 的工具。`dspy.Tool.from_mcp_tool(session, tool)` 是从活动的 `mcp.ClientSession` 与 MCP 工具定义到 DSPy 工具的标准桥接：

```python
dspy_tool = dspy.Tool.from_mcp_tool(session, mcp_tool)
```

桥接行为：

1. 把 MCP 输入 schema 转换成 DSPy 的 `args`、`arg_types`、`arg_desc`。
2. 创建一个异步可调用对象，内部调用 `session.call_tool(...)`。
3. 把 MCP 文本内容解包为字符串或列表，保留非文本内容。
4. MCP 响应 `isError=True` 时抛出执行错误。

桥接同时兼容 MCP SDK v1 的 camelCase 结果字段与 v2 的 snake_case 替代字段，文本与非文本结果行为不变。传入 `result_mode="structured"` 时，在 `structuredContent` 可用处直接返回结构化内容，缺失时回退到默认转换。

MCP 工具是异步的，因为 `mcp.ClientSession` 本身是异步的：使用模块的异步入口（如 `acall`），或在合适的场景下显式开启异步到同步转换。

LangChain `BaseTool` 对象走等价桥接：`dspy.Tool.from_langchain(tool)`。

## 从 3.4 及更早版本迁移

结构化 History 实现此前名为 `ReActV2`，在 3.5 中已成为标准的 `dspy.ReAct`。构造器保持 `dspy.ReAct(signature, tools, max_iters=20)`。

| 旧行为 | 3.5 迁移方式 |
| --- | --- |
| `prediction.trajectory` 字典 | 查看 `prediction.history.messages`；续跑时传 `history=` |
| 每轮一个 `next_tool_name` 与 `next_tool_args` | 结构化 `dspy.ToolCalls`，每轮可含多个顺序调用；`max_iters` 是轮次预算 |
| `finish` 之后接 `extract` 预测器 | 内部类型化 `submit` 工具，不再有单独抽取器或自动生成的 `reasoning` 字段 |
| `truncate_trajectory` 覆盖 | 已移除；上下文溢出时不自动截断历史，需在应用层做上下文管理 |
| 尽力完成循环 | 需要时发起最后一次强制 `submit`；失败则抛出，不返回不完整输出 |

输入名 `history`、`tools`、`turn_budget`，输出名 `history`、`termination_reason`，以及工具名 `submit` 均为保留名；升级前先重命名冲突的字段或工具。旧的优化状态必须重新编译到新的预测器 schema，不要把旧 trajectory / 抽取器预测器状态载入新 ReAct 后假定其兼容。

`dspy.ReActV2` 在 3.5 中是行为相同的弃用兼容子类，构造时给出警告，将在 3.6 移除；新代码直接使用 `dspy.ReAct`。

## 何时用 ReAct，何时改用 RLM

ReAct 适合工具边界清晰、任务以「检索工具、观察、再综合」为主的代理场景：工具是确定性 Python 函数或 MCP 服务，模型按轮次选择调用。如果任务需要在长上下文中执行多步代码探索、跨步骤操作变量、在沙箱 REPL 里迭代运行代码，应改用 `dspy.RLM`，其用法见 [RLM：用代码探索长上下文](rlm.md)。适配器如何把 History、`ToolCalls` 与原生函数调用渲染成提供者请求，见 [适配器与 LM 引擎](adapters.md)；模块的追踪、状态与组合方式见 [组合自己的模块](modules.md)。
