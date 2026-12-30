## 指标把预测变成可追逐的分数

指标（metric）是把一次预测变成数字的函数，优化器（optimizer）沿这个数字改进程序；`dspy.Evaluate` 是在数据集上并行跑指标的运行框架。指标回答的是「这次预测好不好」，而不是「输出结构是否合法」——结构检查由签名处理，指标聚焦任务目标：位置是否被唤起、结论是否正确、代理是否完成要求。

- 指标是鸭子类型的可调用对象，没有基类要继承，也没有注册装饰器。
- 返回值可以是 `bool`、`float` 或 `dspy.Prediction(score, feedback)`，三种形状聚合方式不同。
- 规则型指标覆盖精确匹配、token F1、检索命中；规则判不准的任务用 LLM 评审模块。
- `dspy.Evaluate` 产出 `EvaluationResult`，含聚合分 `score` 与逐条结果 `results`。

### 指标函数的调用契约

优化器面向的完整签名是：

```python
metric(gold, pred, trace=None, pred_name=None, pred_trace=None)
```

- `gold`：标注好的 `dspy.Example`。
- `pred`：程序产出的 `dspy.Prediction`。
- `trace`：覆盖整次执行的 `(predictor, inputs, outputs)` 三元组列表，优化器希望指标看到程序如何得到答案时填入。
- `pred_name`、`pred_trace`：把同一视图收窄到单个预测器；GEPA 做多预测器评分时使用这两个参数。

多数指标只声明 `(gold, pred)`，其余参数靠 Python 默认值由优化器无害传入；额外参数排在尾部默认位置，今天按 `(gold, pred)` 写的指标，在未来优化器需要更多上下文时仍然可用。契约不做强制校验：返回类型错误的可调用对象会在评估期失败，而不是注册期失败。

### 三种返回形状

`Evaluate` 对不同返回值分别聚合：

| 返回形状 | 聚合方式 | 备注 |
| --- | --- | --- |
| `bool` | 汇总为 True 占比百分比 | 最简洁的通过 / 失败信号 |
| `float` | 取均值，分数约定落在 `0.0` 到 `1.0`，越高越好 | 连续分数便于优化器比较候选 |
| `dspy.Prediction(score, feedback)` | `score` 按 float 取均值；`feedback` 仅由 GEPA 读取 | `feedback` 可选，纯分数返回 `Prediction(score=...)` 也合法 |

`feedback` 通道服务于 GEPA 的反思循环，不进入 `Evaluate` 的分数聚合：「这次预测有多好」与「一条有用的批评是什么」是两个信号，没有优化器监听时省略 `feedback` 不付成本。

### 用 trace 区分评估模式与优化模式

同一个指标可以在评估时返回连续分、在优化时返回干净的通过 / 失败信号。`trace` 参数告知指标当前处于哪种模式：`trace is None` 为评估期，返回原始连续分；`trace is not None` 为优化期，返回阈值二值化结果。内置的 `SemanticF1` 与 `CompleteAndGrounded` 都遵循这一模式，不必为两种场景写两个函数。

## 规则型指标：内置字符串与 token 指标

内置规则指标位于 `dspy/evaluate/metrics.py`，经 `dspy.evaluate` 命名空间导出。

### 文本归一化

`dspy.evaluate.normalize_text(s: str) -> str`：NFD Unicode 归一化、转小写、去除英文冠词 `a` / `an` / `the`、剥离标点、折叠空白。所有字符串比较指标在预测与参考两侧都走同一归一化，保证 token 级 F1 与精确匹配在相同输入上运行。

### 精确匹配与答案匹配

- `dspy.evaluate.EM(prediction, answers_list) -> bool`：两侧归一化后做精确匹配，`answers_list` 中任一参考命中即返回 True；`answers_list` 不是列表时抛出异常。这是最小的指标原语，适合作为自定义包装器的构件。
- `dspy.evaluate.answer_exact_match(example, pred, trace=None, frac=1.0) -> bool`：指标形状的包装器，读取 `pred.answer` 与 `example.answer`，两侧归一化后，`frac >= 1.0` 走 `EM`，`frac < 1.0` 走 F1 阈值匹配；`example.answer` 既可以是单个字符串，也可以是可接受参考列表。
- `dspy.evaluate.answer_passage_match(example, pred, trace=None) -> bool`：检索评估，`pred.context` 中任一段落包含 `example.answer` 中任一参考即命中；段落使用保留更多文本的 DPR 风格归一化，答案仍走 `normalize_text`。

`F1` 与 `HotPotF1` 是 token 级评分器，主要供 `answer_exact_match` 内部调用，很少直接使用：`F1` 在归一化字符串上做 token 级 F1，跨参考取最大值；`HotPotF1` 额外加入 HotPotQA 专用规则，任一侧归一化为 `yes` / `no` / `noanswer` 且两侧不一致时返回 `0`。

### 规则型指标示例

```python
def haiku_score(example, prediction) -> float:
    """Penalize verbatim use of the input season string."""
    text = prediction.haiku.lower()
    if example.season.strip().lower() in text:
        return 0.0
    return 1.0
```

规则型指标适合可验证性质：行数、音节数、约束字段、答案命中、检索段落是否覆盖参考答案。需要语义判断时再引入 LLM 评审。

## 标注数据与 train / dev / test 切分

每条记录先构造为 `dspy.Example`，再用 `.with_inputs(...)` 标明哪些字段在调用时传给程序，其余字段留给指标。

