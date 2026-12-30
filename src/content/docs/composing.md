## 组合自己的模块

复杂程序通常不是单次 LM 调用，而是检索、判断、生成、复核等步骤的组合。DSPy 里组合方式就是普通 Python：继承 `dspy.Module`，在 `__init__` 里声明子模块，在 `forward` 里用循环、条件和顺序调用把它们组织起来。优化器、保存加载、上下文覆盖、并发执行和历史记录都在这套结构之上正常工作。本文覆盖子模块发现规则、`forward` 接口、多步示例、模型上下文切换、模块树遍历，以及与优化器配合的注意点。

- 子模块赋给 `self` 属性即完成注册，没有单独的注册方法。
- 设置（LM、适配器等）在子模块被调用时读取，不在构造函数里固化。
- `forward` 返回 `dspy.Prediction`，调用方通过 `module(...)` 而不是 `module.forward(...)` 进入模块。

## 定义自己的模块

模块约定由两段组成：`__init__` 建立初始状态并声明子模块，`forward` 定义被调用时的执行过程。

```py
import dspy


class SimpleQA(dspy.Module):
    def __init__(self):
        super().__init__()
        self.qa = dspy.Predict("question -> answer")

    def forward(self, question: str) -> dspy.Prediction:
        return self.qa(question=question)
```

### 为什么子模块必须赋给 `self`

模块树靠遍历 `self.__dict__` 发现子模块，遍历时会递归进入列表与字典，而不只是直接属性。把调用器挂到实例属性上就是注册：

```py
class Ensemble(dspy.Module):
    def __init__(self, n: int = 3):
        super().__init__()
        self.n = n
        self.writer = dspy.Predict("location, season, mood, num_haikus: int -> haikus: list[str]")
        self.judge = dspy.ChainOfThought(
            "location, season, mood, candidates: list[str] -> most_evocative_index: int"
        )

    def forward(self, location: str, season: str, mood: str) -> dspy.Prediction:
        candidates = self.writer(
            location=location, season=season, mood=mood, num_haikus=self.n,
        ).haikus
        verdict = self.judge(
            location=location, season=season, mood=mood, candidates=candidates,
        )
        return dspy.Prediction(
            haiku=candidates[verdict.most_evocative_index],
            candidates=candidates,
            reasoning=verdict.reasoning,
        )
```

- `self.n = 3` 这类普通 Python 属性会被遍历跳过；`Predict`、`Retrieve` 这类 `Parameter` 标记的对象才进入优化器可见的参数集合。
- 藏在闭包、局部变量或未被遍历的容器里的子模块，对优化器和 `dump_state` 不可见。
- 元类 `ProgramMeta` 会在 `__init__` 之前安装基础初始化，补全 `history`、`callbacks` 与 `_compiled` 标记；显式调用 `super().__init__()` 仍是推荐写法。

## forward：输入、控制流与返回值

`forward(**kwargs)` 接收签名输入作为关键字参数，在内部完成编排后返回 `dspy.Prediction`。

- 输入字段名即 `forward` 的参数名；调用时按关键字传入，与子模块签名一致。
- 返回 `dspy.Prediction(**fields)`，对外暴露清晰的输出字段；返回其他类型时用量跟踪会记录警告。
- 通过 `module(...)` 调用模块：`__call__` 会把自身压入调用者栈、开启用量跟踪并运行回调链；直接调用 `forward` 会绕过这些基础设施，并触发弃用警告。
- 异步场景实现 `aforward`，对外用 `acall` 进入；没有定义 `aforward` 时，`acall` 会把同步 `forward` 放到工作线程执行。

### 多步示例：检索后生成

带检索的问答是典型的多步结构：先检索相关段落，再把段落连同问题交给生成模块。

```py
class RAG(dspy.Module):
    def __init__(self, k: int = 3):
        super().__init__()
        self.retrieve = dspy.Retrieve(k=k)
        self.answer = dspy.Predict("context, question -> answer")

    def forward(self, question: str) -> dspy.Prediction:
        passages = self.retrieve(query=question).passages
        pred = self.answer(context="\n\n".join(passages), question=question)
        return dspy.Prediction(answer=pred.answer, passages=passages)
```

### 条件分支与重试循环

`forward` 里可以直接写普通 Python 控制流。下面的示例在候选数量不足时重试一次，并按判断结果选择不同的后续调用。

```py
class DraftAndRevise(dspy.Module):
    def __init__(self, max_rounds: int = 2):
        super().__init__()
        self.max_rounds = max_rounds
        self.draft = dspy.Predict("topic -> draft: str")
        self.revise = dspy.ChainOfThought("topic, draft -> revised: str")

    def forward(self, topic: str) -> dspy.Prediction:
        draft = self.draft(topic=topic).draft
        revised = draft

        for _ in range(self.max_rounds):
            verdict = self.revise(topic=topic, draft=revised)
            revised = verdict.revised
            if len(revised.split()) >= 20:
                break

        return dspy.Prediction(draft=draft, revised=revised)
```

