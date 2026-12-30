## 安装 DSPy 与 Python 版本

DSPy 3.5.1 支持 Python 3.10 到 3.15（`>=3.10, <3.16`）。在虚拟环境中用 pip 安装正式发布版：

```bash
pip install dspy
```

需要跟踪 `main` 分支最新代码时，直接从代码库安装：

```bash
pip install git+https://github.com/stanfordnlp/dspy.git
```

安装完成后在脚本里 `import dspy` 即可。首次接入模型前，先读完本篇的引擎与路由说明，避免在兼容端点上踩到默认路由的坑。

## 可选依赖：什么时候装哪个

核心包不强制携带模型 SDK 与 LiteLLM。下面这些 extras 按用途选择，不需要一次性全装：

| extras | 用途 | 适用场景 |
|---|---|---|
| `dspy[litellm]` | 安装 LiteLLM 兼容引擎 | 走 `engine="litellm"` 兼容路径，或使用仅 LiteLLM 支持的服务商前缀、协议与输入类型 |
| `dspy[openai]` | 安装 OpenAI SDK | 依赖 OpenAI SDK 的功能，以及 OpenAI、Azure 或兼容端点上的嵌入调用 |
| `dspy[numpy,openai]` | 同时安装 numpy 与 OpenAI SDK | 使用托管 `dspy.Embedder` 接入 OpenAI、Azure 或兼容嵌入端点 |
| `dspy[mcp]` | 安装 MCP 客户端 | 接入 MCP 工具服务器；DSPy 自己的 `mcp` extra 不会替你启用 LiteLLM 的 MCP extra |

原生 lm15 引擎的导入与调用不依赖 LiteLLM；在没有安装对应 extra 的情况下选择了兼容路径，DSPy 会抛出带安装命令的可操作错误。LiteLLM 兼容路径排除了 `1.106.0–1.106.7` 与 `1.108.0–1.108.3` 这几个会在普通调用中误导入 MCP 网关代码的版本。

## 用 dspy.LM 接入模型

模型接入统一走 `dspy.LM`。构造时传入 `"provider/model"` 形式的模型字符串与凭证：

```python
import os
import dspy

lm = dspy.LM(
    "openai/gpt-5-nano",
    api_key=os.environ["OPENAI_API_KEY"],
)

dspy.configure(lm=lm)
```

`dspy.configure(lm=lm)` 把该 LM 设为当前进程内所有 DSPy 程序的默认模型。需要临时换模型时，用 `dspy.context(lm=...)` 在一个 `with` 块内覆盖，块退出后恢复全局默认：

```python
qa = dspy.Predict("question -> answer")

with dspy.context(lm=dspy.LM("anthropic/claude-sonnet-4-5-20250929")):
    result = qa(question="What is the capital of France?")
```

`dspy.configure` 还接受 `adapter`、`callbacks`、`track_usage`、`num_threads`、`async_max_workers` 等设置；只有最先调用 `configure` 的线程（或同一异步任务）可以再次调用它，其他线程与异步任务内的临时覆盖一律走 `dspy.context`。

### 构造参数

`dspy.LM` 的主要参数如下，参数名与默认值以源码为准：

| 参数 | 默认值 | 说明 |
|---|---|---|
| `model` | 必填 | `"provider/model"` 模型字符串，前缀与模型 id 之间不能留空 |
| `model_type` | `"auto"` | 选择 API 族：`auto`、`chat`、`responses`、`text`，详见下文路由一节 |
| `temperature` | `None` | 采样温度，不传则用服务商默认值 |
| `max_tokens` | `None` | 单次响应最大生成 token 数 |
| `cache` | `True` | 是否启用 DSPy 响应缓存；相同调用直接返回缓存结果 |
| `num_retries` | `3` | 瞬时失败（网络错误、限流等）的额外重试次数，指数退避，间隔 1、2、4 秒递进，封顶 60 秒 |
| `engine` | `"auto"` | 引擎选择：`auto`、`lm15`、`litellm`，或自定义引擎对象 |
| `prompt_cache` | `None` | 服务商侧提示词缓存的 `CacheConfig`，与 DSPy 响应缓存相互独立 |
| `**kwargs` | — | 连接参数：`api_key`、`api_base`、`base_url`、`headers`、`extra_headers`、`timeout`、`organization` 等 |

