## 适配器与 LM 引擎

适配器（adapter）位于签名（Signature）与语言模型之间：它把指令、字段定义、示例与当前输入渲染成模型消息，发起调用，再把模型回复解析回带类型的 Python 值。同一份签名可以换用不同提示格式而无需改动；3.5 的 LM 层则改为直连内置的 lm15 请求与响应对象，引擎（engine）负责把这些对象翻译成各家 provider 的线路格式。

本篇覆盖三种内置适配器的取舍、3.5 默认行为、`dspy.LM` 的引擎与模型族选择、已移除的旧接口，以及自定义适配器与引擎需要实现的契约。签名本身的写法见[签名 Signatures](signatures.md)，模块如何调用适配器见[模块](modules.md)。

## 适配器在调用链中的位置

每个适配器都走同一套生命周期，调试格式问题或解析失败时按这五步排查：

1. **preprocess**：为原生模型能力（函数调用、推理、结构化输出）调整签名与请求参数。
2. **format**：把签名、示例和输入构建成一个 `Prompt`，包含系统文本与 lm15 `Message` 组成的消息元组。
3. **LM 调用**：`Prompt` 与生成选项合成一个 lm15 `Request`，调用后返回 lm15 `Response`；每个候选回答都是独立一次调用，各自拥有缓存条目、回调、历史与用量记录。
4. **postprocess**：从 `Response` 中取出工具调用与原生类型响应（推理内容、引用等）。
5. **parse**：把声明的输出字段转换成带类型的值。

适配器不直接接触 provider 的线路格式；线路格式属于引擎层。

## 三种内置适配器对比

| 适配器 | 输出标记 | 原生函数调用默认 | 适用场景 |
|---|---|---|---|
| `XMLAdapter` | `<field_name>...</field_name>` 标签，嵌套对象用嵌套标签，列表用 `<item>` | 显式构造时关闭 | 文本型输出的默认选择；支持流式与前置推理块 |
| `JSONAdapter` | 结构化 JSON 对象 | 开启 | 模型具备原生结构化输出能力，或需要 JSON Schema 约束解码 |
| `ChatAdapter` | `[[ ## field_name ## ]]` 标记，正则按标记切分 | 关闭 | 兼容旧的标记式提示格式；解析失败时可回退到 JSON 适配器再试一次 |

**`XMLAdapter`** 字段内文本不必是合法 XML，模型可以直接返回代码、HTML 或散文而无需转义。空值写法有明确区分：`<field/>` 表示 null（可空字段），`<field></field>` 表示空字符串。未声明的对象字段默认被拒绝，除非模式允许额外字段。无类型（`Any`）的值仍需调用方自行校验。

**`JSONAdapter`** 按引擎声明的能力分层降级：优先 OpenAI 风格的 `response_format: json_schema`，其次 `json_object` 模式，最后才是纯文本 JSON；解析借助 `json_repair`。第一层最可靠，因为模型在解码阶段就被约束，而不仅是被提示约束。

**`ChatAdapter`** 用括号加井号的对称标记分隔字段，正则简单且与真实文本、代码冲突概率低。标记格式是硬编码的，没有配置项可改；`use_json_adapter_fallback=True`（默认）时，首次输出标记无法解析会被捕获，并通过 JSON 适配器再发起一次调用。测试或严格预算下把它关掉，让解析错误直接暴露。

## 构造参数

`ChatAdapter` 与 `XMLAdapter` 的构造参数如下；`JSONAdapter` 只接收 `callbacks`、`use_native_function_calling`、`parallel_tool_calls` 三项。

| 参数 | 类型与默认值 | 含义 |
|---|---|---|
| `callbacks` | `list[BaseCallback] \| None = None` | 调用过程中执行的回调列表 |
| `use_native_function_calling` | `bool`；`ChatAdapter`/`XMLAdapter` 默认 `False`，`JSONAdapter` 默认 `True` | 是否启用原生函数调用 |
| `native_response_types` | `list[type] \| None = None` | 由原生模型能力处理的输出字段类型列表（`ChatAdapter`/`XMLAdapter`） |
| `use_json_adapter_fallback` | `bool = True` | 解析失败后是否再走一次 JSON 适配器调用；可见流式输出之后不再触发（`ChatAdapter`/`XMLAdapter`） |
| `parallel_tool_calls` | `bool \| None = None` | 原生函数调用激活时是否请求 provider 侧并行工具调用；`None` 表示不设置该选项 |

