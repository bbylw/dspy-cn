## 保存、上下文与生产

把优化过的程序带进生产环境，需要解决三件事：把优化产物（改写后的指令、少样本示例、LM 配置）可靠地落盘与重载；用全局配置与局部作用域管理 LM、适配器、回调等运行项；在高并发与可观测前提下处理用量、重试、缓存与异常。本篇对应保存加载、`dspy.context`、异步接口与上线前的可观测配置；适配器与引擎选择见 [适配器与 LM 引擎](adapters.md)，优化器编译流程见 [优化器选择](optimizers.md)。

## 两种保存路径：状态快照与整程序

DSPy 保存区分两条路径：

- **状态快照（state-only）**：只保存优化器产出的内容——示例、签名指令、LM 配置与各预测器所需状态。加载方需要有你定义的模块类。默认走 JSON，可读、可在版本控制中 diff；状态含无法 JSON 序列化的对象时用 PKL。
- **整程序（full-program）**：通过 cloudpickle 把整个模块对象图打包，加载方不需要导入你的代码。代价是文件包含可执行 Python，只能加载来自受信任来源的产物。

默认使用状态快照；只有当接收方进程拿不到你的类定义（另一个团队、另一个代码库、另一个服务）时才用整程序模式。

## 保存 API

`Module.save(path, save_program=False, modules_to_serialize=None)`：

| 调用形态 | 写入内容 |
|---|---|
| `program.save("state.json")` | 状态快照 JSON，含依赖版本元数据块，2 空格缩进，便于 diff |
| `program.save("state.pkl")` | 状态快照 PKL，cloudpickle 序列化同一状态字典；保存时会告警：加载需要 `allow_pickle=True` |
| `program.save("program/", save_program=True)` | 整程序目录：`program.pkl`（cloudpickle 打包的模块）与 `metadata.json`（Python、DSPy、cloudpickle 版本）；路径必须是不带后缀的目录，不存在时自动创建 |

`modules_to_serialize` 仅整程序模式有效：把定义自定义 `Module` 子类的模块注册进 `cloudpickle.register_pickle_by_value`，把类代码内嵌进 pickle；否则 pickle 按导入路径记录类，加载方导入不到该类就会失败。脚本里定义的程序尤其需要传这项。

## 加载 API

`Module.load(path, allow_pickle=False, allow_unsafe_lm_state=False)`：把状态载入已有模块实例。先按保存时的构造方式实例化程序，再调用 `.load()` 套用状态：

```python
program = HaikuEnsemble(n=5)
program.load("haiku_ensemble.json")
```

整程序目录用 `dspy.load(path, allow_pickle=False)`，一步重建对象图，无需预先实例化：

```python
program = dspy.load("haiku_ensemble/", allow_pickle=True)
```

## 安全注意

- **`allow_pickle` 默认 `False`**：任何 PKL 状态文件或整程序目录都拒绝加载，除非显式传 `True`。加载 pickle 可能执行任意代码，这个开关是强制的信任确认，而不是默认便利项。
- **API 密钥永不序列化**：`LM.dump_state` 固定排除 `api_key`，没有开关可以恢复；加载方必须重新配置凭证。
- **端点配置默认剥离**：状态加载时 `api_base`、`base_url`、`model_list` 三个键默认丢弃，避免保存的程序指向内部或已失效端点；需要沿用原端点时传 `allow_unsafe_lm_state=True`。
- **`load_state` 是事务性的**：先在模块深拷贝上试载，成功后才提交到活动模块；状态损坏或不兼容时原模块保持不变，不会出现半加载状态。
- **回调与历史不进保存状态**：两者都是运行期内容，`__getstate__` 中剔除；加载后如需回调要重新注册，历史从空开始。
- 版本不一致时加载会记录告警并继续，保存格式向后兼容；行为异常时先核对保存时的 DSPy 版本。

## settings 与 configure / context

