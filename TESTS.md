# Tests

Run `npm ci` once on Node.js 24. Run the unit tests with `npm test`. For one file, use `node --test tests/workload.test.ts` and replace the path as needed. The tests run locally without calling a provider.

## tests/account.test.ts

Run `node --test tests/account.test.ts`.

1. Check the JWT signature, expiry and session ID. Reject tokens signed with a different key.
2. Check email and password rules and reject extra fields.
3. Keep delivery off when a switch is off, settings are invalid or the sender is a personal mailbox.

## tests/workload.test.ts

1. Mix different models and tasks in the same report. Keep both 0% and 100% batch shares.
2. Reject an empty report or more than 20 rows.
3. Reject bad counts, fractions of a request, non-numeric values and percentages outside 0–100.
4. Reject the whole report if the second row has an unknown model, task or quality choice. Dropping that row would hide part of the bill.
5. Reject extra fields such as a price override, an email address or a company name.

## tests/intake.test.ts

Run `node --test tests/intake.test.ts`. No API key is needed.

1. Keep multiple suggested workloads and their inference labels. Accept every catalog model.
2. Reject the whole result if a row has an unknown model, bad count, fractional percentage, invalid label, duplicate label, missing field or extra data. Reject empty and oversized results.
3. Mark the model as inferred if a description names only a model family or a longer custom ID. Accept a complete name including one in parentheses.
4. Trim descriptions and reject blank or oversized input. A visitor cannot set the AI model or request cost.

## tests/intake-api.test.ts

Run `node --test tests/intake-api.test.ts`. The provider and budget responses are simulated. No test makes a paid call.

1. Compare the instructions and schema in PROMPTS.md with the actual request.
2. Check that a reservation precedes one request with fixed model, output limit, schema and no tools. Only validated suggestions may come back.
3. Reject malformed JSON, unexpected fields, cross-site submissions, oversized descriptions and oversized bodies even without a length header.
4. Stop before calling OpenAI when disabled, rate limited, out of budget or disconnected from the database.
5. Reject a refusal, incomplete response or message, broken JSON, empty result, bad second workload or duplicate answer.
6. Abort a slow request and handle a provider error without retrying or returning private details.
7. Accept only one address from Vercel. Ignore other forwarding headers and share a local bucket during development.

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
18. Quote the optional 20% discount on each remaining bill. Check the combined quote uses full precision even for tasks that cost less than two cents.

## tests/catalog.test.ts

1. Check all six providers, unique billing IDs, token prices and cache prices.
2. Try all 18 task and quality combinations. Each must return three eligible options and their trade-offs.
3. Mix all models in one report and vary the cache and batch shares. Check that the chart balances and the final bill stays between zero and the starting cost.

## tests/share.test.ts

1. Generate two links from one workload. Both keep the original inputs after the draft changes.
2. Share the maximum 20 rows with custom settings. Confirm the URL fits and every amount matches.
3. Reject email, company, prompts and prices in either the input rows or the settings.
4. Decode a known version 1 link and check the model, task, quality and savings.
5. Reject truncated links, extra data, unknown codes, invalid counts and unsupported versions.

## tests/lead.test.ts

Run `node --test tests/lead.test.ts`.

1. Save a request with just the report and email. Accept and trim optional details.
2. Recalculate savings from the link. Check the call and alert choices for large, small and middle bills.
3. Reject malformed addresses, long fields, control characters, broken tokens, unknown options and outside links.

## tests/lead-api.test.ts

Run `node --test tests/lead-api.test.ts`. These tests use simulated storage and email responses.

1. Reserve a request, save the correct estimate, send one fixed email and record acceptance in that order. Check the destination, private fields and retry ID.
2. Only allow a configured HTTPS origin for the report link.
3. Stop disabled, malformed, oversized and cross-site requests before recording anything.
4. Never contact Resend if a limit or database failure prevented the save.
5. A refusal, invalid response or timeout must leave delivery unconfirmed.
6. A failed timestamp update after acceptance must not ask the visitor to resend.

## e2e/landing.spec.ts

1. Check layout and accessibility, play the demo, open a question and switch the example. Check that the report shows the selected savings.
2. Open the calculator as a guest.

## e2e/calculator.spec.ts

Run `npx playwright install chromium --only-shell` once. Then run `npm run build` and `npm run test:browser`. Playwright starts the production app on port 3030. Each test runs at desktop and phone widths.

1. Clear the example, enter part of a new workload, reload and complete the form. Verify the $30 bill has no sample traffic.
2. Check both example tasks, their separate contract discounts, monthly and annual savings and the return to editing. Scan the form and report with axe and check for horizontal overflow.
3. Leave a required field empty and check that the report stays closed. Edit the request count, switch provider, reload, add a workload and remove it.
4. Try a workload that costs $0.20 with no cheaper option. Check the equal bills, the visible ribbon between them and the message in the report.

The browser tests catch some accessibility issues. The deployed site also needs a separate mobile Lighthouse check.

CI uses Chrome from the [GitHub runner image](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2604-Readme.md). To run the same browser locally, set `CHROME_CHANNEL=chrome` if Chrome is installed. You can then skip the Chromium download.

## e2e/library.spec.ts

Run `npm run build` and `npm run test:browser`.

1. Save an estimate, reload, edit the draft and open the original. Check accessibility and width, remove the saved copy and verify the draft stayed unchanged.
2. Disable accounts. Check that sign-in asks for no personal details and that this browser can still save a report.

