## 签名 Signatures

签名（signature）是程序与语言模型之间的声明式契约：它规定接受哪些输入字段、产出哪些输出字段，以及描述任务的指令。签名与执行策略解耦——同一份签名可以交给 `Predict`、`ChainOfThought`、`ReAct` 等不同模块执行。本文覆盖字符串签名与类签名两种写法、字段类型标注、`Literal` 约束、Pydantic 嵌套模式、可选字段、运行时修改签名以及常见校验坑。

- 字段名会被模型读取并用于推断字段含义，命名是成本最低的优化。
- 类型标注只负责声明，LM 输出的类型转换在适配器层完成。
- 所有修改签名的方法都返回新的签名类，不会改动原类。

## 用字符串声明输入与输出

最简短的写法是 `输入 -> 输出` 形式的字符串。`->` 左侧为输入字段，右侧为输出字段，逗号分隔多个字段。

```py
import dspy

dspy.configure(lm=dspy.LM("openai/gpt-4o-mini"))

haiku_bot = dspy.Predict("subject -> haiku")
result = haiku_bot(subject="computer science")
print(result.haiku)
```

字符串内部按函数参数语法解析，因此可以在行内写出字段类型：

| 写法 | 含义 |
| --- | --- |
| `subject -> haiku` | 单输入单输出，两个字段都默认标注为 `str` |
| `location, mood -> haiku` | 两个输入字段，一个输出字段 |
| `location, mood -> haiku, haiku_title` | 一个输入，两个输出 |
| `location, mood, contains_pun: bool -> haiku` | 输入 `contains_pun` 标注为 `bool` |
| `location, mood -> haikus: list[str]` | 输出 `haikus` 标注为字符串列表 |

带类型的输出字段会触发适配器把 LM 返回的文本转换为声明的类型；转换失败时给出明确警告，而不是静默产出错误类型。

```py
haiku_bot = dspy.Predict("location, mood -> haikus: list[str]")
result = haiku_bot(location="a sunny beach", mood="relaxed")
print(f"Generated {len(result.haikus)} haikus, here's the first:")
print(result.haikus[0])
```

字段名不只是给调用方读的标识符，模型也会读取字段名来推断每个字段的含义。把 `location, mood -> haiku` 改成 `a, b -> c` 之后，模型无从判断任务意图，只能自由猜测。`research_request` 这类具体字段名通常比 `request` 产出更好的补全，且不需要其他改动。

输入字段与输出字段不能重名；解析器检测到同名字段时会抛出 `ValueError`。

## 类签名：字段描述与任务指令

当字段超过两三个、需要写任务说明或引入更丰富的类型时，改用 `dspy.Signature` 子类。类签名提供两个字符串签名没有的杠杆：每个字段的 `desc` 描述，以及类 docstring 形式的任务指令。

```py
class HaikuBot(dspy.Signature):
    """Write a classical haiku given the provided inputs."""

    location: str = dspy.InputField(desc="The setting of the poem")
    mood: str = dspy.InputField()
    season: str = dspy.InputField()
    haiku: str = dspy.OutputField()


haiku_bot = dspy.Predict(HaikuBot)
result = haiku_bot(location="Bodega Bay", mood="mysterious", season="autumn")
print(result.haiku)
```

- 类 docstring 经过 `cleandoc` 处理后作为 `instructions` 进入系统提示；没有 docstring 时，DSPy 生成默认指令 「Given the fields X, produce the fields Y.」。
- 字段顺序有意义：适配器按字段在类命名空间中出现的顺序渲染提示，先输入后输出；调整字段顺序会改变模型看到的提示。
- 类签名与字符串签名产生的是同一种对象：都是 `Signature` 子类本身，而不是其实例。不要手动实例化签名类。

## InputField 与 OutputField 参数

`dspy.InputField` 与 `dspy.OutputField` 是 `pydantic.Field` 的薄封装，除 DSPy 专属参数外，接受所有 Pydantic 约束参数。

| 参数 | 说明 |
| --- | --- |
| `desc` | 字段描述，补充字段名无法表达的上下文；缺省时自动取 `${字段名}` 形式的占位描述 |
| `gt` / `ge` / `lt` / `le` | 数值上下界约束，会被转成可读文本写入提示 |
| `min_length` / `max_length` | 字符串长度约束 |
| `multiple_of` | 数值必须为给定值的整数倍 |
| `allow_inf_nan` | 是否允许 `inf`、`-inf`、`nan` |

```py
class Review(dspy.Signature):
    """Score the submitted review."""

    text: str = dspy.InputField(desc="The review text to score", min_length=1)
    score: float = dspy.OutputField(desc="1 to 5 stars", ge=1, le=5)
    comments: str = dspy.OutputField(min_length=0)
```

