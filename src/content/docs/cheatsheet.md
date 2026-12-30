## DSPy 速查表

按主题汇总常用 API 的签名与最小可运行片段，类名、参数名与默认值以 3.5.1 源码为准。概念入门见 [概览](overview.md)，模型接入见 [安装与模型接入](installation.md)，适配器与引擎见 [适配器与 LM 引擎](adapters.md)，上线相关见 [保存、上下文与生产](production.md)。

## 配置与 LM

### 进程级配置与局部覆盖

`dspy.configure(**kwargs)` 合并到全局配置；`dspy.context(**kwargs)` 返回上下文管理器，退出后恢复。

```python
import dspy

lm = dspy.LM("openai/gpt-4o-mini")
dspy.configure(lm=lm, track_usage=True)

with dspy.context(lm=alt_lm):
    answer = qa(question="What is DSPy?")
```

### 构造 LM

`dspy.LM(model, model_type="auto", temperature=None, max_tokens=None, cache=True, num_retries=3, provider=None, engine="auto", **kwargs)`

```python
lm = dspy.LM("openai/gpt-4o-mini", model_type="auto", engine="auto", temperature=0.0, num_retries=3, cache=True)
```

`engine` 取值 `"auto"` / `"lm15"` / `"litellm"`；`model_type` 取值 `"auto"` / `"chat"` / `"responses"` / `"text"`，两者相互独立。

### 设置快照与落盘

```python
dspy.settings.save("settings.pkl", exclude_keys=["custom_key"])
settings = dspy.load_settings("settings.pkl", allow_pickle=True)
snapshot = dspy.settings.copy()  # 合并后的当前有效配置
```

### 关闭缓存

```python
lm = dspy.LM("openai/gpt-4o-mini", cache=False)
dspy.configure_cache(enable_disk_cache=False, enable_memory_cache=False)
```

## 签名

### 字符串签名

`dspy.Predict("context, question -> reasoning: str, answer: str")`，箭头左侧为输入，右侧为输出。

```python
predict = dspy.Predict("question -> answer")
pred = predict(question="What is the capital of Belgium?")
print(pred.answer)
```

### 类签名

继承 `dspy.Signature`，输入用 `InputField`，输出用 `OutputField`，文档字符串作为指令。

```python
class BasicQA(dspy.Signature):
    """Answer questions with short factoid answers."""

    question: str = dspy.InputField(desc="the question to answer")
    answer: str = dspy.OutputField(desc="often between 1 and 5 words")
```

### 约束与自定义类型字段

枚举约束用 `Literal`；多模态与结构化类型直接写在标注里。

```python
class Sentiment(dspy.Signature):
    """Classify the sentiment."""

    text: str = dspy.InputField()
    label: str = dspy.OutputField(desc="one of: positive, neutral, negative")
    reasoning: dspy.Reasoning = dspy.OutputField()
```

## 模块与组合

### 预测器与思维链

`dspy.Predict(signature, callbacks=None, **config)`；`dspy.ChainOfThought(signature, rationale_field_type=dspy.Reasoning, **config)`。

```python
qa = dspy.ChainOfThought("question -> answer", rationale_field_type=str)
pred = qa(question="How many apples does Sarah have?")
print(pred.reasoning, pred.answer)
```

需要纯文本推理字段时传 `rationale_field_type=str`；默认推理字段是 `dspy.Reasoning` 或 `None`。

### 多候选

`Predict` 的 `n` 个候选各自独立调用，结果从 `prediction.completions` 读取。

```python
predict = dspy.Predict("question -> answer", n=3)
pred = predict(question="1+1")
for completion in pred.completions:
    print(completion.answer)
```

### ReAct 与 RLM

`dspy.ReAct(signature, tools=[], max_iters=20)`；`dspy.RLM(signature, max_iters=20, max_llm_calls=50, tools=None, sub_lm=None, ...)`。

```python
react = dspy.ReAct(BasicQA, tools=[search_web], max_iters=20)
result = react(question="Sarah has 5 apples, she buys 7 more.")

rlm = dspy.RLM(BasicQA, tools=[search_web])
result = rlm(question="Sarah has 5 apples, she buys 7 more.")
```

### 聚合与比较

`dspy.KNN(k, trainset, vectorizer)` 从训练集取最近邻示例；`dspy.MultiChainComparison(signature, M=3, temperature=0.7, **config)` 汇总多次尝试；`dspy.majority(prediction_or_completions, normalize=..., field=None)` 投票取多数。

