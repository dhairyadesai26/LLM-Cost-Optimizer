import {
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  Check,
  Plus,
  SlidersHorizontal,
  Split,
} from "lucide-react";
import Image from "next/image";
import { AccountNav, Demo, SavingsPreview } from "../components/LandingActions";
import { catalog } from "../domain/catalog";
import { estimate } from "../domain/estimate";
import { example } from "../domain/example";
import styles from "./landing.module.css";

const repository = "https://github.com/dhairyadesai26/LLM-Cost-Optimizer";
const pricing = `${repository}/blob/main/PRICING_SOURCES.md`;
const examples = ["Support team", "Chat only", "Ticket labels"].map((name, index) => {
  const lines = index ? example.slice(index - 1, index) : example;
  const { current, optimized, monthlySavings, annualSavings, scenario } = estimate(lines, catalog);
  return { name, lines, current, optimized, monthlySavings, annualSavings, scenario };
});
const providers = [
  ["openai", "OpenAI"],
  ["anthropic", "Anthropic"],
  ["gemini", "Gemini"],
  ["mistral", "Mistral AI"],
  ["deepseek", "DeepSeek"],
  ["together", "Together AI"],
] as const;
const steps = [
  {
    icon: SlidersHorizontal,
    title: "Describe your workload",
    copy: "Start with a monthly request count and average input and output tokens. Add a separate row for each task.",
  },
  {
    icon: Split,
    title: "Compare your options",
    copy: "Set the quality you need. Compare the cost of a model change, caching, batching and routing easier requests.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Check the savings",
    copy: "See which changes lower your bill, what each one saves and which models to test. Keep a copy or share a link.",
  },
];
const questions = [
  [
    "Do I need an account or an API key?",
    "No. Use the calculator and save reports on this device for free. Create an account only if you want to open your saved reports on other devices.",
  ],
  [
    "How accurate is the estimate?",
    "It uses the published prices for your selected models. Compare the estimate with a recent invoice. Your discounts, tools, token counts and cache hit rates may change the actual bill.",
  ],
  [
    "Will a cheaper model give the same answers?",
    "Quality ratings are a starting point. Try important examples in both models before switching. For support tickets, check whether each model catches the same urgent cases.",
  ],
  [
    "Is my data stored?",
    "Drafts and device saves stay in this browser. If you choose to save to an account, InferWise stores the model choices, usage and settings in a private list. Anyone with a shared link can read the figures. Sign-in details are never included in that link.",
  ],
  [
    "What if my setup is already efficient?",
    "The calculator shows zero when it finds no cheaper plan that meets your requirements. An optional contract discount is shown separately.",
  ],
];

export default function Home() {
  return (
    <main className={styles.landing}>
      <section className={styles.hero} aria-labelledby="headline">
        <Image
          src="/valley.webp"
          fill
          unoptimized
          fetchPriority="high"
          loading="eager"
          alt=""
          className={styles.scene}
        />
        <header className={styles.header}>
          <div className={styles.wrap}>
            <a className="brand" aria-label="InferWise home" href="/">
              <span aria-hidden />
              InferWise
            </a>
            <nav aria-label="Explore" className={styles.links}>
              <a href="#how">How it works</a>
              <a href={pricing} target="_blank" rel="noreferrer">
                Pricing sources <ArrowUpRight size={14} aria-hidden />
              </a>
              <a href="#faq">FAQ</a>
            </nav>
            <AccountNav />
          </div>
        </header>
        <div className={`${styles.wrap} ${styles.stage}`}>
          <div className={styles.copy}>
            <div className={styles.eyebrow}>
              <span aria-hidden />
              LLM cost optimizer
            </div>
            <h1 id="headline">
              Spend less on
              <br />
              <em>LLM inference.</em>
            </h1>
            <p>
              Compare {catalog.length} models across {providers.length} providers. See how much you
              could save with smarter routing, caching and batch pricing.
            </p>
            <div className={styles.actions}>
              <a href="/calculator" className={styles.cta}>
                Estimate my savings <ArrowRight size={19} aria-hidden />
              </a>
              <Demo />
            </div>
            <div className={styles.free}>
              <Check size={16} strokeWidth={2.5} aria-hidden /> Free to use <i /> No API key
              required
            </div>
          </div>
          <SavingsPreview examples={examples} />
        </div>
      </section>
      <section className={styles.providers} aria-label="Model providers">
        <div className={styles.wrap}>
          {providers.map(([id, name]) => (
            <div key={id} data-provider={id}>
              <span style={{ maskImage: `url(/providers/${id}.svg)` }} />
              {name}
            </div>
          ))}
        </div>
      </section>
      <section id="how" className={`${styles.wrap} ${styles.how}`}>
        <div className={styles.eyebrow}>
          <span />
          How it works
        </div>
        <h2>From usage to a lower bill.</h2>
        <div className={styles.steps}>
          {steps.map(({ icon: Icon, title, copy }, i) => (
            <article key={title}>
              <div>
                <Icon size={26} strokeWidth={1.75} aria-hidden />
                <span>0{i + 1}</span>
              </div>
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>
      <section id="faq" className={`${styles.wrap} ${styles.faq}`}>
        <div>
          <div className={styles.eyebrow}>
            <span />
            FAQ
          </div>
          <h2>Common questions</h2>
        </div>
        <div>
          {questions.map(([title, body]) => (
            <details key={title}>
              <summary>
                {title}
                <Plus size={20} aria-hidden />
              </summary>
              <p>{body}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className={styles.footer}>
        <div className={styles.wrap}>
          <span>InferWise · Smarter Inference. Lower Costs. Better Performance.</span>
          <a href="/calculator">
            Calculator <ArrowRight size={16} aria-hidden />
          </a>
          <a href={repository} target="_blank" rel="noreferrer">
            GitHub <ArrowUpRight size={16} aria-hidden />
          </a>
        </div>
      </footer>
    </main>
  );
}
