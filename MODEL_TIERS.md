# Model tiers

Each link in the first column explains the model's intended use or gives test results. The six ratings in that row are my judgment about which jobs to try first. No provider ran the same test on all six tasks. A cheap estimate is a reason to try a model on real examples, not a promise of equal quality.

- **F** means frontier. Reserve this for the most demanding work, including long tasks with several checks.
- **B** means balanced. Start here for routine work with several instructions or documents.
- **E** means economy. Use for simple, repeatable requests with a clear way to check the answer.
- **—** means the evidence is too thin to recommend this model for this task.

“Must stay frontier” accepts F only. “Good enough is fine” accepts B or F. “Cheapest that works” accepts any letter. Only the selected task column matters. For a split, the easy requests can use an economy model. A frontier requirement rules out splitting.

| Model and evidence | Chat | Extract or classify | Summarise | Code | RAG or Q&A | Agent | Reason to check |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [GPT-6.3 Astra](https://developers.openai.com/api/docs/guides/model-selection) | F | F | F | F | F | F | Useful for hard bugs across services. Expensive for tagging short messages. |
| [GPT-6.2 Sol](https://developers.openai.com/api/docs/guides/model-selection) | B | B | B | B | B | B | Handles multi-step work and code edits. Test difficult fixes before moving complex work. |
| [GPT-6 Luna](https://developers.openai.com/api/docs/guides/model-selection) | E | B | E | E | E | — | Fits repeatable labels and short extractions. Keep complex tool sequences on a stronger model. |
| [Claude Fable 5.2](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model) | F | F | F | F | F | F | Built for long investigations and agents. Simple jobs pay the same high output rate. |
| [Claude Sonnet 5.5](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model) | B | B | B | B | B | B | A fit for everyday writing and code. Check large changes that span several services. |
| [Claude Haiku 5.5](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model) | E | B | E | E | E | E | Fast for extraction and routing. Test answers that depend on several documents. |
| [Gemini 4 Carbon](https://aistudio.google.com/docs/choosing-a-model) | F | F | F | F | F | F | Checks complex work in depth. Long reasoning can slow a live chat. |
| [Gemini 4 Hydrogen](https://aistudio.google.com/docs/models/gemini-4-hydrogen) | B | B | B | B | B | B | Fits routine edits and document tasks. Check long chains of tool calls. |
| [Gemini 3.5 Flash-Lite](https://aistudio.google.com/docs/choosing-a-model) | E | B | B | E | E | — | Suited to summaries and structured data. Avoid autonomous jobs with many steps. |
| [Mistral Large 4](https://docs.mistral.ai/models/mistral-large-4-0) | B | B | B | B | B | B | Supports several languages and tools. Check accuracy on your own specialist terms. |
| [Mistral Small 4](https://docs.mistral.ai/models/mistral-small-4-0-26-03) | B | B | B | E | B | E | Handles instructions and structured answers. Test longer code changes and recovery from tool errors. |
| [Ministral 3 3B](https://docs.mistral.ai/models/ministral-3-3b-25-12) | E | E | E | — | E | — | Fits short replies and simple fields. Avoid code generation or long tool chains. |
| [DeepSeek V4 Pro](https://api-docs.deepseek.com/news/news260424) | B | B | B | B | B | B | Useful for reasoning and code. Peak-hour output costs twice as much as off-peak. |
| [DeepSeek V4.1 Flash 1214](https://api-docs.deepseek.com/updates/) | B | B | B | B | B | B | Improved on terminal tasks. Check the version before comparing with older Flash results. |
| [Muse Spark Open](https://www.together.ai/models/muse-spark-open) | B | B | B | B | B | B | Built for code across many files. Long answers cost more than smaller open models. |
| [Muse Glimmer](https://www.together.ai/models/muse-glimmer) | B | B | B | E | B | B | Can recover from tool failures. Check code beyond small edits. |
| [Qwen3.5 9B](https://www.together.ai/models/qwen3-5-9b) | E | E | E | E | E | E | Can call tools at low cost. Check multi-step answers and generated code carefully. |
| [DeepSeek V4.1 Flash 1017](https://api-docs.deepseek.com/updates/) | B | B | B | E | B | E | An older hosted release. The newer direct Flash improved on terminal and agent tasks. |

## Where judgment matters

Extraction has a narrow target. A missing field can be caught by a schema, though a wrong value still needs review. That is why Luna and Haiku qualify for routine extraction while their open-ended replies start in economy. Google specifically lists summarisation for Flash-Lite, so it also gets B for summaries.

For RAG, the model must answer from the supplied passages and say when the answer is missing. A large context window alone says little about that skill. Test questions with no answer and questions with conflicting sources. For agents, test what happens when a tool fails halfway through the job. A model that can call one function may still struggle to recover.

The two Flash releases have different hosts. [DeepSeek's release notes](https://api-docs.deepseek.com/updates/) describe better coding and tool use in 1214. Together still lists 1017. Only the direct API gets the off-peak price.

Before moving traffic, replay a sample with known answers, compare failures and check response time. For code, run the project's tests. For extraction, compare each field against a reviewed answer. For chat and summaries, ask a person to check missing facts or invented details. Keep the original model if the cheaper one fails the team's checks.
