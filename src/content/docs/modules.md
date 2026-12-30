## 模块 Modules

模块（module）定义一份签名的执行策略：发几次 LM 调用、先推理还是直接作答、是否调用工具、如何聚合多次采样。签名声明要什么输入输出，模块决定怎么完成。同一份签名可以交给不同模块执行，切换模块不需要改动字段与指令。本文覆盖 `Predict`、`ChainOfThought`、采样聚合变体，以及工具与代码执行类模块的概览；自定义模块的组织方式见 [组合自己的模块](composing.md)。

- 模块内部持有一个或多个 `Predict` 实例作为实际调用器。
- 生成参数（温度、采样数等）通过构造时的 `**config` 或调用时的 `config` 字典直传给 LM。
- 适配器不在模块构造函数里指定，由全局配置或 `dspy.context` 作用域覆盖。

## 内置模块总览

| 模块 | 作用 | 何时用 | 关键参数 |
| --- | --- | --- | --- |
| `dspy.Predict` | 单次 LM 调用，按签名产出输出 | 基础单步任务 | `signature`、`callbacks`、`**config` |
| `dspy.ChainOfThought` | 先给出推理再产出最终答案 | 需要可审计推理过程的任务 | `signature`、`rationale_field`、`rationale_field_type`、`**config` |
| `dspy.BestOfN` | 重复采样 N 次，按奖励函数保留最优 | 单次输出方差大、有可打分规则 | `module`、`N`、`reward_fn`、`threshold`、`fail_count` |
| `dspy.Refine` | 采样失败后生成反馈，带着提示重试 | 需要按反馈修正前一轮输出 | 同 `BestOfN` |
| `dspy.MultiChainComparison` | 比较预生成的多个候选并汇总 | 已有 M 份草稿，需要跨候选择优 | `signature`、`M=3`、`temperature=0.7`、`**config` |
| `dspy.Parallel` | 并行执行多组 `(module, example)` | 一批异构模块或需要细粒度并发控制 | `num_threads`、`max_errors`、`timeout`、`straggler_limit` |
| `dspy.majority` | 无 LM 的多数投票聚合 | 离散答案的多候选表决 | `prediction_or_completions`、`normalize`、`field` |
| `dspy.ReAct` | 结构化历史的工具调用循环 | 需要检索器、工具等外部能力 | 见 [ReAct 与工具](tools-react.md) |
| `dspy.RLM` | 沙箱 REPL 中写代码探索长上下文 | 答案适合用代码计算而非叙述 | 见 [RLM：用代码探索长上下文](rlm.md) |
| `dspy.Flex` | 实现代码本身可被优化的模块 | 希望优化器发现模块分解结构 | 见 [Flex：可优化的模块代码](flex.md) |

## dspy.Predict：单次调用

`Predict` 是最基础的模块，把签名的输入字段发给 LM，再把返回解析为声明的输出字段。

```py
import dspy

dspy.configure(lm=dspy.LM("openai/gpt-4o-mini"))

haiku_bot = dspy.Predict("location, mood -> haiku")
result = haiku_bot(location="a quiet library", mood="mysterious")
print(result.haiku)
```

构造函数签名为 `dspy.Predict(signature, callbacks=None, **config)`：

- `signature`：字符串签名或签名类，两种写法都接受。
- `callbacks`：可选的回调处理器列表。
- `**config`：转发给底层 LM 的默认生成参数，如 `temperature`、`n`、`rollout_id` 等。

调用时还可以使用以下关键字参数：

- `demos=`：覆盖该次调用使用的演示样本列表，缺省时用模块自身的 `demos`。
- `config=`：本次调用生效的 LM 参数字典，与构造时的 `config` 合并后覆盖默认值。
- `lm=`：为本次调用指定 LM 实例，缺省时取全局 `settings.lm`。

```py
predictor = dspy.Predict("question -> answer", temperature=0.7)
result = predictor(question="What is 1 + 52?", config={"rollout_id": 2, "temperature": 1.0})
```

调用约束：

- 只接受关键字参数；传入位置参数会抛出 `ValueError`，错误信息列出可用的输入字段名。
- 签名之外的多余输入字段会被忽略，并记录一条警告。
- 必填输入缺失时记录警告；标注允许 `None` 或带默认值的字段除外。
- 未配置 LM 时抛出 `ValueError`，提示先用 `dspy.configure(lm=dspy.LM(...))` 接入模型。

返回值是 `dspy.Prediction`：用 `result.haiku` 或 `result["haiku"]` 读取输出字段；采样数大于 1 时，`result.completions` 提供逐候选的 `Prediction`，单次调用时为 `None`。