步骤之间只传递下游需要的字段：检索阶段看到的候选主题可以很多，最终生成调用只接收选定的那一个，保持每个子模块上下文聚焦。

## 用 dspy.context 切换模型与临时配置

子模块在被调用时读取 `dspy.settings.lm`、`.adapter` 等设置，而不是在构造时固化。`with dspy.context(...)` 建立作用域覆盖，块内所有子模块都读到新值，不需要重新接线。

```py
class JudgeEnsemble(dspy.Module):
    def __init__(self, n: int = 3):
        super().__init__()
        self.n = n
        self.writer = dspy.Predict("topic, num_drafts: int -> drafts: list[str]")
        self.judge = dspy.ChainOfThought("topic, candidates: list[str] -> best_index: int")

    def forward(self, topic: str) -> dspy.Prediction:
        drafts = self.writer(topic=topic, num_drafts=self.n).drafts

        with dspy.context(lm=dspy.LM("openai/gpt-5.4")):
            verdict = self.judge(topic=topic, candidates=drafts)

        return dspy.Prediction(best=drafts[verdict.best_index], drafts=drafts)
```

- `context` 可覆盖 `lm`、`adapter`、`callbacks`、`interpreter_factory` 等设置项；覆盖在当前执行上下文生效，不改动进程全局默认。
- `Module.set_lm(lm)` 遍历整棵树给所有叶子调用器赋值；`Module.get_lm()` 在全部调用器使用同一 LM 时返回该 LM，混用不同 LM 时抛出 `ValueError`。
- 不要在 `__init__` 里读取设置值；放到 `forward` 内部读取，才能拿到调用时的当前 LM 与适配器。

## 模块树遍历与参数发现

基础遍历方法都基于同一个原语：遍历 `self.__dict__`，递归进入列表与字典，按目标类型产出匹配项。

| 方法 | 作用 |
| --- | --- |
| `named_predictors()` / `predictors()` | 发现树下所有 `Predict` 实例，优化器据此定位可优化对象 |
| `named_parameters()` / `parameters()` | 发现所有 `Parameter`；跳过标记为已编译的子模块 |
| `named_sub_modules(type_=BaseModule, skip_compiled=False)` | 通用遍历，可按类型过滤任意子模块 |
| `map_named_predictors(func)` | 对每个调用器应用 `func` 并就地替换，供优化器写入优化后的调用器 |
| `deepcopy()` | 深拷贝模块，优先 `copy.deepcopy`，遇 `TypeError` 退回逐属性复制 |
| `reset_copy()` | 深拷贝后重置每个参数，得到同结构、无优化器状态的新程序 |

`_compiled` 标记为真的子模块会被参数遍历跳过：可以先单独优化一个子模块、保存结果，再放进更大的程序里对外层跑新一轮优化，内部已编译的部分不会被改动。

## 保存与加载

模块状态通过用户级接口落盘，底层由 `dump_state` / `load_state` 完成：

```py
program = Ensemble(n=5)
program.save("ensemble.json")

# 加载时按同样方式构造，再把状态填进去
restored = Ensemble(n=5)
restored.load("ensemble.json")
```

- `Module.save(path, save_program=False, modules_to_serialize=None)`：默认只保存状态（JSON 或 PKL，按路径后缀区分）；`save_program=True` 把整个模块连同类定义打包到目录。
- `Module.load(path, allow_pickle=False, allow_unsafe_lm_state=False)`：把状态载入已有实例；PKL 需要 `allow_pickle=True`，加载不可信文件时谨慎开启。
- `dspy.load(path, allow_pickle=False)`：加载全程序打包目录，直接返回重建后的模块。
- 状态只包含优化器可见的内容：各调用器的演示样本、轨迹、签名指令与 LM 配置；模块类本身不序列化，加载侧需能重新实例化。

完整的保存模式、凭据处理与事务性加载见 [保存、上下文与生产](production.md)。

## 与优化器配合的注意点

- 优化器遍历 `named_predictors()` 寻找可学习的演示样本与签名指令；可学习的子模块必须挂在 `self` 上并被树遍历发现。
- 分解出的子任务应当可以独立评分：在整段文本上判断一首诗好坏很难，从三份候选里挑最好的一份容易。把难以整体打分的任务拆成可单独评估的子模块，后续评测与优化才有落点。
- 子模块可以被多个程序复用：调好的检索或研究子模块不绑定某个具体任务，分解后即可跨程序复用。
- 拆分也改善可审计性：每个子模块是独立对象，各自的调用记录进入自身 `history`；出问题时可以单独调用某个子模块检查它返回了什么。
- 轻松、低成本的调用走小模型，最终的综合判断走强模型；分支与重试节奏在 `forward` 里显式控制，而不是写进签名指令。

模块策略的种类与签名机制见 [模块 Modules](modules.md)；签名字段、类型与指令写法见 [签名 Signatures](signatures.md)；检索器与工具接入见 [ReAct 与工具](tools-react.md)；优化器选择与配合方式见 [优化器选择](optimizers.md)。
