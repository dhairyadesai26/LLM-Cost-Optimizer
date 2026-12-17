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
