# Tests

Run `npm ci` once on Node.js 24. Run all tests with `npm test`. For one file, use `node --test tests/workload.test.ts` and replace the path as needed. The tests run locally without calling a provider.

## tests/workload.test.ts

1. Mix different models and tasks in the same report. Keep both 0% and 100% batch shares.
2. Reject an empty report or more than 20 rows.
3. Reject bad counts, fractions of a request, non-numeric values and percentages outside 0–100.
4. Reject the whole report if the second row has an unknown model, task or quality choice. Dropping that row would hide part of the bill.
5. Reject extra fields such as a price override, an email address or a company name.

## tests/estimate.test.ts

The models in this file have made-up prices so the answers are easy to check by hand. They never appear in the app.

1. Show a split as an alternative when a full switch saves more. Count only the winner.
2. Skip a split if two providers cost the same.
3. Price input and output separately. Add two workloads and show monthly and annual savings.
4. Follow one bill from $1,600 to $800 after switching, $666 after caching and $499.50 after batching. The optional contract would take it to $399.60.
5. Keep batch and cache savings separate when a provider does not promise both.
6. Skip caching if the prefix is too short, there is only one request or the writes cost too much.
7. Round a 1,000-token prefix down to 960 tokens for a model with 64-token blocks.
8. Move only the easy 30% of requests to the smaller model in a split.
9. Keep frontier work on frontier models. Rule out models that cannot do the task.
10. Rank the top three by total cost after discounts. Cheap input can hide expensive output.
11. Flag a gap when meeting the quality target would cost more.
12. Leave the optional contract out of the headline and call offer.
13. Check both sides of the $50 and $1,000 cutoffs.
14. Include peak and off-peak traffic in one estimate.
15. Add small charges before rounding to cents.
16. Reject unknown models and impossible cache hit rates.
17. Round a final bill of $1.575 to $1.58 and check that the chart and headline agree to the cent.

## tests/catalog.test.ts

1. Check all six providers, unique billing IDs, token prices and cache prices.
2. Try all 18 task and quality combinations. Each must return three eligible options and their trade-offs.
3. Mix all models in one report and vary the cache and batch shares. Check that the chart balances and the final bill stays between zero and the starting cost.
