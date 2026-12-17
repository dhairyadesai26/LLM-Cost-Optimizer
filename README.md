# InferWise — Intelligent LLM Cost Optimization & Model Routing Platform

**Smarter Inference. Lower Costs. Better Performance.**

InferWise helps engineers and founders check what they spend on language models. It compares the cost of different models for each task and shows where a change could save money.

See the [prices and sources](PRICING_SOURCES.md) and [quality tiers by task](MODEL_TIERS.md).

## Screenshots

These examples use a chat assistant and a ticket classifier. The amounts are estimates for the sample inputs.

![Monthly cost and savings for two example workloads](docs/screenshots/calculator.png)

<details>
<summary>See the full report and phone layout</summary>

![Savings by change and the top three models for the chat task](docs/screenshots/report.png)

<img src="docs/screenshots/mobile.png" width="320" alt="Editing a chat workload on a phone">

</details>

## Quick start

Install Node.js 24 and run these commands from the project folder.

```sh
npm ci
npm run dev
```

Open [localhost on port 3000](http://localhost:3000). The manual calculator needs no environment variables. Choose **Clear example data** to start with your own requests.

Run `npm run check` for lint, TypeScript and unit tests. See [the test guide](TESTS.md) for the browser checks. To try the production build, run `npm run build` followed by `npm start`.

To deploy the manual calculator, import this repository into Vercel, select Next.js, use Node.js 24 and deploy the main branch.

## Decisions

1. **Show a worked example.** A visitor can see what the report answers before looking up token counts. One click clears both tasks.
2. **Keep the math in TypeScript.** The same inputs always give the same estimate for a given price list. A model never decides what somebody will pay.
3. **Compare whole bills.** A cheap input rate can hide expensive output. The ranking uses both, plus discounts that apply to the new model.
4. **Show a split as an alternative.** A team may want to move just the easy requests first. Counting those savings again after a full switch would make the total too high.
5. **Keep the contract separate.** The headline shows what a team could save without signing anything. The optional Meterline estimate takes another 20% off the remaining bill.
