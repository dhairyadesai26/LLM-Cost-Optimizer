# What changed while building InferWise

## 1. The one-cent bug

The hardest bug to see was a chart that looked right. The prices were reasonable and each change had a sensible value. But in 16 of 11,664 examples, adding the changes gave a different total from the headline. The gap was one cent. If a finance lead checked those numbers in a spreadsheet, the rest of the report would be harder to trust.

A small example helped separate the price calculation from the display. In [the half-cent test](tests/estimate.test.ts), the original bill is $52. Switching models takes it down to $3.15. Batch pricing halves that to $1.575, which displays as $1.58. Subtracting the two displayed bills gives $50.42. Rounding the batch saving on its own gives $1.58, though. Add that to the $48.85 model saving and the chart says $50.43.

The fix was to keep full precision while comparing plans. Then the calculator works back from the final bill and rounds each intermediate bill to cents. The batch bar becomes $3.15 minus $1.58, or $1.57. Every bar now connects two amounts a person can check. The small test makes the reason for that choice clear even after prices change.

## 2. Letting the report open even if sharing fails

At first the app required a public link before it would show a report. That seemed convenient. Each report needs its own URL, so the code used the link to decide when to show the results. The problem showed up when a browser test made the random number generator unavailable. Someone who had already filled out the whole form could lose access to their results even though the calculation needed no random numbers.

The report now opens as soon as a visitor asks to see a valid estimate. It still tries to create a link when it opens. If that step fails, the report shows the costs and the visitor can go back to editing. The [browser test](e2e/sharing.spec.ts) checks both actions. Sharing and emailing need a usable link, so those actions stay unavailable in that case.

There is a trade-off. Two visits to the same draft can produce different links. The useful part is that an earlier link keeps the inputs that a teammate saw. That makes it possible to change an assumption and compare both versions. The prices can still change. A dated quote would need a saved price list as well.

## 3. A model family is easy to mistake for a model

One test input was “A GPT-6.2 Sol-class bot”. The first prompt told the model to use an exact model when named. The code also checked whether the chosen name appeared anywhere in the description. A simulated response picked GPT-6.2 Sol and left the model off the list of guesses. The check passed because all the letters were present. The suffix changed the meaning. A team describing a class of models had never confirmed which one it paid for.

The [updated prompt](PROMPTS.md) now explains how to handle a family name or a custom suffix. The server also checks the characters on both sides of the returned name. A name inside parentheses counts. A longer custom ID needs review. The [same test](tests/intake.test.ts) failed before the change and passed afterwards.

This was an offline test of the instructions and the code that checks a reply. It cannot show how often OpenAI would make that mistake. A live test still needs to check a description with two tasks, one explicit model and one vague model. The same model could appear elsewhere in the paragraph, so the visitor still gets the final decision.

## 4. How AI coding tools helped and where they went wrong

OpenAI Codex helped write the TypeScript, SQL, browser tests and documentation. It also checked provider pages and used local Chrome to exercise the app at phone and desktop widths. In the product itself the model has a smaller job. It reads a workload description and suggests fields. TypeScript calculates every price and ranks the options.

One mistake in the generated review screen was using the finished report rules when restoring an unfinished number. A browser test cleared the input length, typed zero and reloaded. The entire review disappeared. Zero was invalid for calculating a bill, but it was a perfectly possible step while editing. The fix keeps the unfinished number in the tab and disables calculation until the number is valid.

A separate mistake affected the work schedule. Codex applied a one-run pause on pushing changes to future runs. I caught that and asked it to restore the original instructions, including the December 19 run and the GitHub checks. That correction mattered because a change to the schedule could change what ended up in the public history. The project records the actual commit dates.

## 5. Self-assessment

Personal scores are pending. The following evidence separates what was tested from what still needs a real user.

- **Discipline.** The first two days went into reading and planning. The first commit was on December 17. The history misses the five-day requirement.
- **Code quality.** The same calculator runs on a private draft and a shared link. The database tests include two requests competing for the last cent of the daily budget.
- **Design.** A long label pushed one token field lower than the other on a phone. A browser check now compares their positions. The desktop view alone missed that problem.
- **Problem-solving.** The one-cent example and the broken link test both reduced a large failure to one small case that can run again.
- **Product thinking.** Visitors see the savings before any email request. A small saving leads to an offer of price alerts. Real conversations are still needed to judge whether these choices answer the right questions.
