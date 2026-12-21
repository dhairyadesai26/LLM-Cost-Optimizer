# Build log

## Day 1 — 2026-12-15
**Hours worked:** 2–3 (estimate)  
**Shipped today:** Read the brief and worked through the requirements. No code or commits today.  
**Learned:** The brief asks for a working site, business documents and a record of the work each day.  
**Stuck on:** No specific issue recorded.  
**Tomorrow:** Work out what to build first.

## Day 2 — 2026-12-16
**Hours worked:** 2–3 (estimate)  
**Shipped today:** Spent the day planning how to build each part. No code or commits today.  
**Learned:** I needed a plan for each part before starting the code.  
**Stuck on:** No specific issue recorded.  
**Tomorrow:** Start building and check the numbers.

## Day 3 — 2026-12-17
**Hours worked:** 4  
**Shipped today:** Built the manual form, cost calculator and report. Added prices and task ratings for 18 models across six providers. Added automated checks and tested the app on desktop and mobile screen sizes.  
**Learned:** In 16 of 11,664 examples, the chart and total differed by a cent. Working back from the final bill fixed all 16. A model can also cost more at list price and still win after caching. The report shows that extra cost.  
**Stuck on:** DeepSeek lists two direct models. The third DeepSeek version runs on Together AI, so the form shows its real host. The live database and deployment still need to be connected.  
**Tomorrow:** Give each report a public link. Keep personal details out of the link and preview. Test the deployed site.

The first two entries were written on December 17 from my recollection of the planning days. Coding and Git history start on December 17.

### Choices made today

- Start with an 80% cache hit rate as a scenario. One in five requests misses, and the first request always writes. Replace this with your measured rate in the calculator.
- Try a 20% routing split to limit how much traffic moves before testing the smaller model. Skip the split for frontier tasks. Count a split or a full switch only once.
- Use peak rates for direct DeepSeek traffic unless the user changes the peak share. This keeps the estimate from promising off-peak rates for a busy weekday.
- Limit each report to 20 tasks. Use up to 100,000 input tokens and 16,384 output tokens per request to keep the comparison within the short input price bands and common text limits.

## Day 4 — 2026-12-18
**Hours worked:** 4  
**Shipped today:** Added read-only report links, savings previews and a check for signed-out visitors. Fixed a blank chart at zero savings. Built and tested the Postgres rules for request limits and the daily AI budget.  
**Learned:** The chart used each line's height to draw its colors. At zero savings the lines were flat, so the colors disappeared. Using the full chart for the colors fixed it. A browser test now checks the pixels in the middle.  
**Stuck on:** Vercel requires sign-in. The site is still local and Neon is not connected yet.  
**Tomorrow:** Let people describe their work in plain English, review suggested fields and correct them before calculating costs. Test what happens when the AI is unavailable or reaches its daily budget.

### Sharing and speed checks

- The public link includes usage and settings. It leaves out contact details and free text. Anyone with the link can read the figures. Changing a draft leaves the old link alone.
- The first two local mobile Lighthouse runs scored 84 and 97 for performance. Loading the full report only when it opens cut the first download by about 7 KB of JavaScript. Three more runs scored 96, 94 and 95. Accessibility and best practices scored 100 each time. The deployed site still needs its own check.

### Database checks

- Set a ten-minute limit of five AI requests per IP to leave room for edits. Three lead requests allow a retry after a typo. These are starting values to test with users.
- Set one $5 budget per UTC day across all users. A test left one cent and held two requests at the same lock in PostgreSQL. Only one got through. A second test caught a crash when the private key was missing. The request now stops safely.
- The database tests ran locally and on GitHub Actions. They made no paid calls. The next step is to connect these rules to the server routes.

## Day 5 — 2026-12-19
**Hours worked:** 5  
**Shipped today:** Added a way to describe several tasks in plain English. Visitors can check and correct the suggested values before calculating. The server checks the shared budget before it contacts OpenAI.  
**Learned:** In a browser test, entering zero input tokens and reloading made the review disappear. The draft used the same rules as a finished report. The tab now keeps unfinished edits, and calculation waits for a valid count.  
**Stuck on:** The tests used simulated replies. A live OpenAI reply and the connection to Neon still need checking. The separate Postgres test database was unavailable for this run.  
**Tomorrow:** Add a way to save a report by email after seeing the results. Test the signup for small savings and the call offer for large savings.

### Review and budget checks

- Reserve $0.30 for each attempt, even if it times out. That allows 16 attempts a day across the app. The [calculation](PROMPTS.md#why-reserve-30-cents) uses the full model window to avoid guessing token counts.
- An inferred label wrapped onto another line on a phone. The two token fields now line up even when only one has a label. A browser test compares their positions.
- Lint, TypeScript, the production build, 41 unit tests and 24 browser checks passed locally. One mobile Lighthouse run on localhost scored 99 for performance, 100 for accessibility and 100 for best practices. The public site still needs its own check.

## Day 6 — 2026-12-20
**Hours worked:** Pending confirmation  
**Shipped today:** No Git commit is dated December 20. No other work has been confirmed for this date.  
**Learned:** Pending personal notes.  
**Stuck on:** Pending personal notes.  
**Tomorrow:** Check the release against the brief and verify the public links.

The December 20 entry was added on December 21. A missing commit alone cannot tell us whether any work happened that day.

## Release note — 2026-12-21

- Published [InferWise](https://inferwise.vercel.app/) on Vercel and rechecked the rates for all 18 catalog entries. Recorded a [73-second demo](https://inferwise.vercel.app/demo.mp4) with a simulated AI reply. Checked that it plays and can skip ahead. The video on Vercel matches the file in Git.
- Finished the email request flow and tested it with simulated Resend replies. The server checks the savings, saves the request in Postgres and reuses the delivery ID on a retry. A call request and a price alert each need a separate choice.
- An offline test caught a model name hidden inside a longer phrase. “GPT-6.2 Sol-class” used to pass as an exact match. The prompt and server now treat that description as uncertain.
- Added a separate Meterline quote for each task. The two examples would save another $145.67 and $1.24 a month. The combined quote uses the full bill before rounding. The headline leaves out this optional deal.
- The app now checks whether AI and email are on before it asks for details. With AI off, visitors can review two sample tasks. A test caught a different model in the sample and the home form. Both now use the same example. With email off, visitors can copy a link without entering an address.
- Passed 51 unit tests, 9 PostgreSQL tests in GitHub Actions and 44 desktop and phone checks. The signed-out home page, shared report, social image and both missing-link cases passed. A fresh browser showed the same $2,153.45 monthly saving at 375 and 1,440 pixels. The public preview matched the image in the README.
- Mobile Lighthouse on the final public build scored 95 for performance, 100 for accessibility and 100 for best practices. Earlier public builds scored 96 and 89 for performance.
- The manual calculator and sharing work on the public site. AI and email are off. Live provider calls, personal ratings and real interview notes remain open. Git has commits on December 17, 18, 19 and 21. Only the first three dates fall in the six-day build log.