```python
import json

examples = []
with open("haiku_examples.jsonl") as f:
    for line in f:
        row = json.loads(line)
        examples.append(
            dspy.Example(
                location=row["location"],
                season=row["season"],
                mood=row["mood"],
            ).with_inputs("location", "season", "mood")
        )

n = len(examples)
train_end = int(n * 0.75)
val_end = int(n * 0.875)
train, val, test = examples[:train_end], examples[train_end:val_end], examples[val_end:]
```

问答数据集的典型形状是每行携带 `(question, answer)`：调用 `.with_inputs("question")`，DSPy 只把问题传给程序，`answer` 保留给指标。程序调用时通过 `example.inputs()` 取得输入字段。

切分上保留一份最终测试集，使优化后的程序在两个优化步骤都未接触过的样本上评估；验证集用于跟踪评分与候选选择，规模只需足够代表下游分布即可。

## LLM 评审：内置评审模块与通用写法

规则判不准正确性时，用另一个通常更强的模型评审。内置评审器是 `dspy.Module` 子类，可被检查、追踪，也可以像普通 DSPy 程序一样被优化；它们位于 `dspy/evaluate/auto_evaluation.py`。

### SemanticF1

`dspy.evaluate.SemanticF1(threshold=0.66, decompositional=False)`：在 `SemanticRecallPrecision`（或分解变体）上跑 `ChainOfThought`，让 LM 对 `example.response` 与 `pred.response` 给出 precision 与 recall，再计算 F1。评估期返回 `Prediction(score=f1)`，优化期返回 `Prediction(score=(f1 >= threshold))`，同一实例服务两种模式。

### CompleteAndGrounded

`dspy.evaluate.CompleteAndGrounded(threshold=0.66)`：跑两次 `ChainOfThought`，一次判完整性（`pred.response` 是否覆盖 `example.response`），一次判 groundedness（`pred.response` 是否被 `pred.context` 支持），返回 `Prediction(score=f1_score(groundedness, completeness))`，阈值二值化规则与 `SemanticF1` 相同，面向检索增强程序设计。

### 通用 LLM 评审写法

自己写评审器时，先写一个 `dspy.Signature`，输出包含 `score: float`（可选 `feedback: str`）；再包成 `dspy.Module`，`forward(example, pred, trace=None)` 调用评审预测器并返回 `Prediction(score, feedback)`。需要评估 / 优化双模式时，用 `trace is None` 切换。两个内置评审器都是这一形状上约二十行的模块。

## dspy.Evaluate 运行评估

`dspy.Evaluate` 是关键字-only 构造器：

```python
dspy.Evaluate(
    *,
    devset,
    metric=None,
    num_threads=None,
    display_progress=False,
    display_table=False,
    max_errors=None,
    provide_traceback=None,
    failure_score=0.0,
    timeout=120,
    straggler_limit=3,
    save_as_csv=None,
    save_as_json=None,
)
```

| 参数 | 含义 |
| --- | --- |
| `devset` | 评估数据集，`dspy.Example` 列表 |
| `metric` | 指标函数，也可以在调用时再传入 |
| `num_threads` | 并行线程数 |
| `display_progress` | 是否显示进度条 |
| `display_table` | `True` 显示整张表，传整数截断到指定行数，`False` 不显示 |
| `max_errors` | 容忍的失败次数上限，`None` 继承 `dspy.settings.max_errors` |
| `provide_traceback` | 失败时是否给出回溯 |
| `failure_score` | 指标抛错或返回 `None` 时替代的分数，默认 `0.0` |
| `timeout` | 单样本迟滞超时秒数，默认 `120`；`0` 关闭迟滞样本重提 |
| `straggler_limit` | 剩余样本少于该数量时才考虑迟滞重提，默认 `3` |
| `save_as_csv` / `save_as_json` | 逐条结果落盘路径 |

调用 `Evaluate(program, metric=None, devset=None, ...)` 返回 `dspy.evaluate.EvaluationResult`：`.score` 是聚合分（bool 返回取 True 占比，float 与 `Prediction.score` 取均值），`.results` 是 `(example, prediction, score)` 三元组列表。

```python
evaluate = dspy.Evaluate(devset=val, metric=haiku_score)
baseline_score = evaluate(haiku_bot)
print(baseline_score.score)
```

失败处理上，指标抛错或返回 `None` 时，`Evaluate` 用 `failure_score` 替代该样本并继续，避免一条坏样本丢掉其余九百九十九条的分数；`max_errors` 限制框架可容忍的失败总数。并行执行复用 `dspy.Parallel` 与 `Module.batch` 共用的 `ParallelExecutor`，`dspy.context(lm=...)` 这类覆盖会在每个 worker 内重新应用。

已移除的 `return_outputs` 构造参数在传入时直接抛出 `ValueError` 并附带迁移说明；所有逐条结果始终位于 `EvaluationResult.results`。

## 指标设计原则与常见坑

- **结构检查交给签名**：字段是否填好、JSON 是否可解析由签名与适配器处理，指标只判任务目标，避免重复做格式校验。
- **分数要可优化**：优化器追逐的是可比较的数值；二值信号过粗会让搜索缺乏梯度，纯连续分又可能在优化期给出模糊目标，按任务在两种模式间切换。
- **避免过拟合验证集**：指标不要编码验证集特有的偶然特征；最终测试集不参与优化，用于复核泛化。
- **与优化器目标一致**：指标奖励的行为应当正是上线时想要的行为；规则与 LLM 评审混用时，确认两者的判定口径不互相矛盾。
- **评审器保持 Module 形态**：自由函数包裹 `dspy.Predict` 会丢失 Module 自带的追踪与历史，评审器建议按通用评审写法组织。
- **反馈只在需要时写**：纯评估场景返回 float 即可；接入 GEPA 时再返回 `Prediction(score, feedback)`，反馈内容与优化器读取方式见 [GEPA 优化](gepa.md)。
