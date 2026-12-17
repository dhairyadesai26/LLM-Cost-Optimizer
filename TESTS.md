# Tests

Run `npm ci` once on Node.js 24. Run all tests with `npm test`. For one file, use `node --test tests/workload.test.ts` and replace the path as needed. The tests run locally without calling a provider.

## tests/workload.test.ts

1. Mix different models and tasks in the same report. Keep both 0% and 100% batch shares.
2. Reject an empty report or more than 20 rows.
3. Reject bad counts, fractions of a request, non-numeric values and percentages outside 0–100.
4. Reject the whole report if the second row has an unknown model, task or quality choice. Dropping that row would hide part of the bill.
5. Reject extra fields such as a price override, an email address or a company name.