`prefix`、`format`、`parser` 三个参数在当前版本已废弃：传入时仍被接受，但不再产生任何效果。`prefix` 缺省时由 `dspy.infer_prefix` 按 camelCase 与 snake_case 边界切分字段名并转为标题式文本。

字段描述不会被指令优化器改写；优化器只重写 docstring。字段名一旦进入程序的公开接口，下游调用通过 `result.haiku` 这类名字读取输出，改名会破坏周边代码，因此命名要一次想清楚。

## 字段类型标注

### 基础类型与容器

签名标注支持 Python 基础类型与标准库容器：

- 基础类型：`str`、`int`、`float`、`bool`、`complex`、`bytes`、`bytearray`
- 容器：`list[str]`、`dict[str, int]`、`tuple[int, ...]`、`set[str]`、`frozenset[str]`
- 联合类型：`Optional[float]`、`Union[str, int]`，以及 PEP 604 写法 `str | None`

### Literal 与枚举

当取值只能来自一个固定小集合时，用 `typing.Literal` 把范围钉死。调用时传入的值和模型返回的解析值都会被约束在允许的选项内。

```py
from typing import Literal


class HaikuBot(dspy.Signature):
    """Write a classical haiku given the provided inputs."""

    location: str = dspy.InputField()
    mood: str = dspy.InputField()
    season: Literal["spring", "summer", "autumn", "winter"] = dspy.InputField()
    haiku: str = dspy.OutputField()


haiku_bot = dspy.Predict(HaikuBot)
result = haiku_bot(location="Bodega Bay", mood="mysterious", season="autumn")
```

传入 `season="fall"` 会得到类型不匹配警告；枚举（`enum.Enum`）成员按名称或值匹配，解析时同样受允许选项约束。

### Pydantic 模型做嵌套输出

字段可以标注为自定义 Pydantic `BaseModel` 子类，用于表达嵌套结构。字符串签名里也能直接引用同作用域内的模型类。

```py
import pydantic


class QueryResult(pydantic.BaseModel):
    text: str
    score: float


signature = dspy.Signature("query: str -> result: QueryResult")


class MyContainer:
    class Query(pydantic.BaseModel):
        text: str

    class Score(pydantic.BaseModel):
        score: float


signature = dspy.Signature("query: MyContainer.Query -> score: MyContainer.Score")
```

字符串解析器在遇到内置类型与 `dspy.*` 之外的类型名时，会沿调用栈向上最多 100 帧查找该名字的局部与全局变量；帧内省不可用的环境里，可以通过 `custom_types={"QueryResult": QueryResult}` 显式传入类型映射。

### DSPy 内置类型

除标准类型外，签名还可以使用适配器识别的 DSPy 类型：

| 类型 | 用途 |
| --- | --- |
| `dspy.Image` | 图片输入，URL 引用、data URI、字节或 PIL 图像 |
| `dspy.Audio` | 音频输入，data URI、字节或数组数据 |
| `dspy.File` | 内存字节、data URI 或已上传文件 ID |
| `dspy.Code` | 代码片段，`dspy.Code["java"]` 可标注语言 |
| `dspy.History` | 对话历史，适配器展开为真实的用户与助手消息 |
| `dspy.Reasoning` | 原生推理结果包装，配合模型原生推理模式使用 |

```py
class DogPictureSignature(dspy.Signature):
    """Output the dog breed of the dog in the image."""

    image_1: dspy.Image = dspy.InputField(desc="An image of a dog")
    answer: str = dspy.OutputField(desc="The dog breed of the dog in the image")


classify = dspy.Predict(DogPictureSignature)
classify(image_1=dspy.Image("https://picsum.photos/id/237/200/300"))
```

## 可选字段与默认值

输出字段默认必填：模型响应中缺少已声明的输出字段时，适配器抛出 `AdapterParseError`。输出字段声明了默认值、`default_factory` 或允许 `None` 的标注后，才成为可选字段；模型省略该字段时，按默认值、`default_factory` 结果、`None` 的顺序回退。

```py
class Extract(dspy.Signature):
    """Extract structured information from text."""

    text: str = dspy.InputField()
    title: str = dspy.OutputField()                            # 必填，缺失时报错
    note: str | None = dspy.OutputField(default="No note")      # 缺失时取默认值
    tags: list[str] = dspy.OutputField(default_factory=list)    # 缺失时取空列表
    subtitle: str | None = dspy.OutputField()                    # 缺失时取 None
```

输入字段的行为不同：带默认值的缺失输入会用默认值填入；标注允许 `None` 的缺失输入不进入提示；必填输入缺失时记录警告。

## 类型校验与常见坑

调用模块时，DSPy 检查传入值与标注类型是否兼容，不兼容时记录一条警告。可用 `dspy.configure(warn_on_type_mismatch=False)` 全局关闭这类警告。

