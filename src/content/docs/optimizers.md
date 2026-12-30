## 优化器解决什么问题

程序能跑、指标已写好之后，剩下的问题是：怎样在训练数据上自动找到更好的提示词、示例乃至模型权重。DSPy 把这类组件称为优化器（teleprompter），它们在编译阶段对一个学生程序（student）做搜索，返回一个新的编译后程序。

所有优化器调整的旋钮只有三类：

- **指令（instructions）**：每个预测器签名上的自然语言任务说明。
- **示例（demos）**：每次调用时附在预测器上下文里的演示轨迹。
- **权重（weights）**：LM 本身的模型参数，只有可微调的模型才存在这一类旋钮。

选优化器首先看瓶颈落在哪一类旋钮上，其次看指标形态、预算与训练数据量。DSPy 不会自动替你选择优化器；各优化器上的 `auto` 档位只控制自身预算，不决定用哪个优化器。

## 选择决策表

| 现状判断 | 推荐优化器 | 主要旋钮 |
|---|---|---|
| 刚起步，不确定提示词还是示例在起作用 | `BootstrapFewShot` | 示例 |
| 多次 bootstrap 得到的示例质量不稳定 | `BootstrapFewShotWithRandomSearch` | 示例 |
| 训练集很大，不同输入需要不同示例 | `KNNFewShot` | 示例（推理期检索） |
| 指令措辞明显不对，示例已经够用 | `COPRO` 或 `GEPA` | 指令 |
| 指令和示例都弱，且预算充足 | `MIPROv2` 或 `GEPA` | 指令 + 示例 |
| 失败案例有可命名的共性模式 | `SIMBA` 或 `InferRules` | 规则/示例 |
| 纯提示词优化已到瓶颈，模型可微调 | `BootstrapFinetune` | 权重 |
| 想把提示词优化与微调串成序列 | `BetterTogether` | 指令 + 权重 |
| 已有多个各自可用的程序要合并投票 | `Ensemble` | 不搜索，只组合 |
| Agent 或工具使用类任务 | `GEPA` | 指令 + 反馈 |

| 优化器 | 调指令 | 调示例 | 调权重 | 指标形态 | 成本量级 |
|---|---|---|---|---|---|
| `LabeledFewShot` | 否 | 是 | 否 | 不需要指标 | 零 LM 调用 |
| `BootstrapFewShot` | 否 | 是 | 否 | 数值或布尔均可 | 低，一轮教师滚动 |
| `BootstrapFewShotWithRandomSearch` | 否 | 是 | 否 | 数值或布尔均可 | 中，N 个候选逐一评估 |
| `KNNFewShot` | 否 | 是 | 否 | 随 bootstrap 参数 | 低，但每次推理都有检索开销 |
| `InferRules` | 追加规则文本 | 是 | 否 | 数值或布尔均可 | 中 |
| `COPRO` | 是 | 否 | 否 | 标量分数 | 中 |
| `GEPA` | 是 | 否 | 否 | `Prediction(score, feedback)` | 中到高 |
| `MIPROv2` | 是 | 是 | 否 | 数值或布尔均可 | 高 |
| `SIMBA` | 是（规则补丁） | 是 | 否 | 标量分数 | 中 |
| `BootstrapFinetune` | 否 | 产生训练轨迹 | 是 | 数值或布尔均可 | 高，含训练算力 |
| `BetterTogether` | 按序列组合 | 按序列组合 | 按序列组合 | 随内部优化器 | 最高 |

## 编译流程与产物

所有优化器共用同一套编译接口：

```python
compiled = optimizer.compile(student, trainset=trainset, valset=valset)
```

几个在选优化器之前必须知道的行为：

- **编译不修改原程序**：`compile()` 第一步对学生做 `reset_copy()`（深拷贝并清掉继承的 `_compiled` 标记），返回的是拷贝；传入的原程序保持原样，可以用不同优化器、数据集或预算反复编译做对比。
- **已编译子模块会被跳过**：编译成功后返回模块上标记 `_compiled = True`。把编译后的模块嵌进更大的程序，再对外层跑第二个优化器时，`named_parameters()` 会跳过内层已编译模块，其预测器保留第一个优化器留下的状态。这正是「先优化内层，嵌入外层，再优化外层」的基础。
- **指标签名因优化器而异**：多数优化器读每个样本的数值分数，裸浮点或布尔即可；`GEPA` 额外读取每条指标返回里的 `feedback` 文本，把自然语言批评带进下一轮提案。指标形态与优化器不匹配是最常见的配置错误。
- **产物在预测器上**：编译后程序的每个预测器携带自己的 `demos` 列表与 `signature.instructions`；优化器对象本身用完即可丢弃，程序行为已编码在预测器里。
- **部分优化器附带结果集**：`GEPA` 在 `track_stats=True` 时把 Pareto 前沿等信息挂在编译后程序的 `detailed_results` 上；`BootstrapFewShotWithRandomSearch` 把完整候选列表挂在 `best_program.candidate_programs` 上，每项含 `score`、`subscores`、`seed`、`program`。
- **编译一次，多次推理**：`.compile()` 本身昂贵，`GEPA`、`MIPROv2` 单次运行可能产生大量 LM 调用；产物可用 `program.save(path)` 保存，推理阶段成本很低。经济模型成立的前提是每个程序版本只编译一次、服务多次，保存与加载细节见 [production.md](production.md)。

