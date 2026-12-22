# How InferWise works

The calculator and shared reports work without an account. The tests use real PostgreSQL in GitHub Actions and simulate the replies from OpenAI and Resend.

```mermaid
flowchart TD
    A[Manual form] <--> B[Draft in this browser]
    C[Plain English] --> D[Server checks the description]
    D -->|Request a reservation| O[(Neon Postgres)]
    O -->|Allowed| Q[Server calls OpenAI once]
    Q --> V[Validate the whole reply]
    V -->|Valid| E[Review suggested fields]
    E -->|Confirm| A
    D -->|Disabled or invalid| A
    O -->|Limit reached or unavailable| A
    Q -->|Timeout or failure| A
    V -->|Invalid| A
    A --> F[Validate workloads]
    F --> G[TypeScript cost engine]
    H[Prices and quality tiers] --> G
    G --> I[Report in the browser]
    I --> J[Public link with usage and settings]
    J --> K[Server validates and recalculates]
    H --> K
    K --> L[Read-only report]
    K --> M[Social preview image]
    I -->|Choose email| N[Check contact details and report]
    N -->|Limit and save private request| O
    O -->|Saved request ID| P[Resend emails the link]
```

## The homepage

The homepage and [calculator](https://inferwise.vercel.app/calculator) use the same example workloads and price list. Next.js calculates three sample bills at build time. The visitor can switch between them without a network request. Opening a sample report creates a normal share link. This leaves the visitor's own draft alone.

## Before asking for details

Opening the description panel or email dialog checks the matching route with a GET request. The server only reports whether the service is configured. It makes no database or provider call. The browser waits up to three seconds and checks again the next time the panel opens.

If the service is off or the check fails, the app keeps the input fields hidden. A visitor can review the same two example tasks as on the home page or copy a report link. A successful check cannot guarantee a provider will respond. The server checks the settings again on every POST.

## From plain English to a draft

1. The browser sends only the description to `POST /api/intake`. The server accepts up to 1,500 characters and counts the bytes as they arrive. A request over 8,192 bytes stops before it can use the budget.
2. The server checks the request limits in Postgres. It allows two seconds to connect and 2.5 seconds for the query. A successful reservation allows one OpenAI request. The server stops waiting for OpenAI after ten seconds. The browser stops waiting after 16 seconds in total.
3. OpenAI receives the [instructions and schema](PROMPTS.md) separately from the description. The model suggests up to 20 tasks and marks the fields it estimated. It has no tools and no role in choosing cheaper models. A model name missing from the description gets an extra **Inferred** label.
4. The server checks the entire reply with Zod. The browser checks again before showing it. If any row fails, the visitor sees a message and can still fill in the manual form. A partial result could leave a whole task off the bill.
5. During review, the tab keeps the suggested fields and edits in session storage. The app keeps the original manual draft in local storage and writes the raw description to neither place. Cancel brings back the original draft. **Calculate costs** checks the edited rows, removes the inference labels and replaces the draft. Only then does the calculator price the proposed workloads.

## From a workload to a bill

1. Each row describes a task. A chat can need a strong model and an immediate reply. A nightly job that labels tickets can use a smaller model and wait for batch pricing. Averaging them would hide that difference.
2. React keeps the current draft in the browser. Local storage keeps it across reloads, even when a number is missing. Zod checks the finished rows against the catalog and the allowed ranges. One invalid row stops the whole estimate so the total cannot silently leave out a task.
3. For each row, the engine multiplies monthly requests by the cost of the input and output tokens. It checks the quality target for that task, then prices each eligible model with its own discounts. It compares a full switch with keeping the current model and moving just the easy requests.
4. Only the winning plan contributes to the total. The engine applies caching before batch pricing where both can apply. If they cannot combine on a request, it compares separate batches with caching alone. The chart uses the difference between each pair of rounded bills. That keeps half cents from making the bars disagree with the total.
5. The report shows the best three full-model options, the chosen plan and any savings from splitting traffic. The optional Meterline agreement takes 20% off the remaining cost of each task. The combined quote uses the unrounded total. This keeps small fractions of a cent from adding up to a different discount. Neither quote changes the headline saving.

## What a link reveals

The URL holds a random ID, codes for the model, task and quality, and numbers for usage and settings. The allowed fields have no space for a name, company, email, role or raw prompt. The format is reversible. Anyone with the address can read the usage, including anyone with access to a log that records the URL.

The server validates the link and runs the same cost function as the browser. It never accepts prices or totals from the URL. Invalid links return 404. The page and its metadata share one calculation per request. The image endpoint draws a 1,200 × 630 PNG with the same figures.

This approach keeps links working without a report database. It has two limits. A person cannot revoke an individual link, and updated rates can change an estimate. To support fixed quotes, I would store a dated price snapshot with each report and use an expiring link.

## Optional sign-in and saved reports

Open **My reports** to save the current inputs on this device or to an account. A device save uses local storage. Account saves use Postgres. A browser never uploads its local list automatically. Both lists hold at most 20 estimates. The app checks the saved inputs and calculates the totals again when someone opens a report.

1. The browser sends an email and password to `POST /api/account` over HTTPS. The server checks the site origin and input. It allows up to 20 attempts per IP and eight per email in ten minutes. Sign-up and login share these limits.
2. The server uses a private key and the lowercase email to calculate an account ID with HMAC. The account table stores this ID. The address is unverified. Password accounts use separate IDs from the earlier email code feature, so entering an address cannot claim an old library.
3. At sign-up the server generates a random salt and stores it with a scrypt password hash. At login it repeats the calculation with the saved salt and compares the result. The password itself stays out of Postgres.
4. After a successful login the server creates a random session ID. Postgres stores its hash. The browser gets a signed JSON Web Token (JWT) with that random ID and a 12-hour expiry. The production cookie uses Secure, HttpOnly and SameSite Strict. The token contains no email, password or reports.
5. For every private request the server checks the token signature, issuer, audience, expiry and the matching database session. The database gives us immediate sign-out. A copied token stops working when that session is removed. Deleting the account ends all its sessions. Public links, local drafts and separate report email requests remain.

## Requesting an email

The email form appears only on the original results screen. The visitor can ask for just the report. A separate choice lets them ask for a call above $1,000 in monthly savings or sign up for price alerts below $50. The app records that choice. It does not schedule a call or send price updates automatically.

The server accepts up to 8,192 bytes, checks the email and limits the company to 100 characters and the role to 80. Spend comes from a fixed list. It decodes the report and calculates the savings again before accepting a follow-up choice. A visitor cannot supply an email subject, a savings total or a destination link.

Postgres stores the [request](db/002_leads.sql) using the table owner's role. Row security is on and there is no public read policy. The same email and report share one ID. A retry keeps a previous request for contact. The email contains the report link built from the configured HTTPS address. It leaves out company, role and spend.

The server waits up to 5.5 seconds for Resend. It sends the same [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys) on a retry so Resend can recognize a duplicate within 24 hours. A timeout leaves the request saved and offers the visitor a link to copy. An acceptance timestamp means the provider took the message. It cannot tell us whether it reached the inbox.

## Why this stack

- **Next.js and React** let the form respond to edits immediately. The server can also send a complete public page to a link preview bot. The browser loads the detailed report and sharing controls when a visitor opens the report.
- **TypeScript and Zod** let the browser and server share a calculation. TypeScript catches mistakes in the code. Zod checks actual input, including saved drafts and links that someone may have changed.
- **Vercel** serves the page and server routes together. Neon stores private reports and enforces shared limits. The same database rules run against PostgreSQL 16 in GitHub Actions. Resend handles delivery while the mail key stays on the server.

## How the database limits work

The AI and email routes use [the Postgres rules](db/001_limits.sql) tested with PostgreSQL 16. On Vercel the app reads one address from [Vercel's IP header](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for). Local requests share one counter per route.

The server turns an IP address and the type of request into a code using HMAC and a private key. This lets the database count repeated requests without storing the IP. The same address gets different codes for the AI and lead forms. Each ten-minute window allows five AI requests and three lead requests. The next request clears counters more than 24 hours old.

The AI budget is shared across visitors. It resets at midnight UTC. The server must reserve the highest possible cost of one call before sending it. Postgres counts in millionths of a dollar, so $5 is 5,000,000 units. It locks the day's row and checks the new total before adding the amount. If two visitors both need the last cent, only one gets it. A timeout can still cost money, so the reservation stays in place.

The code returns a refusal if the database is offline, the private key is missing or the amount is invalid. The lead form has a separate limit and uses none of the AI budget. A dedicated OpenAI key and a single budget database are necessary because this counter only covers requests made through the app.

The server caps output at 4,096 tokens and [reserves $0.30 per attempt](PROMPTS.md#why-reserve-30-cents). Sixteen attempts reserve $4.80. A seventeenth would exceed $5, so the server stops before contacting OpenAI. This leaves room for fewer visitors than charging the actual cost would. It also keeps the budget intact if the provider bills for a call that timed out.

## At 10,000 reports a day

That averages about seven reports per minute, but one popular post could bring many visitors at once. I would test a burst of shared links first. The calculator already runs on each visitor's device. For shared reports, I would cache pages and images by the validated link and price version, then clear them together when rates change.

I would watch the slowest 5% of requests, the share of text requests blocked by the budget, and how long email takes to arrive. I would move mail into a queue with one delivery ID per request so a retry cannot send a duplicate. If the AI budget runs out, everyone can still use the manual form.