## dspy.ChainOfThought：先推理再作答

`ChainOfThought` 在原签名前追加一个推理输出字段，让模型先完成推理再给出最终答案。它内部持有一个 `Predict` 实例，`forward` 直接转发调用。

```py
reasoning_bot = dspy.ChainOfThought("location, mood, season -> haiku")
result = reasoning_bot(location="Bodega Bay", mood="mysterious", season="autumn")
print(result.reasoning)
print(result.haiku)
```

构造函数签名为 `dspy.ChainOfThought(signature, rationale_field=None, rationale_field_type=None, **config)`：

- `rationale_field`：自定义推理字段的 `FieldInfo`，其标注与描述会被保留。
- `rationale_field_type`：推理字段类型，缺省为 `dspy.Reasoning`；传 `str` 可显式请求文本推理字段。
- `**config`：转发给内部 `Predict` 的生成参数。

3.5 版本的推理字段行为有两点需要注意：

- `result.reasoning` 的类型为 `dspy.Reasoning` 或 `None`，不再保证总是字符串。基于字符串处理推理内容的指标与下游消费方需要兼容两种形态。
- 模型支持原生推理时优先使用原生推理；不支持时回退为请求一段简短计划。原生推理未返回摘要时，`reasoning` 可能为 `None`。

```py
# 显式请求文本推理字段，而不是原生 Reasoning 包装
cot = dspy.ChainOfThought("question -> answer", rationale_field_type=str)
```

## 采样与聚合变体

### BestOfN：按奖励保留最优采样

`dspy.BestOfN(module, N, reward_fn, threshold, fail_count=None)` 把传入模块重复执行最多 N 次，按奖励函数保留得分最高的预测。

```py
def one_word_answer(args, pred):
    return 1.0 if len(pred.answer.split()) == 1 else 0.0


qa = dspy.ChainOfThought("question -> answer")
best_of_3 = dspy.BestOfN(module=qa, N=3, reward_fn=one_word_answer, threshold=1.0)
result = best_of_3(question="What is the capital of Belgium?")
print(result.answer)  # Brussels
```

每次尝试都会深拷贝被包装模块，并换上 `rollout_id` 递增、`temperature=1.0` 的 LM 副本；采样在独立的 trace 上下文中执行。奖励达到 `threshold` 即提前返回；失败次数耗尽 `fail_count`（缺省为 N）后重新抛出异常。奖励函数形状为 `reward_fn(kwargs, pred) -> float`，在推理时对本次调用的输入与预测打分，不需要标注样本。

### Refine：带反馈的重试

`dspy.Refine(module, N, reward_fn, threshold, fail_count=None)` 与 `BestOfN` 形状相同，但在尝试之间生成反馈：失败后，`Refine` 截取模块源码、各调用器签名与轨迹中的输入输出、奖励函数源码，交给内部 `Predict(OfferFeedback)` 产出按模块分组的改进建议；下一轮尝试时，每个子调用器的签名追加一个 `hint_` 输入字段携带对应建议。提示包装仅在当次尝试的适配器上下文中生效，不会泄漏到最终轨迹。

### MultiChainComparison：比较预生成草稿

`dspy.MultiChainComparison(signature, M=3, temperature=0.7, **config)` 不自行采样，而是接收外部已经生成好的候选。构造时它给签名追加一个合成的 `rationale` 输出字段和 `reasoning_attempt_1` 到 `reasoning_attempt_M` 共 M 个输入字段，内部构建一个 `Predict`。

```py
judge = dspy.MultiChainComparison("location, mood -> haiku", M=3, temperature=0.7)
result = judge(completions=three_candidates, location="Bodega Bay", mood="inspired")
```

调用时 `forward(completions, **kwargs)` 逐个读取候选的推理（`rationale` 或 `reasoning`）与最后一个输出字段，格式化为一行一条的尝试记录；候选数量必须等于 M，否则断言失败。候选可以来自不同 LM、缓存或更早的签名，比较器不关心来源。

### Parallel 与 majority

`dspy.Parallel(num_threads=None, max_errors=None, access_examples=True, return_failed_examples=False, provide_traceback=None, disable_progress_bar=False, timeout=120, straggler_limit=3)` 是一个运行器，不是 `Module` 子类：它不持有调用器、不参与序列化、不出现在 `named_predictors` 结果里。调用时传入 `(module, example)` 元组列表，示例可以是 `dspy.Example`、字典、元组或列表；返回顺序与输入一致，`return_failed_examples=True` 时返回 `(results, failed_examples, exceptions)` 三元组。