## 3.5 的默认适配器

未配置适配器时，DSPy 使用 `XMLAdapter(use_native_function_calling=True)`：字段用 XML 标签输出，模型支持原生工具调用时走原生调用，否则退回文本。结构由 DSPy 解析并校验，provider 不强制约束字段结构。

需要注意三种构造方式的差别：

- 不显式写适配器：默认 `XMLAdapter(use_native_function_calling=True)`。
- 显式写 `dspy.XMLAdapter()`：原生函数调用默认关闭，需要时再传 `use_native_function_calling=True`。
- 显式写 `dspy.ChatAdapter()`：保留旧的 `[[ ## ## ]]` 分隔符，但不会撤销 3.5 的其他默认变化。
- 模型原生结构化输出能力强、输出嵌套类型复杂时，换 `dspy.JSONAdapter()` 往往更稳。

## 配置适配器的位置

进程级默认在启动时配置：

```python
import dspy

dspy.configure(adapter=dspy.JSONAdapter())
```

局部作用域内覆盖，退出代码块后恢复：

```python
with dspy.context(adapter=dspy.XMLAdapter()):
    answer = qa(question="Where did the Apollo 11 land?")
```

DSPy 不会根据模型名称自动挑选适配器。原生工具是否可用取决于 LM 自身的能力声明，而不是更换适配器。个别优化器（如 `BootstrapFinetune`）接受按 LM 分组的适配器字典，使微调循环里不同模型使用不同适配器。

## lm15 原生引擎与兼容引擎

`dspy.LM` 的 `engine` 参数选择后端实现，`model_type` 选择 API 族，两者相互独立：

```python
lm = dspy.LM(
    "openai/gpt-4o-mini",
    model_type="auto",
    engine="auto",
    num_retries=3,
)
```

**`engine` 取值**：

| 取值 | 行为 |
|---|---|
| `"auto"`（默认） | 受支持的路由与可表达输入优先走原生 lm15；无法忠实表达的路由在发起 provider I/O 之前，才可能选择可选的 LiteLLM 兼容路径 |
| `"lm15"` | 严格要求原生后端；不支持的映射直接抛错，不回退兼容路径 |
| `"litellm"` | 显式使用可选兼容后端，需要先安装 `dspy[litellm]` |

**`model_type` 取值**：`"auto"`（默认，跟随 lm15 原生 API 族，OpenAI/Azure 走 Responses）、`"chat"`（仅 Chat Completions 的模型、代理或部署）、`"responses"`、`"text"`。纯文本端点会扁平化角色并拒绝媒体输入。

认证失败、超时与 provider 错误不会触发后端之间的切换；原生调用不依赖 LiteLLM，未安装兼容包时使用兼容路径会给出可执行的安装提示。

## 显式请求：Request 与 Response

直接构造 lm15 请求时，系统指令放 `Request.system`，对话轮次放 `Message` 对象，生成选项放 `Config`：

```python
from dspy.lm15 import Config, Message, Request

request = Request(
    model=lm.model,
    system="Be concise.",
    messages=(Message.user("What is DSPy?"),),
    config=Config(max_tokens=200),
)
response = lm(request)
print(response.text)
# 异步等价写法：response = await lm.acall(request)
```

直接 `lm(request)` 始终返回一个 `Response`，不接受 `n` 或 `num_generations`，也不继承 LM 的候选数；多候选用 `dspy.Predict("question -> answer", n=3)`，从 `prediction.completions` 读取。请求的 `model` 必须与 LM 匹配。

## 已移除的旧 LM 接口

3.5 移除了旧的 LM 集成接口，迁移时按下表对照：

