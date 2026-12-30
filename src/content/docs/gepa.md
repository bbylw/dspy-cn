## 用反思式提示词演化改进程序

GEPA 是 DSPy 的反思驱动指令优化器：它维护一批候选程序，在验证集上逐个评分，再由一个 LM「反思」步骤依据指标给出的逐条自然语言反馈提出指令修改。与 COPRO、MIPROv2 区分开的是 Pareto 前沿采样与反思式提案机制；让反馈通道成立的指标契约是 `dspy.Prediction(score, feedback)`。GEPA 对应的论文是 [GEPA: Reflective Prompt Evolution Can Outperform Reinforcement Learning](https://arxiv.org/abs/2507.19457)，优化引擎由 `gepa` 包提供，见 [https://github.com/gepa-ai/gepa](https://github.com/gepa-ai/gepa)。

- 反思负责提案，不负责评分：`reflection_lm` 读取低分轨迹并改写指令，评分走程序自身配置的模型。
- 候选在逐样本 Pareto 前沿上被采样变异，最终按聚合分选出胜出程序。
- 指标返回 `Prediction(score, feedback)`，反馈文本原样进入反思提示；纯 float 指标也能跑，但提案只能看到通用分数评语。
- 预算三选一：`auto` 预设档位、`max_full_evals` 全量遍历次数、`max_metric_calls` 指标调用硬上限。

## 指标必须返回 Prediction(score, feedback)

GEPA 直接读取指标的 `feedback` 字段进入反思提示。只返回裸 float 的指标不会报错，但提案者只能看到形如「This trajectory got a score of {n}.」的通用说明，具体失败模式到不了反思环节。

指标按下面的形状实现：

```python
def metric(
    gold: dspy.Example,
    pred: dspy.Prediction,
    trace=None,
    pred_name=None,
    pred_trace=None,
):
    ...
```

返回 `dspy.Prediction(score=..., feedback=...)`：

```python
def haiku_score_gepa(example, prediction, trace=None, pred_name=None, pred_trace=None):
    text = prediction.haiku.lower()
    if example.season.strip().lower() in text:
        return dspy.Prediction(
            score=0.0,
            feedback="Don't reference the input season verbatim."
        )
    return dspy.Prediction(score=1.0, feedback=None)
```

`feedback` 字符串原样进入反思提示；反馈为 `None` 时 GEPA 回填通用分数评语。标注数据里的记录备注、LLM 评审给出的失败原因，都可以通过这条通道传给指令改写环节。

GEPA 对每个待更新预测器调用指标两次：一次在模块层级（`pred_name=None`、`pred_trace=None`）取聚合分，一次带 `pred_name="my_predictor"` 与该预测器子轨迹 `pred_trace=[(predictor, inputs, outputs)]` 做单步评分。多数用户两次返回同一个模块级分数即可；两次分数不一致时，`warn_on_score_mismatch=True`（默认）会记录告警。

## 构造 GEPA：参数速查

`dspy.GEPA` 构造器关键字参数如下，指标与预算之外的项按需开启：

| 参数 | 默认值 | 含义 |
| --- | --- | --- |
| `metric` | 无 | 反馈形状的指标函数 |
| `auto` | `None` | 预算预设：`light` / `medium` / `heavy` |
| `max_full_evals` | `None` | 遍历 trainset 加 valset 的全量次数 |
| `max_metric_calls` | `None` | 指标调用次数硬上限 |
| `reflection_minibatch_size` | `3` | 每次变异展示给反思 LM 的低分样本数 |
| `candidate_selection_strategy` | `"pareto"` | 候选采样策略，`"current_best"` 关闭 Pareto 采样退化为贪心局部搜索 |
| `reflection_lm` | `None` | 反思与指令改写所用 LM；与 `instruction_proposer` 至少提供一个（构造期断言），通常显式传更强模型 |
| `skip_perfect_score` | `True` | 达到 `perfect_score` 的样本退出反思小批量 |
| `add_format_failure_as_feedback` | `False` | 是否把格式失败计入反馈 |
| `instruction_proposer` | `None` | 自定义指令提案器，实现 `ProposalFn` 协议 |
| `code_proposer` | `None` | `dspy.Flex` 代码组件的自定义代码提案器 |
| `component_selector` | `"round_robin"` | 每轮更新哪个预测器：`"round_robin"`、`"all"` 或自定义选择器 |
| `use_merge` | `True` | 是否合并各自胜出的候选指令 |
| `max_merge_invocations` | `5` | 合并尝试总次数上限，`None` 关闭合并 |
| `num_threads` | `None` | 评估批次内指标调用的并行线程数 |
| `timeout` | `120` | 单样本超时秒数，超时样本可能被二次启动；`0` 表示每条样本只启动一次 |
| `failure_score` | `0.0` | 指标抛错时赋分 |
| `perfect_score` | `1.0` | 满分阈值，供 `skip_perfect_score` 使用 |
| `log_dir` | `None` | 逐轮日志与候选程序落盘目录，同目录可续跑 |
| `track_stats` | `False` | 是否在结果中保留全部候选与逐样本分数 |
| `use_wandb` / `use_mlflow` | `False` | 是否接入 Weights & Biases 或 MLflow 记录搜索进度 |
| `track_best_outputs` | `False` | 是否跟踪验证集上的最佳输出，需开启 `track_stats` |
| `warn_on_score_mismatch` | `True` | 模块级与预测器级分数不一致时告警 |
| `seed` | `0` | 可复现性随机种子 |

预算三选一：`auto`、`max_full_evals`、`max_metric_calls` 中恰好设置一个，构造期即断言校验。反思 LM 与自定义指令提案器至少提供一个。

## 预算：auto 档位与三种预算单位

`auto` 预设映射到候选数 `num_candidates = 6 / 12 / 18`（`light` / `medium` / `heavy`），指标调用预算由验证集规模推导，换算计入初始全量评估、引导阶段（每候选最多 5 次）、逐候选小批量评估与每 5 步一次的周期性全量评估。在 2 个预测器、100 条样本的任务上，三档大约对应 1330、1740、2045 次指标调用。

- `max_full_evals`：一次全量遍历为 trainset 与 valset 并集的一轮；内部按 `max_metric_calls = max_full_evals × (len(trainset) + len(valset))` 换算。
- `max_metric_calls`：指标调用原始硬上限，适合已测算单次成本、需要硬性美元上限的场景。

## 最小可运行优化例

```python
import dspy

reflection_lm = dspy.LM("openai/gpt-5.4")

optimizer = dspy.GEPA(
    metric=haiku_score_gepa,
    reflection_lm=reflection_lm,
    auto="light",
    num_threads=2,
)

optimized_haiku_bot = optimizer.compile(haiku_bot, trainset=train, valset=val)
optimized_haiku_bot.save("react_gpt_nano_haiku_optimized.json")
```

程序自身跑在配置给学生模型的 LM 上；反思调用走 `reflection_lm`。优化小模型时值得用更强模型做反思 LM：它推理与提示能力更好，而反思在整个优化过程中只被调用有限次数，成本占比可控。`num_threads` 按推理提供者的速率限制调整。

`compile(student, *, trainset, teacher=None, valset=None)` 返回一个新的 Module，胜出候选的指令写入各预测器的 `signature.instructions`；演示样本、回调与子模块保持学生原样。`teacher` 参数在当前 DSPy GEPA 中不受支持。

## trainset 与 valset 的分工

两个数据集承担不同职责：`trainset` 供给反思式指令更新，`valset` 跟踪 Pareto 分数并选择 `compile` 返回的程序。再保留一份最终测试集，在两个优化步骤都未接触过的样本上复核优化结果。

切分比例没有通用值：为泛化考虑，尽量把数据留在 `trainset`，`valset` 取仍能代表下游分布的最小样本。每个候选都要在验证样本上评分，不必要的大 `valset` 会在固定指标调用预算内压缩可探索的候选提示数量。

省略 `valset` 时 GEPA 复用 `trainset` 做选择。这对推理时搜索有用——目标是为手头样本找到最佳输出——但这是有意允许提示词拟合这些样本；关心未见过数据上的表现时，请传入独立验证集。

### 批量推理时搜索

GEPA 也可以作为批量推理时搜索策略使用：传入 `valset=trainset`、`track_stats=True`、`track_best_outputs=True`，再从编译后程序的 `detailed_results.best_outputs_valset` 取每个任务在批量内的最佳输出。此时 `detailed_results.val_aggregate_scores` 每个候选只有一个聚合验证分，而不是逐任务分数。

### Flex 代码组件

`dspy.Flex` 子模块在 GEPA 中走代码优化通道：种子候选除各预测器的指令文本外，还包含每个 Flex 子模块的当前 `module_src`；`code_proposer` 接收候选与反思数据集，以及各组件的任务描述（签名名、目标、输入输出字段）与上下文说明（可用工具与沙箱规则），返回整段替换的 Module 源码。没有 Flex 子模块的程序不会触发这条路径。

## 查看结果：detailed_results

`track_stats=True` 时，编译后程序的 `detailed_results` 携带完整审计轨迹，类型为 `DspyGEPAResult`：

| 字段 | 含义 |
| --- | --- |
| `candidates` | 历史上提出过的全部候选 Module |
| `parents` | 谱系：每个候选的父候选索引列表，种子为 `None` |
| `val_aggregate_scores` | 每个候选在验证集上的聚合分 |
| `val_subscores` | 逐候选、逐样本分数 |
| `per_val_instance_best_candidates` | 每个样本由哪些候选取得最佳分 |
| `discovery_eval_counts` | 每个候选出现前消耗的指标调用数 |
| `best_idx` | 胜出候选索引（属性） |
| `best_candidate` | `best_idx` 对应的 Module（属性），即 `compile` 返回的程序 |
| `total_metric_calls` | 全流程指标调用总数 |
| `num_full_val_evals` | 完成的全量验证评估次数 |
| `best_outputs_valset` | 批量推理搜索场景下各任务的最佳输出 |

调用 `.to_dict()` 可转换为 JSON 安全字典。借助 `discovery_eval_counts` 与逐样本分数，可以判断预算是被有效消耗在多样候选上，还是烧在近似重复的变体上。

## 成本估算与调优建议

- **两个角色两套预算**：反思 LM 调用稀疏，适合强模型；评估 LM 调用频繁，适合便宜模型。`medium` 预算在 2 预测器、100 样本任务上约 12 次变异，每次变异按小批量大小与组件数产生 1 到 3 次反思调用，即约 12 到 36 次反思 LM 调用；强模型做反思时，反思成本可能高于评估。
- **线程只加速评估批次**：`num_threads` 并行每个评估 pass 内的指标调用，变异循环本身是串行的；瓶颈在反思步骤时，增加线程没有收益。
- **聚焦失败样本**：`skip_perfect_score` 默认让满分样本退出反思小批量，提案只看到失败项；指标饱和在 1.0 以下时，下调 `perfect_score`。
- **合并候选**：两个候选各在不同样本上胜出时，合并提案会继承双方指令；每次合并消耗一次重新评估，`max_merge_invocations` 限制总量。
- **组件选择**：默认轮询切换更新预测器；预测器耦合紧密时用 `"all"` 一次更新全部；需要按历史遗憾定向更新热点预测器时，实现自定义选择器。
- **日志与追踪**：设置 `log_dir` 落盘逐轮候选、分数与提议指令，便于事后复盘反思 LM 的建议；`use_wandb` 或 `use_mlflow` 把每个候选的聚合分作为迭代步骤流式记录。

## 何时选 GEPA，何时选其他优化器

GEPA 适合反馈信号丰富、目标是演化提示词与指令的任务：指标能给出自然语言批评，程序由若干预测器组成，且希望在保留程序结构的前提下改进指令。演示样本选择类的需求可走 BootstrapFewShot 家族，两类旋钮需要同时转动时可与 `BetterTogether` 组合。各优化器的定位与选型对照见 [优化器选择](optimizers.md)；指标形状与 LLM 评审写法见 [指标与评估](metrics.md)。