`dspy.majority(prediction_or_completions, normalize=default_normalize, field=None)` 是无 LM 的独立函数：接受 `Prediction`（取其 `completions`）、`Completions` 对象或普通列表，按归一化后的取值表决，平局时优先靠前的候选；`field` 缺省取签名最后一个输出字段。它与多采样的 `Predict` 或 `BestOfN` 的 `completions` 配合使用。

单个模块对一批示例执行并行列批，用 `module.batch(examples, ...)` 更直接；`Parallel` 适合示例之间模块不同、或需要控制并发与失败行为的场景。

## 工具与代码执行类模块概览

- `dspy.ReAct`：结构化历史的工具调用循环，内部用 `Predict` 选择结构化工具调用，Python 代码顺序执行并把结果记入 `dspy.History`。构造签名为 `dspy.ReAct(signature, tools, max_iters=20)`。完整用法、`submit` 与 MCP 接入见 [ReAct 与工具](tools-react.md)。
- `dspy.RLM`：REPL 风格的代码代理，在沙箱解释器中执行模型生成的代码，内置 `llm_query` 与 `llm_query_batched` 两个子 LM 工具。参数包括 `max_iters=20`、`max_llm_calls=50`、`max_output_chars=10_000`、`tools`、`sub_lm`、`interpreter_factory` 等，详见 [RLM：用代码探索长上下文](rlm.md)。
- `dspy.Flex`：基线是单次 `Predict`（给了工具时基线为 `RLM`），其实现源码作为可优化参数，由优化器改写整个模块分解。详见 [Flex：可优化的模块代码](flex.md)。
- `dspy.KNN` 是检索辅助模块，不属于生成类策略，检索器接入方式见检索器相关章节。

## 同一签名，不同策略

模块只提供执行策略，不改变签名的字段与指令。下面三份代码共用同一个 `HaikuBot` 签名，仅切换外层模块：

```py
class HaikuBot(dspy.Signature):
    """Write a classical haiku given the provided inputs."""

    location: str = dspy.InputField()
    mood: str = dspy.InputField()
    season: str = dspy.InputField()
    haiku: str = dspy.OutputField()


direct = dspy.Predict(HaikuBot)
reasoned = dspy.ChainOfThought(HaikuBot)

a = direct(location="Bodega Bay", mood="mysterious", season="autumn")
b = reasoned(location="Bodega Bay", mood="mysterious", season="autumn")
```

比较不同策略时，保持签名、演示样本与评测数据一致，只更换模块，才能把策略差异与提示词差异分开。如果每次换模块都要重写 docstring，说明指令里混入了控制流细节，这类内容应属于模块策略而不是签名。

## 适配器与生成参数配置

适配器负责把签名、字段与演示样本渲染为模型消息，并把响应解析回类型化字段。模块不在构造函数接受 `adapter` 参数；适配器通过以下方式指定：

- `dspy.configure(adapter=dspy.JSONAdapter())`：进程级默认。
- `with dspy.context(adapter=dspy.XMLAdapter()): ...`：作用域覆盖，对块内所有子模块生效。

未覆盖时默认使用 `XMLAdapter(use_native_function_calling=True)`。适配器种类、生命周期与解析流程见 [适配器与 LM 引擎](adapters.md)。

生成参数沿构造函数 `**config` 进入模块，调用时可用 `config=` 字典覆盖；LM 未设置温度且采样数大于 1 时，温度会被抬到 0.7 以保留随机性。

```py
qa = dspy.Predict("question -> answer", temperature=0.2, n=3)
result = qa(question="Which city is the oldest capital?", config={"temperature": 1.0})
```

## 返回值与预测容器

`dspy.Prediction(**fields)` 是模块输出的字段容器，同时支持属性访问与字典访问：

```py
result = predictor(question="...")
print(result.haiku)
print(result["haiku"])
```

- `Prediction.from_completions(list_or_dict, signature=None)`：从多份 LM 补全构造预测，`BestOfN`、`MultiChainComparison` 等多次采样的模块都使用它。
- `Prediction.completions`：多候选时为 `Completions` 对象，`pred.completions[i]` 返回第 i 份独立预测。
- `Prediction.get_lm_usage()` 与 `set_lm_usage(tokens_dict)`：在 `track_usage` 开启时记录 token 用量。

自定义模块如何在 `forward` 里组织多个子模块、分支与重试循环，见 [组合自己的模块](composing.md)；模块保存、加载与上下文切换的完整生命周期见 [保存、上下文与生产](production.md)。