## 无 LM 调用的基线：`LabeledFewShot`

`dspy.LabeledFewShot(k=16)` 是诚实的起点基线：编译阶段没有任何 LM 调用，从训练集抽样至多 `k` 条示例挂到每个预测器上。

- `compile(student, *, trainset, sample=True)`：`sample=True` 时用固定随机种子抽样，`sample=False` 时取前 `k` 条。
- 如果 `LabeledFewShot(k=16)` 已经达到目标指标，更重的优化就是白费功夫；它的结果也常被 `BootstrapFewShot` 作为教师端的初始示例。

## 示例引导：BootstrapFewShot 家族

这一族的共同机制是收集或抽样演示轨迹，写入各预测器的 `demos` 列表；区别只在示例怎么选。

### `BootstrapFewShot`

```python
dspy.BootstrapFewShot(
    metric=None,
    metric_threshold=None,
    teacher_settings=None,
    max_bootstrapped_demos=4,
    max_labeled_demos=16,
    max_rounds=1,
    max_errors=None,
)
```

编译流程：

1. **初始化教师**：未传 `teacher=` 时，教师是学生的深拷贝；教师未编译且 `max_labeled_demos > 0` 时，先给它套一层 `LabeledFewShot`，让它有示例可 bootstrap。
2. **遍历训练集**：每个样本至多尝试 `max_rounds` 轮；每轮先把当前样本从所有预测器的示例里剔除，再以 `rollout_id` 递增、`temperature=1.0` 复制 LM 重新采样，绕过缓存。
3. **指标打分**：调用 `metric(example, prediction, trace)`；返回真值（或在设置 `metric_threshold` 时数值达到阈值）即视为通过。教师或指标抛错会累加错误计数，超过 `max_errors` 才抛出。
4. **从通过轨迹提取示例**：轨迹里每次预测器调用都生成一条 `augmented=True` 的 `dspy.Example`，挂到对应预测器名下。
5. **分配示例**：每个预测器前 `max_bootstrapped_demos` 个槽位放校验通过的轨迹示例，剩余槽位到 `max_labeled_demos` 为止从训练集原始标注样本里补足。原始标注示例作为压舱物，对冲 bootstrap 过拟合。

`metric_threshold` 是浮点指标的通过下限；不设时指标返回值按布尔解释。`teacher_settings` 是一个字典，在教师调用期间合并到 `dspy.settings`，适用于教师需要不同 LM 或适配器的场景。

### `BootstrapFewShotWithRandomSearch`（别名 `BootstrapRS`）

```python
dspy.BootstrapFewShotWithRandomSearch(
    metric,
    teacher_settings=None,
    max_bootstrapped_demos=4,
    max_labeled_demos=16,
    max_rounds=1,
    num_candidate_programs=16,
    num_threads=None,
    max_errors=None,
    stop_at_score=None,
    metric_threshold=None,
)
```

内部把 `BootstrapFewShot` 跑 `num_candidate_programs` 次，每次随机种子不同，在 `valset` 上评估后返回最高分候选。三个种子是固定基线：`seed=-3` 零示例，`seed=-2` 仅 `LabeledFewShot`，`seed=-1` 未打乱训练集的 bootstrap；其余种子打乱训练集并变化 bootstrap 示例数量。`stop_at_score` 在某个候选达到目标分数时提前停止；`num_threads` 只并行候选评估，不并行 bootstrap 步骤。`valset` 缺省时回退到训练集。

### `KNNFewShot`

```python
dspy.KNNFewShot(k, trainset, vectorizer, **bootstrap_kwargs)
```