```python
winner = dspy.majority([pred1, pred2, pred3], field="answer")
```

### 重试择优与迭代修正

`dspy.BestOfN(module, N, reward_fn, threshold, fail_count=None)`；`dspy.Refine(module, N, reward_fn, threshold, fail_count=None)`。

```python
def one_word_answer(args, pred):
    return 1.0 if len(pred.answer) == 1 else 0.0

best_of_3 = dspy.BestOfN(module=qa, N=3, reward_fn=one_word_answer, threshold=1.0)
refine = dspy.Refine(module=qa, N=3, reward_fn=one_word_answer, threshold=1.0, fail_count=3)
```

`fail_count` 默认等于 `N`，即不做失败次数限制；遇到异常累计到该次数才抛出。

### 并行执行

`dspy.Parallel(num_threads=None, max_errors=None, timeout=120, straggler_limit=3, ...)`。

```python
parallel = dspy.Parallel(num_threads=2)
results = parallel([
    (predict, dspy.Example(question="1+1").with_inputs("question")),
    (predict, dspy.Example(question="2+2").with_inputs("question")),
])
```

### 自定义模块

继承 `dspy.Module`，在 `forward` 中组合子模块。

```python
class ExplainThenAnswer(dspy.Module):
    def __init__(self):
        super().__init__()
        self.qa = dspy.ChainOfThought("question -> answer")

    def forward(self, question):
        return self.qa(question=question)
```

## 工具与 ReAct

### 包装工具

`dspy.Tool(func, name=None, desc=None, args=None, arg_types=None, arg_desc=None)`，未传的参数从函数签名自动内省。

```python
def search_web(query: str) -> str:
    """Search the web for information."""
    return f"Search results for: {query}"

tool = dspy.Tool(search_web)
result = tool(query="Python programming")
```

### 工具函数化表示

```python
function_tool = tool.as_function_tool()  # lm15 FunctionTool，旧 format_as_litellm_function_call 已移除
```

## 适配器

### 内置适配器

| 适配器 | 标记格式 | 原生函数调用默认 |
|---|---|---|
| `dspy.XMLAdapter` | `<field>...</field>` | 显式构造时关闭 |
| `dspy.JSONAdapter` | JSON 对象 | 开启 |
| `dspy.ChatAdapter` | `[[ ## field_name ## ]]` | 关闭 |

未配置时默认 `XMLAdapter(use_native_function_calling=True)`。

### 指定适配器

```python
dspy.configure(adapter=dspy.JSONAdapter())

with dspy.context(adapter=dspy.XMLAdapter()):
    pred = qa(question="What is DSPy?")
```

严格测试或调用预算下，关闭 ChatAdapter / XMLAdapter 的解析失败回退：

```python
adapter = dspy.ChatAdapter(use_json_adapter_fallback=False)
```

## 数据与 Example

### 构造示例与读取预测

`dspy.Example(**fields)`，`example.with_inputs(*keys)` 标记哪些键是输入；`Prediction` 按字段名访问，多候选从 `completions` 读取。

```python
example = dspy.Example(question="What is the capital of Belgium?", answer="Brussels").with_inputs("question")
pred = predict(question="What is the capital of Belgium?")
print(pred.answer, pred.completions)
```

## 指标与评估

### 函数型指标

指标签名 `metric(example, pred, trace=None)`，返回数值或布尔值。

```python
def gsm8k_metric(example, pred, trace=None):
    gold = parse_integer_answer(str(example.answer))
    guess = parse_integer_answer(str(pred.answer))
    return int(gold == guess)
```

### LLM 评审

```python
class FactJudge(dspy.Signature):
    """Judge if the answer is factually correct based on the context."""

    context = dspy.InputField(desc="Context for the prediction")
    question = dspy.InputField(desc="Question to be answered")
    answer = dspy.InputField(desc="Answer for the question")
    factually_correct: bool = dspy.OutputField(desc="Is the answer factually correct?")

judge = dspy.ChainOfThought(FactJudge)

def factuality_metric(example, pred):
    factual = judge(context=example.context, question=example.question, answer=pred.answer)
    return factual.factually_correct
```

### 评估器

`dspy.Evaluate(devset, metric=None, num_threads=None, display_progress=False, display_table=False, ...)`。

