# Price sources

All prices are in US dollars per million text tokens. The starting bill uses standard list prices. It excludes free credits, taxes, paid tools, images and existing discounts. Count billed reasoning tokens as output. For changing traffic, use separate lines for jobs with different average lengths.

A cache write is the total price of those tokens on a miss. Do not add the input price again. Where the provider gives no fixed minimum for Together or DeepSeek, the calculator waits for a 1,024-token prefix before estimating a hit. That cutoff is a planning choice. Check the hit rate in your provider logs. A price missing from the table means the calculator gives no credit for that discount.

Meterline is fictional. The assignment sets its optional discount at 20%. The report shows it separately on the bill left after the other changes.

## OpenAI

Use standard short-context rates and a single explicit [30-minute cache write](https://developers.openai.com/api/docs/guides/prompt-caching) at 1,024 tokens or more. Batch halves input, output, write and read rates.

- GPT-6.3 Astra: input $8 / output $40 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-17
- Prompt caching: write $10 / read $0.4 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-17
- GPT-6.2 Sol: input $2 / output $10 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-17
- Prompt caching: write $2.5 / read $0.1 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-17
- GPT-6 Luna: input $0.1 / output $0.5 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-17
- Prompt caching: write $0.125 / read $0.01 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-17

## Anthropic

Use [five-minute writes](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) for prefixes of at least 512 tokens. Batch halves all four rates. Haiku's first price band ends at 100,000 input tokens. Split longer calls out before using this estimate.

- Claude Fable 5.2: input $8 / output $40 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- Prompt caching: write $10 / read $0.2 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- Claude Sonnet 5.5: input $2 / output $10 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- Prompt caching: write $2.5 / read $0.1 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- Claude Haiku 5.5: input $0.1 / output $0.5 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- Prompt caching: write $0.125 / read $0.01 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17

## Google

Use [implicit caching](https://aistudio.google.com/docs/caching) with no paid storage. Gemini 4 needs 4,096 prefix tokens. The guide omits the 3.5 Flash-Lite minimum, so this estimate uses the same conservative cutoff. A miss pays the normal input rate. [Batch](https://aistudio.google.com/docs/batch-api) halves these rates. Recheck Gemini 4 writes on 2027-01-12 when Google's announced change takes effect.

- Gemini 4 Carbon: input $4 / output $20 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- Prompt caching: write $4 / read $0.2 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- Gemini 4 Hydrogen: input $1.5 / output $7.5 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- Prompt caching: write $1.5 / read $0.075 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- Gemini 3.5 Flash-Lite: input $0.3 / output $2.5 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- Prompt caching: write $0.3 / read $0.03 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17

## Mistral

Use [64-token cache blocks](https://docs.mistral.ai/inference/conversations/advanced/prompt-caching). Only Large 4 lists a read discount here. A miss pays normal input. [Batch](https://docs.mistral.ai/inference/batch-processing) costs half. On delayed requests the estimate uses either batch or caching because the combined price is unclear.

- Mistral Large 4: input $0.7 / output $2.1 per 1M tokens — https://docs.mistral.ai/inference/pricing — checked 2026-12-17
- Prompt caching: write $0.7 / read $0.07 per 1M tokens — https://docs.mistral.ai/inference/pricing — checked 2026-12-17
- Mistral Small 4: input $0.15 / output $0.6 per 1M tokens — https://docs.mistral.ai/inference/pricing — checked 2026-12-17
- Ministral 3 3B: input $0.1 / output $0.1 per 1M tokens — https://docs.mistral.ai/inference/pricing — checked 2026-12-17

## DeepSeek

The direct API lists two models. Older Flash aliases point to the same release. Peak is 01:00–04:00 and 06:00–10:00 UTC on weekdays except Chinese public holidays. The estimate starts at peak rates. Set the peak share to match actual traffic. Off-peak halves every rate. [Cache hits](https://api-docs.deepseek.com/guides/kv_cache/) depend on reuse. A miss pays normal input. No batch price is listed.

- DeepSeek V4 Pro: input $1.32 / output $3.96 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing/ — checked 2026-12-17
- Prompt caching: write $1.32 / read $0.044 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing/ — checked 2026-12-17
- DeepSeek V4.1 Flash 1214: input $0.3 / output $1.2 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing/ — checked 2026-12-17
- Prompt caching: write $0.3 / read $0.006 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing/ — checked 2026-12-17

## Together AI

These are hosted, open-weight models. Use serverless standard rates. A [cache miss](https://docs.together.ai/docs/inference/chat/prompt-caching) pays normal input. The minimum varies by model. The [discounted batch list](https://docs.together.ai/docs/inference/batch/overview) does not include these models.

- Muse Spark Open: input $1.25 / output $4.25 per 1M tokens — https://docs.together.ai/docs/serverless/models — checked 2026-12-17
- Prompt caching: write $1.25 / read $0.15 per 1M tokens — https://docs.together.ai/docs/serverless/models — checked 2026-12-17
- Muse Glimmer: input $0.35 / output $1.5 per 1M tokens — https://docs.together.ai/docs/serverless/models — checked 2026-12-17
- Prompt caching: write $0.35 / read $0.04 per 1M tokens — https://docs.together.ai/docs/serverless/models — checked 2026-12-17
- Qwen3.5 9B: input $0.17 / output $0.25 per 1M tokens — https://docs.together.ai/docs/serverless/models — checked 2026-12-17
- DeepSeek V4.1 Flash 1017: input $0.3 / output $1.2 per 1M tokens — https://docs.together.ai/docs/serverless/models — checked 2026-12-17
- Prompt caching: write $0.3 / read $0.006 per 1M tokens — https://docs.together.ai/docs/serverless/models — checked 2026-12-17
