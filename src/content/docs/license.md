## 许可证：MIT

DSPy 以 MIT 许可证发布，版权归 Stanford Future Data Systems 所有（`Copyright (c) 2023 Stanford Future Data Systems`），适用于软件及其相关文档文件。

一句话概括许可的约束：保留版权声明与许可声明，此后可以自由地使用、复制、修改、合并、发布、分发、再许可与销售副本，软件按"现状"提供，不附带任何担保。

以下为许可证原文：

```text
MIT License

Copyright (c) 2023 Stanford Future Data Systems

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

如果你在分发修改后的版本，保留上述版权声明与许可声明即可；商业使用、闭源集成与二次分发都不需要额外授权。

## 项目缘起

DSPy 起源于斯坦福 NLP 的 Demonstrate–Search–Predict（DSP）研究，相关工作从 2022 年 2 月开始，2023 年以 DSPy 之名发布并持续迭代。框架的核心主张始终一致：要让语言模型真正有用，需要从临时的提示词写作转向一种新的"编程语言模型"的方式——用声明式签名描述任务、用可组合模块描述流程、用优化器针对明确的指标自动改进。

DSPy 由社区共同维护，问题讨论、功能提案与代码贡献都在 [GitHub](https://github.com/stanfordnlp/dspy) 与 [Discord](https://discord.gg/XCGy2WDCQB) 上进行。影响框架设计的论文脉络见下一节。

## 引用方式

如果你在学术论文中使用 DSPy 或 DSP，官方建议引用以下两条文献：2024 年 ICLR 的 DSPy 论文与 2022 年的 DSP 预印本。

```text
@inproceedings{khattab2024dspy,
  title={DSPy: Compiling Declarative Language Model Calls into Self-Improving Pipelines},
  author={Khattab, Omar and Singhvi, Arnav and Maheshwari, Paridhi and Zhang, Zhiyuan and Santhanam, Keshav and Vardhamanan, Sri and Haq, Saiful and Sharma, Ashutosh and Joshi, Thomas T. and Moazam, Hanna and Miller, Heather and Zaharia, Matei and Potts, Christopher},
  journal={The Twelfth International Conference on Learning Representations},
  year={2024}
}
@article{khattab2022demonstrate,
  title={Demonstrate-Search-Predict: Composing Retrieval and Language Models for Knowledge-Intensive {NLP}},
  author={Khattab, Omar and Santhanam, Keshav and Li, Xiang Lisa and Hall, David and Liang, Percy and Potts, Christopher and Zaharia, Matei},
  journal={arXiv preprint arXiv:2212.14024},
  year={2022}
}
```

## 研究脉络

官方整理的代表性论文按时间倒序如下（标题保留英文原名，便于检索）：

| 时间 | 论文 | 主要贡献 |
|---|---|---|
| 2025 年 7 月 | [GEPA: Reflective Prompt Evolution Can Outperform Reinforcement Learning](https://arxiv.org/abs/2507.19457) | 反思式提示词演化，用自然语言反馈改进提示词，即 `dspy.GEPA` 的理论基础 |
| 2024 年 7 月 | [Fine-Tuning and Prompt Optimization: Two Great Steps that Work Better Together](https://arxiv.org/abs/2407.10930) | 把微调与提示词优化组合使用，对应 `BootstrapFinetune` 一类思路 |
| 2024 年 6 月 | [Optimizing Instructions and Demonstrations for Multi-Stage Language Model Programs](https://arxiv.org/abs/2406.11695) | 多阶段程序的指令与示例联合优化（MIPRO） |
| 2024 年 6 月 | [Prompts as Auto-Optimized Training Hyperparameters](https://arxiv.org/abs/2406.11706) | 把提示词视为可自动优化的训练超参数 |
| 2024 年 2 月 | [Assisting in Writing Wikipedia-like Articles From Scratch with Large Language Models](https://arxiv.org/abs/2402.14207) | 用多个可组合模块从零撰写长文（STORM） |
| 2024 年 1 月 | [In-Context Learning for Extreme Multi-Label Classification](https://arxiv.org/abs/2401.12178) | 面向极端多标签分类的上下文学习式分解（InferRules） |
| 2023 年 12 月 | [DSPy Assertions: Computational Constraints for Self-Refining Language Model Pipelines](https://arxiv.org/abs/2312.13382) | 在流水线中加入可检查的约束与自我修正 |
| 2023 年 10 月 | [DSPy: Compiling Declarative Language Model Calls into Self-Improving Pipelines](https://arxiv.org/abs/2310.03714) | DSPy 的奠基论文：把声明式调用编译成自我改进的流水线 |
| 2022 年 12 月 | [Demonstrate-Search-Predict: Composing Retrieval & Language Models for Knowledge-Intensive NLP](https://arxiv.org/abs/2212.14024) | DSP 框架：组合检索与语言模型解决知识密集型任务 |

## 致谢

- **标志设计**：**DSPy** 的标志由 **Chuyi Zhang** 设计。
- **研究土壤**：斯坦福 NLP（Stanford NLP）与 Demonstrate–Search–Predict 的早期合作者，他们定义了"组合式语言模型程序"的问题设定。
- **核心依赖**：DSPy 建立在若干开源项目之上，包括 [Pydantic](https://docs.pydantic.dev/)（签名与输出校验）、[diskcache](https://grantjenks.com/docs/diskcache/)（磁盘缓存）、[cloudpickle](https://github.com/cloudpipe/cloudpickle)（程序序列化）、[GEPA](https://github.com/gepa-ai/gepa)（`dspy.GEPA` 优化器，版本范围 `gepa>=0.1.4,<0.2.0`），以及作为可选兼容路径的 LiteLLM 与 OpenAI SDK。
- **社区**：提交问题、补丁、案例与文档的贡献者，以及在 Discord 上分享实践经验的使用者。

完整发布说明与历史版本见 [GitHub Releases](https://github.com/stanfordnlp/dspy/releases)，升级时的破坏性变更可对照[官方升级指南](https://dspy.ai/current/community/upgrading-to-3-5/)。