示例在**推理期**而非编译期选择：构造时用 `vectorizer`（一个 `dspy.Embedder`）把训练集嵌入并缓存；每次前向调用先嵌入新输入，检索最近的 `k` 条样本，在这 `k` 条上临时跑一遍 bootstrap 再执行程序。当任何单一示例集合都无法覆盖输入分布时值得引入；代价是每次推理都要付一次微型编译开销。更换训练集需要重新构造优化器。

### `InferRules`

```python
dspy.InferRules(num_candidates=10, num_rules=10, num_threads=None, teacher_settings=None, **bootstrap_kwargs)
```

在 `BootstrapFewShot` 之上叠加规则抽取：bootstrap 完成后，让教师 LM 阅读示例并归纳 `num_rules` 条自然语言规则，追加到各预测器签名的指令里。规则对人可见、可改，可以读完再决定保留哪些，适合需要把模式显式写出来的任务。`valset` 缺省时从训练集切出后半部分作为验证集。

## 指令优化：COPRO、GEPA

### `COPRO`

```python
dspy.COPRO(prompt_model=None, metric=None, breadth=10, depth=3, init_temperature=1.4, track_stats=False)
```

广度优先的指令提案器：在 `depth` 个层级上，每层用 `prompt_model` 为每个预测器生成 `breadth` 条候选指令，在训练集上打分后保留最优。LM 成本大致为 `breadth × depth × 预测器数量`。实现轻量，适合示例已经够用、只需修措辞的场景。

### `GEPA`

```python
dspy.GEPA(
    metric,
    *,
    auto=None,
    max_full_evals=None,
    max_metric_calls=None,
    reflection_minibatch_size=3,
    candidate_selection_strategy="pareto",
    reflection_lm=None,
    skip_perfect_score=True,
    instruction_proposer=None,
    code_proposer=None,
    component_selector="round_robin",
    use_merge=True,
    max_merge_invocations=5,
    num_threads=None,
    timeout=120,
    failure_score=0.0,
    perfect_score=1.0,
)
```

反思驱动的演化式指令搜索：维护一组候选程序，在训练集上打分，读取每条预测器的 `feedback`，再由反思 LM 据此提案指令修改，最终从 Pareto 前沿返回最佳候选。指标必须接受五个参数 `(gold, pred, trace, pred_name, pred_trace)` 并返回 `dspy.Prediction(score, feedback)`，`feedback` 文本会原样进入反思提示；裸浮点指标也能跑，但提案只能看到泛化的分数描述。`reflection_lm` 与 `instruction_proposer` 至少要提供一个，否则构造时就断言失败。

GEPA 同时是唯一会按类型识别 `dspy.Flex` 子模块并改写其代码的优化器，详见 [flex.md](flex.md)；完整的预算档位、Pareto 采样与合并机制见 [gepa.md](gepa.md)。

## 指令与示例联合搜索：MIPROv2、SIMBA

### `MIPROv2`

```python
dspy.MIPROv2(
    metric,
    prompt_model=None,
    task_model=None,
    teacher_settings=None,
    max_bootstrapped_demos=4,
    max_labeled_demos=4,
    auto="light",
    num_candidates=None,
    num_threads=None,
    max_errors=None,
    seed=9,
    init_temperature=1.0,
    verbose=False,
    track_stats=True,
    log_dir=None,
    metric_threshold=None,
)
```

在指令与示例的联合空间上做贝叶斯式搜索：`prompt_model`（通常用更强的 LM）提指令候选，`task_model`（学生自身）跑程序。`auto` 取值 `"light"`、`"medium"`、`"heavy"`，同时控制提案与评估预算；`num_candidates` 可直接覆盖候选数量。`compile()` 还接受 `minibatch`、`minibatch_size`、`minibatch_full_eval_steps`、`program_aware_proposer`、`data_aware_proposer`、`view_data_batch_size`、`tip_aware_proposer`、`fewshot_aware_proposer` 等搜索开关。指令和示例都需要一起调时，这是常用的强基线。

### `SIMBA`

```python
dspy.SIMBA(
    *,
    metric,
    bsize=32,
    num_candidates=6,
    max_steps=8,
    max_demos=4,
    prompt_model=None,
    teacher_settings=None,
    demo_input_field_maxlen=100_000,
    num_threads=None,
    temperature_for_sampling=0.2,
    temperature_for_candidates=0.2,
)
```

小批量 SGD 风格的搜索：每步抽一个 `bsize` 小批量，找出得分最差的样本，由 `prompt_model` 针对这些样本提出自然语言规则补丁或新增示例。小批量聚焦让 SIMBA 反应式地针对当前薄弱环节，而不是平均情况。

## 权重微调：`BootstrapFinetune`