```python
from dspy.evaluate import Evaluate

evaluate_program = Evaluate(devset=devset, metric=gsm8k_metric, num_threads=4, display_progress=True, display_table=5)
score = evaluate_program(program)
```

## 优化器

### 标签少样本

`dspy.LabeledFewShot(k=8)`。

```python
optimizer = dspy.LabeledFewShot(k=8)
compiled = optimizer.compile(student=program, trainset=trainset)
```

### 引导少样本

`dspy.BootstrapFewShot(metric=None, metric_threshold=None, teacher_settings=None, max_bootstrapped_demos=4, max_labeled_demos=16, max_rounds=1, max_errors=None)`。

```python
from dspy.teleprompt import BootstrapFewShot

optimizer = BootstrapFewShot(
    metric=gsm8k_metric, max_bootstrapped_demos=4, max_labeled_demos=16,
    max_rounds=1, max_errors=10, teacher_settings=dict(lm=teacher_lm),
)
compiled = optimizer.compile(student=program, trainset=trainset)
```

### 随机搜索

`dspy.BootstrapFewShotWithRandomSearch(metric, teacher_settings=None, max_bootstrapped_demos=4, max_labeled_demos=16, num_candidate_programs=16, num_threads=None, ...)`。

```python
from dspy.teleprompt import BootstrapFewShotWithRandomSearch

optimizer = BootstrapFewShotWithRandomSearch(metric=gsm8k_metric, max_bootstrapped_demos=2, num_candidate_programs=8, num_threads=4)
compiled = optimizer.compile(student=program, trainset=trainset, valset=devset)
```

### MIPROv2

`dspy.MIPROv2(metric, prompt_model=None, task_model=None, auto="light", num_candidates=None, num_threads=None, ...)`，`auto` 取值 `"light"` / `"medium"` / `"heavy"`。

```python
from dspy.teleprompt import MIPROv2

optimizer = MIPROv2(metric=gsm8k_metric, auto="light")
compiled = optimizer.compile(program.deepcopy(), trainset=trainset, max_bootstrapped_demos=3, max_labeled_demos=4)
```

### GEPA

`dspy.GEPA(metric=..., reflection_lm=..., auto="light")`，反思式提示词演化；指标须接受 `(gold, pred, trace, pred_name, pred_trace)` 并返回 `Prediction(score, feedback)`；`reflection_lm` 与 `instruction_proposer` 至少给一个；依赖 `gepa` 包，Python 3.15 及以上不默认安装。

```python
optimizer = dspy.GEPA(
    metric=gsm8k_gepa_metric,  # 五参数反馈型指标
    reflection_lm=dspy.LM("openai/gpt-5.4"),
    auto="light",
)
compiled = optimizer.compile(program.deepcopy(), trainset=trainset)
```

### SIMBA

`dspy.SIMBA(*, metric, bsize=32, num_candidates=6, max_steps=8, max_demos=4, ...)`；同类指令搜索还有 `dspy.COPRO(prompt_model=None, metric=None, breadth=10, depth=3, init_temperature=1.4, ...)`。

```python
simba = dspy.SIMBA(metric=gsm8k_metric, max_steps=12, max_demos=10)
compiled = simba.compile(student=program, trainset=trainset)
```

### KNN 少样本

`dspy.KNNFewShot(k, trainset, vectorizer, **few_shot_bootstrap_args)`。

```python
from dspy.teleprompt import KNNFewShot
from sentence_transformers import SentenceTransformer

vectorizer = dspy.Embedder(SentenceTransformer("all-MiniLM-L6-v2").encode)
optimizer = KNNFewShot(k=3, trainset=trainset, vectorizer=vectorizer)
compiled = optimizer.compile(student=dspy.ChainOfThought("question -> answer"))
```

### 集成投票

`dspy.Ensemble(*, reduce_fn=None, size=None, deterministic=False)`，常用 `dspy.majority` 作为 `reduce_fn`。

```python
ensemble = dspy.Ensemble(reduce_fn=dspy.majority)
compiled = ensemble.compile([candidate_a, candidate_b, candidate_c])
```

### 微调

`dspy.BootstrapFinetune(metric=None, multitask=True, train_kwargs=None, adapter=None, exclude_demos=False, ...)`。