便捷调用 `lm("问题")` 会以 LM 的生成默认值渲染一条用户消息，返回字符串列表；带类型的 `lm(request)` 调用返回一个 `dspy.lm15.Response`。`timeout` 以秒为单位或传 `httpx.Timeout`，原生引擎默认等待上限为 600 秒。

## 各服务商接入示例

### OpenAI

凭证从 `OPENAI_API_KEY` 读取，也可以在构造时显式传 `api_key`：

```python
import dspy

dspy.configure(lm=dspy.LM("openai/gpt-5-nano"))
```

### Anthropic

先设置 `ANTHROPIC_API_KEY`，再用 `anthropic/` 前缀：

```python
import dspy

dspy.configure(lm=dspy.LM("anthropic/claude-sonnet-4-5-20250929"))
```

### Google Gemini

先设置 `GEMINI_API_KEY`，再用 `gemini/` 前缀：

```python
import dspy

dspy.configure(lm=dspy.LM("gemini/gemini-2.5-pro"))
```

Vertex AI 走独立的 `vertex:` 路由，使用应用默认凭证，并需要 `GOOGLE_CLOUD_PROJECT` 与 `GOOGLE_CLOUD_LOCATION`（区域敏感时显式指定，默认 `global`）；服务账号文件通过 `GOOGLE_APPLICATION_CREDENTIALS` 指定。Vertex 路由不使用 LiteLLM 的 `vertex_ai/` 前缀，也不接受 `vertex_project`、`vertex_location` 这类 kwargs。

### 本地 Ollama

先在本机启动 Ollama 并拉取模型，原生路由会补上本地地址与占位密钥：

```python
import dspy

dspy.configure(lm=dspy.LM("ollama_chat/llama3.2:1b"))
```

### OpenAI 兼容端点（本地代理、私有部署、第三方网关）

通过 `api_base` 指向兼容服务器，`api_key` 传该端点的密钥：

```python
import dspy

lm = dspy.LM(
    "openai/your-model-name",
    api_base="https://your-provider.example/v1",
    api_key="YOUR_PROVIDER_KEY",
)
dspy.configure(lm=lm)
```

Azure OpenAI 原生走 v1 路由，凭证为 `AZURE_OPENAI_API_KEY` 与 `AZURE_OPENAI_ENDPOINT`（资源根地址），不再使用旧的 `api_version` 配置。未列出的服务商如果使用受支持的线路协议，可以注册一个 provider；其他协议或鉴权流程再考虑兼容引擎或自定义引擎。

### 验证连通性

构造完 LM 后直接手动调用一次，确认凭证与端点可用：

```python
print(lm("What is the capital of France?"))
```

返回形如 `['The capital of France is Paris.']` 的字符串列表。

## 引擎选择与 model_type 路由

### 两类引擎

DSPy 3.5 的 LM 层使用内置在包内的原生 lm15 引擎，不需要单独安装 lm15 包；LiteLLM 降级为可选的兼容引擎：

| `engine` 取值 | 行为 |
|---|---|
| `"auto"`（默认） | 优先原生 lm15；仅在发起服务商 I/O 之前，对不支持的路由、设置或无法如实表示的输入，选择可选的 LiteLLM |
| `"lm15"` | 严格要求原生后端，遇到不支持的映射直接抛错，不回退兼容引擎 |
| `"litellm"` | 显式使用可选的 LiteLLM 兼容后端 |

鉴权失败、超时、服务商报错都不会触发后端切换；兼容路径也不代表与原生能力对等。

### model_type 与 API 族

`model_type` 与 `engine` 是两个独立维度：