```py
class MathSignature(dspy.Signature):
    """Perform a mathematical operation."""

    number: int = dspy.InputField()
    result: str = dspy.OutputField()


predictor = dspy.Predict(MathSignature)
predictor(number="42")  # 类型不匹配警告：期望 int，传入的是字符串
```

类型转换发生在适配器层：`parse_value` 先按字符串直通，再尝试 `json_repair`、`ast.literal_eval`，最后用 `TypeAdapter(annotation)` 校验；对 `dspy.Type` 子类，校验失败时会用原始字符串交给类型自带的解析器重试。因此解析出问题时，应检查适配器产出的文本与对应类型的解析逻辑，而不是签名本身。

常见坑：

- 字段未标注类型时按 `str` 处理；这类字符串签名字段会被标记为未定义类型，`Predict` 会把 `None` 当作空串处理。
- 不要直接改写 `Signature.fields` 字典内部结构；需要改动时走下文的方法。
- 普通 `==` 比较的是类身份；判断两份签名是否等价用 `Signature.equals(other)`，它比较指令与每个字段的 `json_schema_extra`。
- 签名里不要写过长的教程式规则；字段名和类型保持结构化，任务意图放进 docstring，细致的提示词演化交给优化器。

## 与 XML 适配器配合的注意事项

3.5 版本默认适配器为 `XMLAdapter(use_native_function_calling=True)`。在 XML 格式下编写签名与解析结果时注意：

- 标量值按字面文本输出，不再做 XML 转义；自定义补全或解析器不要假设文本被转义过。
- 可空字段用空标签 `<field/>` 表示 `null`；`<field></field>` 表示空字符串，二者不能混用。
- 避免使用模糊的 `Any` 或字符串与容器的联合标注，优先给出具体类型；未声明的对象字段会被拒绝，除非 schema 允许额外字段。

适配器选择与各适配器的格式差异见 [适配器与 LM 引擎](adapters.md)。

## 运行时修改签名

所有修改方法都先深拷贝现有字段字典，应用改动后返回新的签名类；原类保持不变。优化器会在同一程序的多个候选变体上运行，就地共享可变签名会导致候选互相覆盖。

| 方法 | 作用 |
| --- | --- |
| `with_instructions(instructions)` | 字段不变，替换 docstring 指令，返回新类 |
| `append_instructions(instructions)` | 字段不变，在现有指令后空一行追加新指令 |
| `with_updated_fields(name, type_=None, **kwargs)` | 合并更新指定字段的 `json_schema_extra`，可改 `desc`、`prefix` 或自定义键；`type_` 可替换标注 |
| `prepend(name, field, type_=None)` | 在输入或输出段首插入字段 |
| `append(name, field, type_=None)` | 在输入或输出段末尾追加字段 |
| `insert(index, name, field, type_=None)` | 在段内指定位置插入，支持负索引，越界抛 `ValueError` |
| `delete(name)` | 删除字段；字段不存在时静默不操作 |
| `equals(other)` | 比较指令与全部字段元数据是否等价 |

`prepend`、`append`、`insert` 的位置参数作用于字段所属的段（输入或输出），而不是全部字段列表；归属由 `InputField` 或 `OutputField` 打上的标签决定。

```py
NewSig = HaikuBot.with_instructions("Compose a haiku that mentions the season explicitly.")
ConfidenceSig = HaikuBot.append(
    "confidence", dspy.OutputField(desc="Model confidence in the verse", type_=float),
)
```

## 内省与辅助函数

| 成员 | 说明 |
| --- | --- |
| `Signature.input_fields` | 输入字段字典，键为字段名，值为 `FieldInfo` |
| `Signature.output_fields` | 输出字段字典 |
| `Signature.fields` | 全部字段字典，先输入后输出 |
| `Signature.instructions` | 清洗后的 docstring；属性可写，但优先用 `with_instructions` 得到新类 |
| `Signature.signature` | 转回字符串形式，如 `location, season, mood -> haiku`，用于日志与检查 |

两个模块级辅助函数：

- `dspy.make_signature(signature, instructions=None, signature_name="StringSignature", custom_types=None)`：实际构造函数，接受字符串或 `{name: (type, FieldInfo)}` 字典。
- `dspy.ensure_signature(signature, instructions=None)`：已经是签名类则原样返回，字符串则走 `make_signature`；在需要同时接受两种写法的模块内部使用。该函数不做缓存，同一字符串在热循环里重复调用会反复构造新类。

签名与模块的分工、同一签名如何切换执行策略，见 [模块 Modules](modules.md)；从零搭建第一个程序的完整流程见 [第一个 DSPy 程序](first-program.md)。
