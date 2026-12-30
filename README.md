<p align="center">
  <img align="center" src="https://raw.githubusercontent.com/stanfordnlp/dspy/main/docs/docs/static/img/dspy_logo.png" width="460px" />
</p>
<p align="left">

## DSPy：_编程_——而非提示——基础模型

**文档：** [DSPy 文档](https://dspy.ai/)

[![PyPI Downloads](https://static.pepy.tech/personalized-badge/dspy?period=monthly)](https://pepy.tech/projects/dspy)

----

DSPy 是一个用于_编程——而非提示——语言模型_的框架。它让你能够快速迭代，**构建模块化的 AI 系统**，并提供用于**优化系统提示词与权重**的算法——无论你在构建简单的分类器、精巧的 RAG 流水线，还是 Agent 循环。

DSPy 的全称是 Declarative Self-improving Python（声明式自我改进的 Python）。与其编写脆弱的提示词，不如编写可组合的 _Python 代码_，并借助 DSPy **教会你的语言模型交付高质量的输出**。通过[官方文档站点](https://dspy.ai/)了解更多，或是在这个 GitHub 代码库以及我们的 [Discord 服务器](https://discord.gg/XCGy2WDCQB)中结识社区、寻求帮助，或开始参与贡献。


## 文档：[dspy.ai](https://dspy.ai)


**请访问 [dspy.ai 上的 DSPy 文档](https://dspy.ai)**


## 安装


```bash
pip install dspy
```

如需安装 `main` 上的最新代码：

```bash
pip install git+https://github.com/stanfordnlp/dspy.git
```

当前的 LM 集成使用内置的原生 lm15 引擎，不再依赖 LiteLLM 运行时，也没有回退方案。关于 Provider 选项、自定义 LM、文本补全与嵌入（embeddings）的破坏性变更，请参阅 [LM 迁移指南](https://github.com/stanfordnlp/dspy/blob/main/docs/docs/community/normalized-lm-api-migration.md)。



## 📜 引用与延伸阅读

如果你想了解这个框架，请前往 [dspy.ai 上的 DSPy 文档](https://dspy.ai)。

如果你想了解背后的研究，以下是我们的一组论文：

**[2025 年 7 月] [GEPA: Reflective Prompt Evolution Can Outperform Reinforcement Learning](https://arxiv.org/abs/2507.19457)**       
**[2024 年 6 月] [Optimizing Instructions and Demonstrations for Multi-Stage Language Model Programs](https://arxiv.org/abs/2406.11695)**       
**[2023 年 10 月] [DSPy: Compiling Declarative Language Model Calls into Self-Improving Pipelines](https://arxiv.org/abs/2310.03714)**     
[2024 年 7 月] [Fine-Tuning and Prompt Optimization: Two Great Steps that Work Better Together](https://arxiv.org/abs/2407.10930)     
[2024 年 6 月] [Prompts as Auto-Optimized Training Hyperparameters](https://arxiv.org/abs/2406.11706)    
[2024 年 2 月] [Assisting in Writing Wikipedia-like Articles From Scratch with Large Language Models](https://arxiv.org/abs/2402.14207)         
[2024 年 1 月] [In-Context Learning for Extreme Multi-Label Classification](https://arxiv.org/abs/2401.12178)       
[2023 年 12 月] [DSPy Assertions: Computational Constraints for Self-Refining Language Model Pipelines](https://arxiv.org/abs/2312.13382)   
[2022 年 12 月] [Demonstrate-Search-Predict: Composing Retrieval & Language Models for Knowledge-Intensive NLP](https://arxiv.org/abs/2212.14024.pdf)

想保持关注或了解更多，请在 Twitter 上关注 [@DSPyOSS](https://twitter.com/DSPyOSS)，或查看 DSPy 的 LinkedIn 页面。

**DSPy** 的标志由 **Chuyi Zhang** 设计。

如果你在学术论文中使用了 DSPy 或 DSP，请按如下方式引用我们的工作：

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

<!-- 你也可以进一步阅读这个框架从 Demonstrate-Search-Predict 演进到 DSPy 的历程：

* [**DSPy Assertions: Computational Constraints for Self-Refining Language Model Pipelines**](https://arxiv.org/abs/2312.13382)   (学术论文，2023 年 12 月) 
* [**DSPy: Compiling Declarative Language Model Calls into Self-Improving Pipelines**](https://arxiv.org/abs/2310.03714) (学术论文，2023 年 10 月) 
* [**Releasing DSPy, the latest iteration of the framework**](https://twitter.com/lateinteraction/status/1694748401374490946) (Twitter 长贴，2023 年 8 月)
* [**Releasing the DSP Compiler (v0.1)**](https://twitter.com/lateinteraction/status/1625231662849073160)  (Twitter 长贴，2023 年 2 月)
* [**Introducing DSP**](https://twitter.com/lateinteraction/status/1617953413576425472)  (Twitter 长贴，2023 年 1 月)
* [**Demonstrate-Search-Predict: Composing retrieval and language models for knowledge-intensive NLP**](https://arxiv.org/abs/2212.14024.pdf) (学术论文，2022 年 12 月) -->
