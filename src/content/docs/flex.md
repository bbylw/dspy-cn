## Flex 解决什么问题

普通模块在构造时结构就固定了：`Predict` 是一次调用，`ChainOfThought` 是一次带推理的调用，`ReAct` 是工具循环；优化只能在固定结构周围调提示词。`dspy.Flex` 把结构本身纳入搜索空间：它接收一个签名，先以最简单的基线跑起来，再由 GEPA 改写整个实现——预测器数量、所用原语、哪些步骤留在 Python、哪些交给 LM。

当最优拆解方式需要靠搜索发现、而不是预先手工定下来时，用 Flex。它是结构性探索工具，不是提示词微调工具。

## 构造与调用

```python
dspy.Flex(
    signature,
    *,
    tools=None,
    interpreter_factory=PythonInterpreter,
    max_predictor_calls=100,
)
```

| 参数 | 默认值 | 含义 |
|---|---|---|
| `signature` | 无 | 签名类或字符串，声明输入输出 |
| `tools` | `None` | 普通函数或 `dspy.Tool`，在生成代码中按名称可用 |
| `interpreter_factory` | `PythonInterpreter` | 零参工厂，返回每次会话全新的解释器；可被 `dspy.configure(interpreter_factory=...)` 替换全局默认 |
| `max_predictor_calls` | `100` | 生成代码单次 `forward` 内允许的 LM 调用上限；`None` 取消限制 |

调用：`flex(**inputs)`，只接受关键字输入；传位置参数会抛 `TypeError`。返回覆盖签名输出字段的 `dspy.Prediction`。

`module_src` 是只读属性，持有当前实现源码——一个 `dspy.Module` 子类；GEPA 读取它作为种子，并在每个被接受的候选上覆盖它。

## 基线源码与搜索空间

构造 Flex 时会绑定一段基线源码：

- 没有 `tools`：基线是签名上的单个 `dspy.Predict`；
- 有 `tools`：基线是 `dspy.RLM`，以便基线即可调用工具。

这段基线是搜索的起点，不是最终形态。优化 Flex 意味着用更好的源码替换它：不同预测器、不同控制流、更多或更少 Python 逻辑。提示词不再是优化单位，程序代码才是。

源码类有两个方法：`__init__` 构造所需预测器，`forward` 调用它们并返回 `dspy.Prediction`。标准库导入写在 `forward` 内部；模块级不要再导入 `dspy`，解释器内已在作用域中。

## GEPA 如何优化 Flex

GEPA 编译程序时按类型枚举所有 `Flex` 子模块，把工作分成两类组件：

- **代码组件**：每个 Flex 子模块，以当前 `module_src` 为种子，由专用 code proposer 演化；
- **指令组件**：其余预测器，以当前指令为种子，走 GEPA 常规的指令提案流程。

两侧各有自定义覆盖钩子：`instruction_proposer` 替换指令提案器，`code_proposer` 替换代码提案器；未设置的一侧保留默认。

代码优化不能按单预测器做，因为预测器本身就是被改写的一部分——下一个候选里它们可能不存在。因此代码组件对整程序的 I/O 做反思：拿到模块输入、最终预测、指标对每个样本的反馈，外加签名、可用工具、允许原语目录、当前源码和一批失败样本，返回完整的替换模块类。

Flex 内部的预测器不由 GEPA 并行调优：它们由当前 `module_src` 构造，下一个代码候选会整体替换。Flex 是 `Module` 与 `Parameter` 的子类，父程序的 `named_parameters()` 把它作为一个叶子产出，不会递归进它内部；`named_predictors()` 返回空列表，`BootstrapFewShot` 这类指令/示例优化器看不到它的内部。Flex 可以用 `flex.set_lm(lm)` 自带 LM，`forward` 时作为整段调用的环境 LM；否则代码内的 LM 调用在调用时解析环境 LM。

## 与普通 GEPA 的区别

| 维度 | 普通 GEPA | 带 Flex 的 GEPA |
|---|---|---|
| 优化单位 | 每个预测器的指令文本 | Flex 的整段模块源码，外加其余预测器的指令 |
| 提案依据 | 单预测器的输入、输出与反馈 | 整程序 I/O、最终预测与指标反馈 |
| 可调结构 | 固定 | 预测器数量、原语选择、控制流、Python 与 LM 的分工 |
| 内部预测器 | 直接调优 | 由代码拥有，不单独调优 |

指标反馈同样进入代码提案器：能说明错在哪里、暗示结构方向的反馈，比裸分数更能引导改写。指标可把 `program_trace=None` 作为第六个参数，GEPA 打分时传入执行轨迹，例如用 `len(program_trace)` 折算每次调用的小额惩罚。

## 可运行示例

```python
import dspy

dspy.configure(lm=dspy.LM("openai/gpt-5-nano"))

class AnswerQuestion(dspy.Signature):
    question: str = dspy.InputField()
    answer: str = dspy.OutputField()

# 基线：单 Predict，即可直接调用
program = dspy.Flex(AnswerQuestion)
result = program(question="把 123456 拆成质因数相乘")
print(result.answer)
```

配合指标用 GEPA 编译：

```python
def metric(example, pred, trace=None, pred_name=None, pred_trace=None):
    return int(pred.answer == example.answer)

optimized = dspy.GEPA(
    metric=metric,
    reflection_lm=dspy.LM("openai/gpt-5.4"),
    auto="light",
).compile(
    program,
    trainset=trainset,
    valset=valset,
)

# 查看搜索得到的模块源码
print(optimized.module_src)
```