| 3.5 已移除 | 替代写法 |
|---|---|
| `lm(messages=[...])` 消息字典入参 | 显式 `Request`，消息用 `Message` 对象构造 |
| `BaseLM.forward()` / `aforward()` 自定义实现 | 实现引擎协议 `complete(Request) -> Response` |
| `LegacyEngine` / `AsyncLegacyEngine` 包装类 | 引擎协议对象 |
| 自定义引擎的 `complete_legacy()` 捷径 | 引擎协议对象 |
| `Tool.format_as_litellm_function_call()` | `Tool.as_function_tool()`，返回 lm15 `FunctionTool` |
| 实验性 `TypeSafe` 客户端/模块/额外项 | `dspy.LM("typesafe:jev-latest", ...)`，模型、端点与超时显式保留 |
| `dspy.LMRequest` / `LMResponse` / `LMMessage` / `LMConfig` | `dspy.lm15.Request` / `Response` / `Message` / `Config` |
| `Adapter.format()` 返回 OpenAI 消息字典 | 返回 `dspy.adapters.Prompt` |
| `Type.parse_lm_response(...)` 收 OpenAI 形状字典 | 收 lm15 `Response` |

旧的实验性类型导入（`dspy.core.types`）会抛出迁移错误；旧 pickle 中包含已移除类的对象不会自动迁移，需要在原始环境中先加载并导出。

## 自定义适配器契约

继承 `dspy.Adapter` 实现新的提示格式时，需要覆盖的方法：

- `format(signature, demos, inputs) -> Prompt`：返回 `Prompt(system=..., messages=(...))`，消息为 lm15 `Message`。
- `parse(signature, completion) -> dict`：从模型回复中提取字段值字典。
- 可选 `format_finetune_data(...)`：把示例序列化成 provider 接受的微调格式；除 `ChatAdapter` 外的适配器默认未实现该方法。

在覆盖的 `format` 中修改并返回 `Prompt`，而不是返回 OpenAI 风格字典：

```python
import dspy
from dspy.adapters import Prompt

prompt = dspy.ChatAdapter().format(
    dspy.Signature("image: dspy.Image -> answer"),
    demos=[],
    inputs={"image": dspy.Image("https://example.org/photo.jpg")},
)
prompt = Prompt(system=prompt.system + "\nAnswer in French.", messages=prompt.messages)
```

## 自定义引擎契约

自定义后端实现小型引擎协议，再通过 `engine=` 传给 `dspy.LM`。协议位于 `dspy.clients.engines`，不需要继承：

| 协议 | 方法 |
|---|---|
| `Engine` | `complete(request: Request) -> Response` |
| `AsyncEngine` | `async def complete(request: Request) -> Response` |
| `StreamingEngine` | `Engine` 加上 `stream(request) -> Iterator[StreamEvent]` |
| `AsyncStreamingEngine` | `AsyncEngine` 加上 `stream(request) -> AsyncIterator[StreamEvent]` |

最小同步引擎示例：

```python
from dspy.lm15 import Message, Response, Usage

class EchoEngine:
    def complete(self, request):
        return Response(
            id=None,
            model=request.model,
            message=Message.assistant("hello"),
            finish_reason="stop",
            usage=Usage(),
        )

lm = dspy.LM("custom/echo", engine=EchoEngine())
```

异步-only 的自定义 LM 用 `dspy.LM(model, engine=None, async_engine=...)`；两种调用模式各需要自己的引擎，`lm(...)` 不会跑异步引擎，`await lm.acall(...)` 也不会跑同步引擎。引擎可以声明 `supports_function_calling`、`supports_reasoning`、`supports_response_schema`、`supported_params` 等能力提示，适配器据此决定是否使用原生工具调用、原生推理或结构化输出。

## 自定义类型的序列化钩子

`Image`、`Audio`、`File`、`Code`、`History`、`Reasoning`、`Tool`、`ToolCalls`、`Citations` 等类型各自实现 `format()`，返回字符串或 lm15 内容部件（`ImagePart`、`AudioPart`、`DocumentPart` 等）；需要从原生响应读回时再实现 `parse_lm_response(response)`，参数为 lm15 `Response`。新增模态只需写一个 `dspy.Type` 子类，不需要改动适配器，也不需要写 provider 线路格式。

## 弃用提示

`TwoStepAdapter` 在 3.5 标记弃用，计划 3.6 移除；改用 `JSONAdapter()` 或 `XMLAdapter()`，并重估原先抽取式 LM 的流水线。`ReActV2` 同样处于弃用路径，新代码使用 `dspy.ReAct`，其结构化历史与工具循环见 [ReAct 与工具](tools-react.md)。