`dspy.settings` 是单例，持有默认 LM、适配器、检索器、回调与运行期开关。启动时用 `dspy.configure(...)` 做进程级一次性配置，中途换模型或换分支用 `with dspy.context(...)` 做局部覆盖。

```python
dspy.configure(lm=lm, adapter=dspy.XMLAdapter(), track_usage=True)

with dspy.context(lm=alt_lm):
    answer = qa(question="Why did the chicken cross the kitchen?")
```

可配置的标准键（`DEFAULT_CONFIG`）：

| 键 | 默认值 | 用途 |
|---|---|---|
| `lm` | `None` | 所有 `Predict` 的默认 LM |
| `adapter` | `None`（回退 `XMLAdapter(use_native_function_calling=True)`） | 格式化与解析所用适配器 |
| `rm` | `None` | `dspy.Retrieve()` 的默认检索器 |
| `callbacks` | `[]` | 模块调用前后触发的回调处理器 |
| `track_usage` | `False` | 是否启用令牌用量统计 |
| `num_threads` | `8` | `dspy.Parallel` / `Module.batch` 默认线程数 |
| `async_max_workers` | `8` | `asyncify` 的并发上限 |
| `max_errors` | `10` | 并行任务取消前的错误阈值 |
| `provide_traceback` | `False` | 并行错误日志中是否附带回溯 |
| `disable_history` | `False` | 是否跳过记录模块调用历史 |
| `warn_on_type_mismatch` | `True` | 输入与签名声明类型不符时是否告警 |
| `max_history_size` / `max_trace_size` | `10000` | 模块历史与单次调用轨迹的裁剪上限 |
| `stream_listeners` / `send_stream` | `[]` / `None` | 流式接线配置 |
| `allow_tool_async_sync_conversion` | `False` | 是否允许在同步代码中运行异步工具 |
| `branch_idx` | `0` | 部分优化器使用的轮次/分支索引 |
| `interpreter_factory` | `None`（用 `PythonInterpreter`） | 代码执行模块的解释器工厂 |

`caller_predict`、`caller_modules`、`usage_tracker`、`trace` 由框架在调用过程中填充，不要自行设置。

## 作用域覆盖与线程、异步传播

`dspy.context(...)` 基于 Python `contextvars` 实现：覆盖项跨 `await` 与 `asyncio.create_task` 自动传播，不需要额外代码。`dspy.Parallel` 与 `Module.batch` 通过 `ParallelExecutor` 继承调用方设置；`dspy.asyncify` 借助 AnyIO 复制调用方上下文。

裸 `threading.Thread` 或 `ThreadPoolExecutor` 不会自动继承上下文，需要在提交任务时显式复制：

```python
import contextvars

pool.submit(contextvars.copy_context().run, fn, arg)
```

`dspy.configure` 有属主线程：首次调用记录属主线程，其他线程（或异步中的其他任务）再调用会抛 `RuntimeError`；IPython 会话除外。设置在调用点惰性读取，构造器不接收 `settings` 参数，因此上下文块内更换适配器对块内构造的子模块同样生效。

## 异步接口

模块的异步入口是 `acall`：

```python
import asyncio

async def main():
    pred = await qa.acall(question="What is 2+2?")
    print(pred.answer)

asyncio.run(main())
```

同步模块需要在异步代码中 `await` 时，用 `dspy.asyncify` 包装一层：

```python
import dspy

program = dspy.asyncify(dspy.ChainOfThought("question -> answer"))
asyncio.run(program(question="What is DSPy?"))
```

`dspy.Parallel` 接收 `(module, example)` 元组列表，按线程池并发执行：

```python
parallel = dspy.Parallel(num_threads=2)
results = parallel([
    (predict, dspy.Example(question="1+1").with_inputs("question")),
    (predict, dspy.Example(question="2+2").with_inputs("question")),
])
```

## 可观测：用量、历史与日志

开启用量统计后，预测结果上可读取令牌用量：