## e2e/availability.spec.ts

Use the same browser command. Each check runs at both screen sizes.

1. With services off, check that each returns only its off setting. Check the no-cache, referrer and frame policies.
2. Simulate a failed check and an invalid response. Keep the text and email fields hidden. Reopen the panel to check again.

## e2e/intake.spec.ts

Run `npm run build` and `npm run test:browser`. Playwright starts its own server with AI switched off. It supplies sample responses for the review tests. These checks run at both screen sizes.

1. Call the local route with AI off. It must return only a disabled message and tell the browser not to cache it.
2. When AI is off, try the editable sample. Cancel to keep the original draft. Reopen it and confirm the same $2,153.45 saving as the home page. No description should be sent.
3. Review one task without showing a price. Check the labels, field alignment, screen width and accessibility with axe. Keep blank and invalid edits across reloads. Correct the input to 2,000 tokens, confirm and check the $50 bill. Verify that the description stays out of browser storage and the report.
4. Start with 5,555 requests. Cancel a two-task review and check that the original number survives a reload.
5. Simulate invalid data, AI switched off, both limits, a timeout and an outage. Each should explain the problem and leave the manual form and report usable.

## e2e/lead.spec.ts

Run `npm run build` and `npm run test:browser`. The server has email switched off. The form tests intercept requests locally and run at both screen sizes.

1. Check that the disabled route returns a private error.
2. With email off, check that a call request shows a copyable link and asks for no contact details. Compare it with the link in the sharing dialog.
3. Request just the report. Check that personal data stays out of the link, browser storage and public page.
4. Check the call option, optional work details, accessible labels, screen width, invalid addresses and the exact request sent after a valid entry.
5. Sign up for a price alert on a small bill without offering a sales call.
6. On a middle-sized saving, only offer the report. Keep the link available after errors and allow a return to editing.

## e2e/sharing.spec.ts

Use the same browser command as above. These checks run at both screen sizes.

1. Open the sharing dialog, check the privacy notice, preview and copy action, then edit the draft. Open the original link in a clean browser session and check the figures, read-only view, layout and accessibility.
2. Request a zero-savings report as a link preview bot. Check the absolute Open Graph and X image links, indexing instructions and actual PNG dimensions. An unrelated forwarded host must not change the links.
3. Check a broken report and its preview. Both must return HTTP 404.
4. Block the browser's random number generator. The visitor can still open the report, read the savings and return to editing.
5. Request the first 32 bytes of the demo. Check the partial response, video type and MP4 header so visitors can seek through the video.

## scripts/check-deployment.ts

Run `node scripts/check-deployment.ts https://your-public-domain` with the final public address. For a local check, start the app and use `node scripts/check-deployment.ts http://localhost:3000`.

The script sends no cookies or credentials. It checks the home page and calculator, opens a sample report as a preview bot and compares the savings with the local calculation. It checks the Open Graph and X tags, downloads the preview and verifies that it is a complete 1,200 × 630 PNG. Broken report and preview links must return 404. A sign-in page, redirect or wrong preview domain fails the check.

## integration/accounts.test.ts

Run `npm run test:db` with the local test database described below. These checks use separate tables in a temporary schema.

1. Submit two sign-ups at once. Only one account should exist. Check that it stores a salted hash.
2. Require the correct password. Keep any older email code accounts separate.
3. Stop report emails at the daily limit.
4. Test the separate limits for an address and an IP.
5. Isolate reports between accounts and reject expired, replaced or revoked sessions.
6. Try more than 20 simultaneous saves, remove one and delete the account. Check that its other session also ends.

## integration/signin.spec.ts

Build first. Set the same local `TEST_DATABASE_URL` and run `npm run test:browser -- --config=playwright.account.config.ts`. The test starts a separate Next.js process on port 3178. The test uses a fresh database schema, a temporary password and a separate JWT signing key. Email stays off.

1. On desktop and mobile, check the site origin, accessibility, password confirmation and wrong passwords. Create an account, save a report, reload, sign out and check the old JWT no longer works. Log in again, recover the report and delete the account. Check that credentials stay out of browser storage and readable cookies.

## integration/limits.test.ts

Run `npm run test:db` against a local PostgreSQL 16 database named `inferwise_test`. Set `TEST_DATABASE_URL` in the terminal to that database's connection string. The test accepts only a local address with no query parameters. It uses a new schema for each run, applies the setup twice and removes just that schema at the end. It never reads `DATABASE_URL`. GitHub Actions starts a fresh PostgreSQL service for this step.

1. Reserve $4.99 of the $5 budget. Pause two one-cent requests at the same database lock and release them together. Exactly one succeeds. Lead requests still work when the AI budget is full.
2. Try eight AI requests from one IP at once. Five succeed. The three lead requests have a separate limit. Check that the counters contain no raw IP and refused calls use no AI budget.
3. Move the budget to yesterday and the IP counter back 11 minutes. Check that today's first call works.
4. Reject a missing secret, invalid address, zero cost, fractional units and an over-budget request before recording a counter.
5. Check that two ways of writing the same IPv6 address share one limit. Clear a stale counter on the next request.
6. Disconnect the database. Both types of request must stop.
7. Save a report and run the setup again. The request must survive and the acceptance time must stay blank until the provider accepts.
8. Send four requests at once for one recipient and report. Keep one delivery ID, the call request and the optional work details.
9. Distinguish different reports and recipients. A retry must keep an existing price alert choice.
