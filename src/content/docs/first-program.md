## 四行写出第一个程序

下面这个例子把一个生成俳句的程序跑起来。先按 [安装与模型接入](installation.md) 配好 LM，再用签名声明任务、用 `Predict` 把它变成可调用对象：

```python
import dspy

lm = dspy.LM("openai/gpt-5-nano", api_key="YOUR_OPENAI_API_KEY")
dspy.configure(lm=lm)

haiku_signature = "subject -> haiku"
haiku_generator = dspy.Predict(haiku_signature)
result = haiku_generator(subject="computer science")
print(result.haiku)
```

`print(result.haiku)` 的输出类似：

```text
Silent code unfolds
Logic threads through hidden paths
Bugs bloom, then resolve
```

四行代码里没有手写提示词模板：签名描述输入输出，`Predict` 决定执行策略，消息格式、字段渲染与响应解析由框架完成。

## 签名：定义输入与输出

签名（Signature）是 DSPy 描述任务的核心方式，作用接近函数签名：声明程序接受哪些输入、返回哪些输出。最简单的签名是 `"inputs -> outputs"` 字符串：

```python
haiku_signature = "subject -> haiku"
```

这里输入是 `subject`，输出是 `haiku`。字符串签名解析后，输入输出字段默认类型都是 `str`。

字段名本身就是给模型看的线索：把 `haiku` 改成 `limerick`，模型会按新的提示写打油诗，返回值也相应挂在 `result.limerick` 上。`a, b -> c` 这类无意义字段名会让模型无从推断意图，字段命名要具体、可读。

## 一次调用的完整执行链

调用 `haiku_generator(subject="computer science")` 时，DSPy 依次完成下面这些步骤：

1. 检查全局设置，确认已经配置 LM；未配置时 `Predict` 会抛出提示用 `dspy.configure(lm=...)` 设置 LM 的错误。
2. 适配器（Adapter）把签名与输入渲染成 LM 能消费的消息。3.5 的默认适配器是 `XMLAdapter(use_native_function_calling=True)`。
3. 适配器构建提示词，其中包含签名指令、描述输入输出的字段 schema、格式说明，以及本次输入（这里是 `computer science`）。
4. 消息发送给 LM。响应缓存默认开启，相同调用直接返回缓存结果。
5. LM 返回响应后，适配器解析文本，提取各个输出字段。
6. `Predict` 返回一个 `Prediction` 对象，输出字段可直接按属性访问，`result.haiku` 即生成的俳句。
7. 本次调用记入 LM 历史，事后可用 `dspy.inspect_history(n=1)` 查看渲染后的提示词与模型返回。

### 渲染后的提示词

`dspy.inspect_history(n=1)` 先给出系统指令。XML 适配器用标签分隔字段：

```text
Your input fields are:
1. `subject` (str):
Your output fields are:
1. `haiku` (str):
Output format (replace placeholders):
<haiku>
{haiku}
</haiku>
In adhering to this structure, your objective is:
        Given the fields `subject`, produce the fields `haiku`.
```

输入被适配器模板化进用户消息：

```text
<subject>
computer science
</subject>

Output format (replace placeholders):
<haiku>
{haiku}
</haiku>

Use this format for text outputs. Put field tags on separate lines. Write string values literally, without XML or JSON escaping.
```

模型返回：

```text
<haiku>
Silent code unfolds
Logic threads through hidden paths
Bugs bloom, then resolve
</haiku>
```

在 DSPy 里，产出提示词的方式是组合签名，消息文本由框架写好，而不是手写字符串拼接。

## 读取 Prediction

模块返回的是 `dspy.Prediction`，它继承自 `dspy.Example`，字段挂在内部字典上，取值方式有几种：

```python
result = haiku_generator(subject="computer science")

result.haiku            # 属性访问
result["haiku"]         # 字典式访问
result.toDict()         # 序列化为普通字典
result.keys()           # 输出字段名
```

`toDict()` 会递归转换嵌套的 `Example`、Pydantic 模型、列表与字典，得到 JSON 友好的结构；嵌套的 Pydantic 对象在其中经 `model_dump` 序列化。需要多个候选时，用 `n=3` 构造预测器，候选结果挂在 `result.completions` 上：

```python
qa = dspy.Predict("question -> answer", n=3)
pred = qa(question="What is the capital of France?")
print(pred.completions)
```

便捷字符串调用 `lm("Hello")` 返回字符串列表；带类型的请求返回 `dspy.lm15.Response`，两者返回形态不同，不要混用。

## 换模块：让模型先推理再作答

签名只描述"做什么"，模块（Module）决定"怎么做"。同一个签名换成 `dspy.ChainOfThought`，模型会在给出最终答案前先写出推理过程：

```python
class HaikuBot(dspy.Signature):
    """Write a classical haiku given the provided inputs."""

    location: str = dspy.InputField(desc="The setting of the poem")
    mood: str = dspy.InputField()
    season: str = dspy.InputField()
    haiku: str = dspy.OutputField()

reasoning_haiku_bot = dspy.ChainOfThought(HaikuBot)
result = reasoning_haiku_bot(location="Bodega Bay", mood="mysterious", season="autumn")
print(result.haiku)
```