- `"auto"`（默认）：跟随 lm15 原生 API 族。OpenAI 与 Azure 走 Responses，其他服务商保持各自原生方言。
- `"chat"`：固定走 Chat Completions。
- `"responses"`：固定走 Responses 端点。
- `"text"`：文本补全，使用可选的 LiteLLM 兼容引擎，原生 lm15 不提供该路由。

3.4.1 中默认按 Chat 处理；3.5 中 `"auto"` 会让 OpenAI/Azure 模型落到 Responses。如果你的端点只支持 Chat（纯 Chat 模型、代理网关、部分 Azure 部署），需要显式钉住：

```python
lm = dspy.LM("openai/gpt-4o", model_type="chat")
```

已经显式写过 `"chat"` 的配置保持 Chat 不变。便捷字符串调用始终返回字符串列表；显式 `"responses"` 保留其字典返回约定。路由在推理之前选定，不会在服务商失败后换后端重试。

## 密钥与环境变量

- 不要把密钥硬编码进提交到代码库的脚本，统一从环境变量读取。
- 常见环境变量：`OPENAI_API_KEY`、`ANTHROPIC_API_KEY`、`GEMINI_API_KEY`、`AZURE_OPENAI_API_KEY`、`AZURE_OPENAI_ENDPOINT`。
- 构造时未传 `api_key`，客户端按服务商约定读取对应环境变量；密钥缺失时错误信息会指明缺哪个变量。
- 缓存条目不按密钥或端点隔离：结果依赖特定密钥、端点或组织时，应分开缓存与滚动标识，不要指望缓存键替你区分身份。

## 常见报错与坑

### 缺少 SDK 或兼容引擎

调用报 `ImportError` 且提示安装命令时，按提示补 extras：兼容路由装 `dspy[litellm]`，SDK 相关功能装 `dspy[openai]`，托管嵌入装 `dspy[numpy,openai]`。安装 LiteLLM 不会自动恢复嵌入路由，嵌入与文本生成是两条独立链路。

### 兼容端点被自动路由到 Responses

只支持 Chat 的代理或私有部署在默认 `"auto"` 下可能被路由到 Responses 而报错。显式 `model_type="chat"` 钉住 Chat Completions 路径；Responses 特有的文件、音频等输入在原生 Chat 上不受支持，属于输入类型限制而非端点故障。

### 缓存行为

缓存默认开启，相同请求复用结果。缓存键由 lm15 `Request`、`model_type`、`rollout_id` 与 `n` 共同决定；同步与异步调用的缓存条目相互独立。3.4 普通调用写入的旧缓存条目使用旧字典键，3.5 不再读取，升级后这些请求会重新生成一次，不报错但会重复计费。构造时传 `cache=False` 可对单个 LM 关闭响应缓存；`prompt_cache` 控制的是服务商侧提示词缓存，两者不要混淆。

### 嵌入与生成不是一条链路

`dspy.Embedder` 在 OpenAI、Azure 与兼容端点上走 OpenAI SDK，其他协议需要传可调用对象；旧的 LiteLLM 模型前缀不会自动路由回嵌入链路。安装 LiteLLM 或注册一个 LM provider 都不能恢复嵌入回退。

### 推理模型的采样约束

OpenAI 推理模型要求 `temperature` 为 `1.0` 或 `None`，`max_tokens` 为 `16000` 或 `None`；传入其他温度或过小的 token 上限会在构造 `dspy.LM` 时直接抛 `LMConfigurationError`。

### 已移除的旧调用形式

3.5 移除了 OpenAI 风格的 `lm(messages=[...])` 字典调用，以及自定义 `forward()` / `aforward()` 引擎接口。多轮对话请使用显式的 `dspy.lm15.Request`，把系统指令放进 `Request.system`，对话轮次放进 `Message` 对象，生成选项放进 `Config`。

## 下一步

模型接通后，用四行代码写出第一个可运行程序：[第一个 DSPy 程序](first-program.md)。引擎、适配器与自定义后端的完整契约见 [适配器与 LM 引擎](adapters.md)，框架整体取舍见 [DSPy 概览](overview.md)。