```python
teacher = program
student = teacher.deepcopy()
student.set_lm(dspy.LM(model_to_finetune, provider=finetuning_provider))

finetune_optimizer = dspy.BootstrapFinetune(metric=gsm8k_metric, train_kwargs=provider_train_kwargs)
finetuned = finetune_optimizer.compile(student, teacher=teacher, trainset=trainset)
```

`train_kwargs` 与 `adapter` 可按 LM 分组；训练选项属于优化器，不属于 `compile()`。

### 已弃用的优化器

`BootstrapFewShotWithOptuna` 已标记弃用，计划 4.0 移除：纯示例搜索改用 `BootstrapFewShotWithRandomSearch`，Optuna 支撑的指令与示例集调参改用 `MIPROv2`。

## 保存加载与状态

### 保存

`Module.save(path, save_program=False, modules_to_serialize=None)`。

```python
compiled.save("v1.json")                       # 状态快照 JSON
compiled.save("v1.pkl")                        # 状态快照 PKL
compiled.save("program/", save_program=True)   # 整程序目录：program.pkl + metadata.json
```

### 加载

状态快照先实例化再套入；整程序目录用 `dspy.load`。

```python
fresh = MyProgram()
fresh.load("v1.json")
served = dspy.load("program/", allow_pickle=True)
```

### 安全开关

| 参数 | 默认 | 含义 |
|---|---|---|
| `allow_pickle` | `False` | 加载 PKL 状态或整程序目录前必须显式置 `True` |
| `allow_unsafe_lm_state` | `False` | 置 `True` 才保留 `api_base`、`base_url`、`model_list` |

API 密钥永不序列化，加载后重新配置凭证。完整流程见 [保存、上下文与生产](production.md)。

## 流式与异步

### 流式输出

`dspy.streamify(program, stream_listeners=[...])`，监听器用 `dspy.streaming.StreamListener(signature_field_name=...)`。

```python
import asyncio

stream_predict = dspy.streamify(
    predict,
    stream_listeners=[dspy.streaming.StreamListener(signature_field_name="answer")],
)

async def read_output():
    async for chunk in stream_predict(question="Why did a chicken cross the kitchen?"):
        print(chunk)

asyncio.run(read_output())
```

### 异步包装与异步入口

`dspy.asyncify(program)` 把同步模块包装成可 `await`；模块异步入口是 `acall`。

```python
module = dspy.ChainOfThought("question -> answer")

# asyncify 包装后的同步模块可直接 await
async_program = dspy.asyncify(module)
await async_program(question="What is DSPy?")

# 模块原生异步入口
pred = await module.acall(question="What is DSPy?")
```

## 观测与排查

### 用量统计

```python
dspy.configure(track_usage=True)
result = qa(question="What is 2+2?")
print(result.get_lm_usage())
```

### 查看调用历史

`dspy.inspect_history(n=1, file=None)` 查看全局历史；`lm.inspect_history(n=1, file=None)` 查看单个 LM 的历史。

```python
dspy.inspect_history(n=1)
```

### 重试与异常

`dspy.LM(..., num_retries=3)` 控制额外尝试次数；应用层捕获 `dspy.LMError` 及其子类。

```python
import logging

logging.getLogger("dspy").setLevel(logging.DEBUG)

try:
    pred = qa(question="...")
except dspy.LMAuthError:
    # 凭证或端点问题
    ...
except dspy.ContextWindowExceededError:
    # 减少示例数量或检索段落，或调大 max_tokens
    ...
```

### 缓存目录

本地缓存目录取环境变量 `DSPY_CACHEDIR`，未设置时为 `~/.dspy_cache`；磁盘缓存上限由 `DSPY_CACHE_LIMIT`（字节，默认 30 GB）控制。只读文件系统环境关闭磁盘缓存，或把目录指到可写位置。

### 检索器接入

```python
colbert = dspy.ColBERTv2(url="http://20.102.90.50:2017/wiki17_abstracts")
dspy.configure(rm=colbert)

retriever = dspy.Retrieve(k=3)
passages = retriever(query="When was the first FIFA World Cup held?").passages
```

### 嵌入器

`dspy.Embedder(model, batch_size=200, caching=True, callbacks=None, **kwargs)`，`model` 可为模型字符串或可调用对象。

```python
embedder = dspy.Embedder(SentenceTransformer("all-MiniLM-L6-v2").encode, batch_size=64)
```
