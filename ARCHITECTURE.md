# How InferWise works

The calculator and shared reports work without an account. The solid paths below work in the local build. The dotted paths show the planned text and email features.

```mermaid
flowchart TD
    A[Manual form] <--> B[Draft in this browser]
    C[Plain English] -.-> D[Server checks limits and calls OpenAI]
    D -.-> E[Review suggested fields]
    E -.->|Confirm| A
    D -.->|Failure| A
    A --> F[Validate workloads]
    F --> G[TypeScript cost engine]
    H[Prices and quality tiers] --> G
    G --> I[Report in the browser]
    I --> J[Public link with usage and settings]
    J --> K[Server validates and recalculates]
    H --> K
    K --> L[Read-only report]
    K --> M[Social preview image]
    I -.->|Opt in| N[Private lead form]
    N -.-> O[(Neon Postgres)]
    O -.-> P[Resend emails the link]
```

## From a workload to a bill

1. Each row describes a task. A chat can need a strong model and an immediate reply. A nightly job that labels tickets can use a smaller model and wait for batch pricing. Averaging them would hide that difference.
2. React keeps the current draft in the browser. Local storage keeps it across reloads, even when a number is missing. Zod checks the finished rows against the catalog and the allowed ranges. One invalid row stops the whole estimate so the total cannot silently leave out a task.
3. For each row, the engine multiplies monthly requests by the cost of the input and output tokens. It checks the quality target for that task, then prices each eligible model with its own discounts. It compares a full switch with keeping the current model and moving just the easy requests.
4. Only the winning plan contributes to the total. The engine applies caching before batch pricing where both can apply. If they cannot combine on a request, it compares separate batches with caching alone. The chart uses the difference between each pair of rounded bills. That keeps half cents from making the bars disagree with the total.
5. The report shows the best three full-model options, the chosen plan and any savings from splitting traffic. The optional 20% Meterline agreement stays separate. A person can see the estimate before deciding whether to share it.

## What a link reveals

The URL holds a random ID, codes for the model, task and quality, and numbers for usage and settings. The allowed fields have no space for a name, company, email, role or raw prompt. The format is reversible. Anyone with the address can read the usage, including anyone with access to a log that records the URL.

The server validates the link and runs the same cost function as the browser. It never accepts prices or totals from the URL. Invalid links return 404. The page and its metadata share one calculation per request. The image endpoint draws a 1,200 × 630 PNG with the same figures.

This approach keeps links working without a report database. It has two limits. A person cannot revoke an individual link, and updated rates can change an estimate. To support fixed quotes, I would store a dated price snapshot with each report and use an expiring link.

## Why this stack

- **Next.js and React** let the form respond to edits immediately. The server can also send a complete public page to a link preview bot. The browser loads the detailed report and sharing controls when a visitor opens the report.
- **TypeScript and Zod** let the browser and server share a calculation. TypeScript catches mistakes in the code. Zod checks actual input, including saved drafts and links that someone may have changed.
- **Vercel, Neon and Resend** are the planned services. Vercel can run the page and server routes together. Postgres can check and reserve a shared budget in one operation. Resend can deliver the link without putting a mail key in the browser.

## Planned text intake and cost limits

The server will send a short workload description to OpenAI and check the returned fields. The visitor will see which values were inferred, edit any mistakes and confirm the rows before the engine prices them. Invalid output, a timeout or a disabled service will leave the manual form available.

The server will limit input length, calls per IP, output tokens and time per request. Before calling OpenAI it will reserve the maximum possible cost in Postgres against a shared $5 daily limit. The check and reservation must happen together so two requests cannot spend the last few cents twice. A missing budget store or a full budget will stop the call. A timeout can still incur a charge, so its reservation will stay in place.

## At 10,000 reports a day

That averages about seven reports per minute, but one popular post could bring many visitors at once. I would test a burst of shared links first. The calculator already runs on each visitor's device. For shared reports, I would cache pages and images by the validated link and price version, then clear them together when rates change.

I would watch the slowest 5% of requests, the share of text requests blocked by the budget, and how long email takes to arrive. I would move mail into a queue with one delivery ID per request so a retry cannot send a duplicate. If the AI budget runs out, everyone can still use the manual form.