```python
dspy.BootstrapFinetune(
    metric=None,
    multitask=True,
    train_kwargs=None,
    adapter=None,
    exclude_demos=False,
    num_threads=None,
)
```

先用与 `BootstrapFewShot` 相同的方式 bootstrap 通过轨迹，再把轨迹作为训练数据微调学生 LM。前提是 LM 暴露 `.finetune()` 方法：本地训练器、开源模型，或提供微调接口的托管端点。`multitask=True` 在所有预测器上训一个模型，`False` 则为每个预测器单独训模型；`train_kwargs` 是传给微调过程的参数字典，`adapter` 用于指定微调适配器。

提示词类优化器对 LM 没有要求，闭源模型即可；微调类优化器必须面对可训练模型。提示词优化只花 LM 令牌，微调还要叠加训练算力与新权重部署成本，而微调相对 GEPA 或 MIPROv2 的边际提升通常有限、有时为负，因此应把微调留作最后一档杠杆，而不是第一步。

## 组合与集成

### `BetterTogether`

```python
optimizer = dspy.BetterTogether(
    metric=metric,
    p=dspy.GEPA(metric=metric, reflection_lm=dspy.LM("openai/gpt-5.4"), auto="medium"),
    w=dspy.BootstrapFinetune(metric=metric),
)
compiled = optimizer.compile(student, trainset=trainset, valset=valset, strategy="p -> w -> p")
```

元优化器，按策略字符串依次执行内部优化器；字符串里的字母对应构造参数名，默认 `p` 对应 `BootstrapRS`，`w` 对应 `BootstrapFinetune`。可通过 `optimizer_compile_args` 给各步传 `compile()` 参数。返回程序附带 `candidate_programs`（每项含 `program`、`score`、`strategy`）与 `flag_compilation_error_occurred`。权重优化器要求学生程序显式设置 LM，编译前先 `set_lm`。

### `Ensemble`

```python
dspy.Ensemble(reduce_fn=None, size=None, deterministic=False)
```

严格说不是搜索型优化器：`.compile(programs)` 把多个已编译程序组合成一个模块，输入并行穿过所有程序，再用 `reduce_fn` 归约；未指定时直接返回各程序输出。常用归约函数是 `dspy.majority`（多数投票）。多个优化轮次各产出一个可用候选时，用它在推理期合并。

## 推荐的实操顺序

1. **先跑通基线**：`LabeledFewShot` 确认示例是否有帮助；再用 `BootstrapFewShot` 拿到第一批通过指标校验的轨迹示例。
2. **再调指令**：示例稳定后用 `MIPROv2` 或 `GEPA` 搜索指令措辞；有反馈型指标和较强反思 LM 时优先 GEPA，详见 [gepa.md](gepa.md)。
3. **数据足够多、提示词已到瓶颈时再微调**：用 `BootstrapFinetune`，或通过 `BetterTogether` 把提示词优化与微调串起来。
4. **保存编译产物**：每个版本编译一次，加载后反复服务；评估集、指标与程序结构的改动都应触发重新编译。

## 常见坑

- **训练集与验证集不够**：bootstrap 出来的示例描述的是训练集本身；评估集过小或倾斜时，示例优化容易过拟合，指令优化的迁移性通常更好。
- **指标不可靠**：指标本身调用 LM、依赖检索随机性或非确定性时，bootstrap 只会捞到碰巧通过的轨迹；示例质量同时受指标噪声影响。能确定化就确定化，不能确定化时用 `BootstrapRS` 配合留出验证集平均噪声。
- **指标过松或过严**：指标宽松会得到大量低质示例，严格则只剩很少几条；阈值与指标设计要与数据量匹配。`metric_threshold=0` 接受分数大于等于 0 的样本，按布尔真值判断时用 `None`。
- **成本失控**：搜索类优化器按候选与评估次数计费，先用 `auto="light"` 或较小的 `num_candidate_programs`、`max_steps` 摸清成本，再放大预算。
- **可重复性**：关键结果记录随机种子；`MIPROv2` 默认 `seed=9`，`BootstrapRS` 的候选顺序由种子决定，换种子会得到不同候选。
- **教师模型过弱**：单 LM bootstrap 遇到瓶颈时，传一个更强的 `teacher=` 是标准升级路径；教师设置通过 `teacher_settings` 隔离。
- **结构问题交给优化器**：控制流本身不对、预测器拆分错误时，提示词优化不会修正结构。结构性瓶颈先回到 [composing.md](composing.md) 调整程序，需要自动探索结构时再看 [flex.md](flex.md)。