编译后程序里每个 Flex 子模块的 `module_src` 即最佳代码；自动预算把每个 Flex 子模块算作一个组件，与指令预测器并列计入预算。

## 生成代码的可用边界

代码在真实 `dspy` 包上运行，可用原语由提案器目录给出：`dspy.Predict`、`dspy.ChainOfThought`、`dspy.ReAct`、`dspy.RLM`、字符串或类形式的 `dspy.Signature`、`dspy.Tool`、`dspy.Prediction`，以及 Python 标准库。代码不应自己构造 LM 或改动全局设置——LM 归宿主所有。

跨到宿主侧的只有两类调用：

- **LM 调用**：沙箱内每个预测器通过替身把请求发回宿主，由宿主适配器格式化、调用计量过的 LM 并解析结果。生成参数（`temperature`、`max_tokens`、`n` 等）生效；路由与凭据类选项（`api_base`、`api_key`、headers、`model`）被宿主拒绝。
- **提供的工具**：`tools=` 里的函数以 `dspy.Tool` 形式按名称在作用域内，携带宿主侧名称、描述与参数；可直接调用，也可传给 `dspy.ReAct` 或 `dspy.RLM`。代码在沙箱内定义的辅助函数也能传给这些模块。

签名里的自定义类型在沙箱内必须可以被命名；宿主拥有你的类型及其方法，沙箱内的值只是往返普通数据（如模型字段组成的 dict，不含 `exclude=True` 的字段）。宿主读回时再套用真实类型，校验器与默认值在宿主侧生效。代码可以引用类型，但不能构造该类型的值。无法通过签名字符串往返的标注（例如 `Callable`）按无类型处理，不渲染进绑定不上的源码。

## 约束与预算

- `max_predictor_calls` 由宿主在调用到达时计数，覆盖生成代码单次 `forward` 内的全部 LM 调用，包括嵌套调用与候选内部调用；每个预测器调用至少计一次。它防止失控循环；`None` 取消上限。
- 源码里构造的每个代码执行模块（例如 `dspy.RLM`）都从同一工厂取一个全新解释器，与构造它的模块互不共享状态。
- 默认 `PythonInterpreter` 没有文件系统、网络与线程；`dspy.Parallel` 与批量调用在那里顺序执行。
- 候选解析失败：GEPA 绑定源码建程序时抛错，Flex 优化捕获并记录，整批按失败分数打分，搜索继续，不会选中坏候选。能解析但运行时出错（导入不解析、边界情况抛错）则按样本在 `forward` 内失败，逐例按失败分数记槽位，存活样本的分数仍与批次对齐。提案模型的错误代价是一个搜索步，不是整轮崩溃。

## 安全边界

解释器选择顺序：构造时传入的 `interpreter_factory`，其次 `dspy.settings.interpreter_factory`，最后默认 `dspy.PythonInterpreter`。工厂必须是零参可调用对象，裸实例或 `None` 被拒绝。

- 默认沙箱：除工具调用与 LM 调用外全部留在沙箱；模型、凭据、缓存与重试都在宿主。
- `dspy.LocalInterpreter`：进程内存与标准输出隔离，但保留宿主用户的文件、环境、凭据、网络与进程权限，属于可信代码范围。
- 进程内解释器（用宿主 `exec()` 跑代码）不做任何隔离：生成代码使用宿主自己的 `dspy`，`max_predictor_calls` 与 LM 选项白名单只约束守规矩的代码，只可用于可信代码。
- 任何其他解释器都必须让生成代码导入宿主的 `dspy`；不同解释器之间不保证源码与标准库可移植。

首次在 `PythonInterpreter` 上跑 Flex（或 RLM）时，宿主会读取已安装依赖元数据，把 Pyodide 构建的包、其余纯 Python 包连同 dspy 源码字节编译进 `$DSPY_CACHEDIR/sandbox`（默认 `~/.dspy_cache/sandbox`）；这一步耗时数秒，仅在首次或 dspy 源码变化时发生，之后每次沙箱从快照恢复。

## 保存与加载

保存的 Flex 状态为 `{"module_src": ..., "lm": ...}`：代码加上直接设在模块上的 LM。内部预测器不保存，它们由源码派生，每次 `forward` 从绑定源码重建。解释器是运行时资源，不序列化。

- `dump_state()` 返回上述状态字典；`load_state(state, *, allow_unsafe_lm_state=False)` 还原。
- 用 `dspy.Flex(signature)` 重建后再加载即可恢复配置好的沙箱；只有构造时传过自定义 `interpreter_factory`，才需要在加载前重新提供。
- `reset()` 清除 LM，保留 `module_src`；`reset_copy()` 与处理 `Predict` 一样：清 LM、留源码。

## 什么时候值得用 Flex

适合：

- 控制流本身不对，手工拆分预测器反复试都不理想，需要搜索尝试不同拆解；
- 任务里哪些步骤该交给 LM、哪些该留 Python 不明确，想让搜索按指标决定分工；
- 基线单预测器不够，而多步流水线的结构空间值得探索；
- 已经有反馈型指标，能把错误方向与结构线索传给代码提案器。

不适合：

- 只是指令措辞或示例质量问题——`GEPA`、`MIPROv2`、`BootstrapFewShot` 成本更低，见 [optimizers.md](optimizers.md)；
- 没有足够样本或可靠指标，结构搜索没有方向；
- 任务可以用纯确定性 Python 完成，不需要 LM；
- 运行环境无法提供隔离解释器，或只能接受宿主内进程执行。

Flex 的工具型基线 `dspy.RLM` 细节见 [rlm.md](rlm.md)，驱动代码搜索的反思式优化器机制见 [gepa.md](gepa.md)。
