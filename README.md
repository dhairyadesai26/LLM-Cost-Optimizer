# InferWise — Intelligent LLM Cost Optimization & Model Routing Platform

**Smarter Inference. Lower Costs. Better Performance.**

InferWise helps engineers and founders check what they spend on language models. It compares the cost of different models for each task and shows where a change could save money.

See the [prices and sources](PRICING_SOURCES.md) and [quality tiers by task](MODEL_TIERS.md).

## Run the checks

Install Node.js 24 and run these commands from the project folder.

```sh
npm ci
npm run check
```

The checks run the linter, TypeScript and the [automated tests](TESTS.md). They need no API keys.