```python
dspy.configure(track_usage=True)

result = dspy.ChainOfThought("question -> answer")(question="What is 2+2?")
print(result.get_lm_usage())
```

适配器调用的历史条目在 `lm.history[-1]`，包含 `"request"`（lm15 `Request`）、`"response"`（lm15 `Response`）与 `"messages"`（消息展示副本）。查看最近调用：

```python
dspy.inspect_history(n=1)
```

模块级方法 `lm.inspect_history(n=1, file=None)` 查看该 LM 的历史；全局 `dspy.inspect_history(n=1, file=None)` 查看所有 LM 共享的历史。调试时把 DSPy 日志调到 DEBUG：

```python
import logging
logging.getLogger("dspy").setLevel(logging.DEBUG)
```

## 重试、缓存与异常

**重试**：`dspy.LM(..., num_retries=3)`，`num_retries` 计数额外尝试次数，指数退避为 1、2、4 秒……封顶 60 秒，provider 返回 `retry_after` 时遵从。流式输出一旦向调用方发出数据块就不再重试。`num_retries=0` 关闭 LM 重试，但不关闭适配器回退；严格预算下同时把适配器的 `use_json_adapter_fallback=False` 关掉。

**缓存**：`dspy.LM(..., cache=True)` 控制响应缓存，按 lm15 `Request`、模型类型、`rollout_id` 与候选编号作为键；同步与异步调用各占独立缓存条目。缓存开关：

```python
dspy.configure_cache(enable_disk_cache=True, enable_memory_cache=True)
```

本地缓存目录取环境变量 `DSPY_CACHEDIR`，未设置时用 `~/.dspy_cache`；磁盘缓存上限由 `DSPY_CACHE_LIMIT`（字节，默认 30 GB）控制。AWS Lambda 等只读文件系统环境应关闭磁盘缓存，或把目录指到 `/tmp`。

**异常族**：引擎报告失败，DSPy 负责重试。应用层可捕获 `dspy.LMError` 及其具体子类，如 `dspy.LMAuthError`、`dspy.ContextWindowExceededError`、`dspy.LMRateLimitError` 等。上下文超长时先减少少样本示例数量、压缩检索段落，或调大 LM 的 `max_tokens`。

**连接清理**：调用结束后，同步连接池用 `lm.close()` 关闭，当前事件循环的异步池用 `await lm.aclose()` 关闭；`lm.copy()` 隔离历史、回调与 kwargs，但共享运行时资源。

## 设置落盘

设置字典可单独序列化，供进程间复用：

```python
dspy.settings.save("settings.pkl", exclude_keys=["custom_key"])
settings = dspy.load_settings("settings.pkl", allow_pickle=True)
```

该路径同样走 cloudpickle，只加载受信任来源的文件；`exclude_keys` 可剔除敏感的自定义键。

## 典型上线流程

编译产物、保存、重载与异步调用的完整闭环：

```python
import dspy

# 1. 编译（优化器在训练集上产出指令与示例）
optimizer = dspy.MIPROv2(metric=metric, auto="light")
optimized = optimizer.compile(program.deepcopy(), trainset=trainset)

# 2. 保存状态快照（JSON，可读可 diff）
optimized.save("v1.json")

# 3. 加载方重新实例化后套入状态，并重新配置 LM 与凭证
served = MyProgram()
served.load("v1.json")
dspy.configure(lm=dspy.LM("openai/gpt-4o-mini"))

# 4. 生产调用（异步入口 acall）
pred = await served.acall(question="What is 2+2?")
```

保存文件包含优化后的指令、示例、签名元数据，以及各预测器上记录的 LM 状态（模型名、采样参数、缓存与重试设置）；凭证不在其中——`api_key` 永不序列化，`api_base` 等端点字段默认剥离。加载后需在当前环境补回连接信息；要切换到当天选用的模型，加载后调用 `served.set_lm(dspy.LM(...))` 递归覆盖程序里所有预测器的 LM。