签名与函数调用方式和 `Predict` 完全一致，区别在于底层签名被加上了一个推理字段。模型的理由写进 `result.reasoning`，最终俳句仍在 `result.haiku`。

3.5 的一个变化：`reasoning` 字段现在是 `dspy.Reasoning` 对象或 `None`，不再保证是字符串。如果指标或下游逻辑按字符串读取推理内容，需要显式声明纯文本字段：

```python
cot = dspy.ChainOfThought("question -> answer", rationale_field_type=str)
```

这只是选择文本字段，并不恢复旧的分步提示词。其他内置模块（模型集成、代码沙箱、工具调用）见 [模块 Modules](modules.md)。

## 改签名、加示例、临时换模型

### 多输入与多输出

字段之间用逗号分隔即可。在原有两个输入之外增加一个额外输出：

```python
haiku_bot = dspy.Predict("location, mood -> haiku, haiku_title")
result = haiku_bot(location="a quiet library", mood="mysterious")
print(result.haiku_title)
print(result.haiku)
```

类签名可以在文档字符串里写任务指令，在字段描述里补充上下文：

```python
class HaikuBot(dspy.Signature):
    """Write a classical haiku given the provided inputs."""

    location: str = dspy.InputField(desc="The setting of the poem")
    mood: str = dspy.InputField()
    haiku: str = dspy.OutputField()
```

字段描述不会被优化器改写，字段名本身取不好就没有后续修正空间。

### 传入示例

演示样例通过 `demos=` 传入，元素是 `dspy.Example`，用 `.with_inputs(...)` 标明哪些字段是输入、哪些留给指标评分：

```python
examples = [
    dspy.Example(
        location="a quiet library", mood="mysterious",
        haiku="Books whisper in hush",
    ).with_inputs("location", "mood"),
]

haiku_bot = dspy.Predict("location, mood -> haiku", demos=examples)
```

### 临时换模型

进程默认 LM 用 `dspy.configure` 设置；单个 `with` 块内用 `dspy.context(lm=...)` 覆盖，块退出后恢复全局默认，线程与异步任务内都可以使用：

```python
with dspy.context(lm=dspy.LM("anthropic/claude-sonnet-4-5-20250929")):
    result = haiku_bot(location="a quiet library", mood="mysterious")
```

## 一个面向真实任务的最小改造

把俳句例子换成一个阅读理解任务：给定问题与上下文，抽取简短答案：

```python
import dspy

dspy.configure(lm=dspy.LM("openai/gpt-5-nano", api_key="YOUR_OPENAI_API_KEY"))

qa = dspy.ChainOfThought("question, context -> answer")

context = (
    "The Apollo 11 mission landed in the Sea of Tranquility on July 20, 1969. "
    "Neil Armstrong and Buzz Aldrin stepped onto the surface while Michael Collins "
    "remained in orbit."
)
result = qa(question="Where did Apollo 11 land?", context=context)
print(result.answer)
print(result.reasoning)
```

这个程序与俳句例子结构相同：签名声明输入输出，模块选择执行策略，返回 `Prediction`。后续可以叠加检索作为 `context` 来源、写指标评分答案、再用优化器在数据上编译更好的版本。

## 3.4 到 3.5 的默认变化与常见坑

即使签名一字未改，升级到 3.5 后已有程序也应重新评估提示词质量与格式依赖：

- **默认适配器换成 XML**：默认是 `XMLAdapter(use_native_function_calling=True)`，不再是 `ChatAdapter`。提示词、演示样例、输出指令与解析方式都变了；需要保留旧分隔符时显式配置 `dspy.ChatAdapter()`。显式写 `dspy.XMLAdapter()` 时原生函数调用默认关闭。
- **标量值是字面文本**：XML 适配器输出的字符串不再做 XML 转义；`<value/>` 表示可空字段的 null，`<value></value>` 表示空字符串。自定义补全或解析逻辑、可空字段与嵌套模式需要按此复核。
- **推理字段类型变化**：`ChainOfThought` 的 `reasoning` 是 `dspy.Reasoning` 或 `None`，按字符串处理的指标与下游消费方需要改读对象，或用 `rationale_field_type=str` 取文本。
- **API 路由默认 auto**：`model_type="auto"` 让 OpenAI/Azure 走 Responses；只支持 Chat 的代理与部署要显式 `model_type="chat"`。
- **旧缓存不复用**：3.4 写入的响应缓存条目使用旧键，3.5 不再读取，首次运行会重新生成一次。

## 下一步

- 签名语法、类型标注、`Literal` 与 Pydantic 模式：[签名 Signatures](signatures.md)
- 内置模块策略与变体：[模块 Modules](modules.md)
- 写评分函数与批量评估：[指标与评估](metrics.md)
- 工具调用与循环执行：[ReAct 与工具](tools-react.md)
- 适配器与引擎细节：[适配器与 LM 引擎](adapters.md)
- 框架整体取舍与学习顺序：[DSPy 概览](overview.md)
