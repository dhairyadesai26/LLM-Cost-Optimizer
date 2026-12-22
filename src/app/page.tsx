"use client";

import {
  ArrowUpRight,
  Bookmark,
  BookOpen,
  ChevronDown,
  CircleHelp,
  CodeXml,
  FileText,
  Layers,
  MessageCircle,
  Plus,
  RotateCcw,
  Settings2,
  Trash2,
  Waypoints,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { Editor, Slider, taskLabels } from "../components/Editor";
import { EstimatePanel, usd } from "../components/EstimatePanel";
import { Intake, IntakeReview, restoreReview, type Suggestions } from "../components/Intake";
import { catalog } from "../domain/catalog";
import { estimate } from "../domain/estimate";
import { draftSchema, type WorkloadLine, workloadSchema } from "../domain/workload";

const DetailedReport = dynamic(() => import("../components/DetailedReport"), {
  loading: () => <p role="status">Opening your report…</p>,
});
const Library = dynamic(() => import("../components/Library"), {
  loading: () => (
    <p className="library-loading" role="status">
      Opening saved reports…
    </p>
  ),
});

const example: WorkloadLine[] = [
  {
    modelId: "gpt-6.3-astra",
    requests: 40000,
    inputTokens: 6000,
    outputTokens: 450,
    task: "chat",
    quality: "frontier",
    prefixPercent: 70,
    batchPercent: 20,
  },
  {
    modelId: "claude-sonnet-5-5",
    requests: 200000,
    inputTokens: 500,
    outputTokens: 24,
    task: "extraction",
    quality: "balanced",
    prefixPercent: 0,
    batchPercent: 100,
  },
];
const defaults = { easyPercent: 20, hitPercent: 80, peakPercent: 100 };
const emptyLine: WorkloadLine = {
  modelId: "gpt-6.2-sol",
  requests: Number.NaN,
  inputTokens: Number.NaN,
  outputTokens: Number.NaN,
  task: "chat",
  quality: "balanced",
  prefixPercent: 0,
  batchPercent: 0,
};
const storageKey = "inferwise:workloads:v1";
const validLines = workloadSchema(catalog.map((model) => model.id));
const savedForm = z.object({
  lines: draftSchema(catalog.map((model) => model.id)),
  scenario: z.object({
    easyPercent: z.int().min(0).max(50),
    hitPercent: z.int().min(0).max(100),
    peakPercent: z.int().min(0).max(100),
  }),
  sample: z.boolean(),
});
const icons = {
  chat: MessageCircle,
  extraction: Layers,
  summary: FileText,
  code: CodeXml,
  rag: BookOpen,
  agent: Waypoints,
};
const repo = "https://github.com/dhairyadesai26/LLM-Cost-Optimizer";

export default function Page() {
  const [lines, setLines] = useState(example);
  const [active, setActive] = useState(0);
  const [scenario, setScenario] = useState(defaults);
  const [sample, setSample] = useState(true);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [showReport, setShowReport] = useState(false);
  const [review, setReview] = useState<Suggestions | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const valid = useMemo(() => validLines.safeParse(lines), [lines]);
  const report = useMemo(
    () => (!review && valid.success ? estimate(valid.data, catalog, scenario) : null),
    [review, valid, scenario],
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const form = savedForm.parse(JSON.parse(saved));
        setLines(form.lines);
        setScenario(form.scenario);
        setSample(form.sample);
      }
    } catch {
      setNotice("Could not load saved values. The example is shown.");
    }
    setReview(restoreReview());
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ lines, scenario, sample }));
    } catch {
      setNotice("Browser storage is unavailable. Your changes will last until you reload.");
    }
  }, [lines, scenario, sample, ready]);

  function patch(index: number, fields: Partial<WorkloadLine>) {
    setSample(false);
    setLines(lines.map((row, i) => (i === index ? { ...row, ...fields } : row)));
  }
  function add() {
    setLines([...lines, emptyLine]);
    setSample(false);
    setActive(lines.length);
  }
  function remove(index: number) {
    setSample(false);
    setLines(lines.filter((_, i) => i !== index));
    setActive(active > index ? active - 1 : Math.min(active, lines.length - 2));
  }
  function switchView(show: boolean) {
    setShowReport(show);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => document.querySelector("main")?.focus({ preventScroll: true }));
  }

  function finishReview(confirmed?: WorkloadLine[]) {
    if (confirmed) {
      setLines(confirmed);
      setActive(0);
      setSample(false);
    }
    setReview(null);
    switchView(false);
  }

  return (
    <>
      <header className="nav">
        <div className="wrap">
          <a className="brand" href="/" aria-label="InferWise home">
            <span aria-hidden="true" />
            InferWise
          </a>
          <nav aria-label="Product">
            <button
              type="button"
              className="help-button"
              aria-label="How it works"
              onClick={() => dialog.current?.showModal()}
            >
              <CircleHelp size={17} aria-hidden="true" />
              <span>How it works</span>
            </button>
            <a
              className="sources"
              href={`${repo}/blob/main/PRICING_SOURCES.md`}
              target="_blank"
              rel="noreferrer"
            >
              Pricing sources <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <a className="git" href={repo} target="_blank" rel="noreferrer">
              <CodeXml size={17} aria-hidden="true" />
              GitHub
            </a>
            <button
              className="my-reports"
              type="button"
              aria-haspopup="dialog"
              onClick={() => setLibraryOpen(true)}
            >
              <Bookmark size={16} aria-hidden="true" /> My reports
            </button>
          </nav>
        </div>
      </header>
      {libraryOpen && <Library lines={lines} report={report} close={() => setLibraryOpen(false)} />}
      <main tabIndex={-1} className="wrap">
        {review ? (
          <IntakeReview initial={review} onFinish={finishReview} />
        ) : showReport && report ? (
          <DetailedReport report={report} lines={lines} onEdit={() => switchView(false)} />
        ) : (
          <>
            <div className="intro">
              <div>
                <h1>Estimate your LLM savings</h1>
                <p>
                  Compare {catalog.length} models across 6 providers. See what you could save on
                  each task.
                </p>
              </div>
              <button
                type="button"
                className="reset"
                onClick={() => {
                  if (sample || window.confirm("Replace these workloads with the two examples?")) {
                    setLines(sample ? [emptyLine] : example);
                    setSample(!sample);
                    setActive(0);
                    setScenario(defaults);
                  }
                }}
              >
                <RotateCcw size={16} aria-hidden="true" />
                {sample ? "Clear example data" : "Load example"}
              </button>
            </div>
            {notice && <p role="status">{notice}</p>}
            <div className="workspace">
              <section className="workloads" aria-label="Workload editor">
                <Intake
                  sample={example}
                  onReview={(rows) => {
                    setReview(rows);
                    switchView(false);
                  }}
                />
                <div className="panel-top">
                  <h2>
                    Workloads <span>{lines.length}</span>
                  </h2>
                  <button type="button" className="add" onClick={add} disabled={lines.length >= 20}>
                    <Plus size={17} aria-hidden="true" />
                    Add workload
                  </button>
                </div>
                {lines.map((row, i) => {
                  const model = catalog.find((m) => m.id === row.modelId);
                  const Icon = icons[row.task];
                  const result = report?.lines[i];
                  const open = active === i;
                  return (
                    <section
                      // biome-ignore lint/suspicious/noArrayIndexKey: All fields are controlled by row position and equal rows are allowed.
                      key={i}
                      className={open ? "row expanded" : "row"}
                    >
                      <div className="row-top">
                        <button
                          className="toggle"
                          type="button"
                          aria-expanded={open}
                          aria-controls={`row${i}`}
                          onClick={() => setActive(open ? -1 : i)}
                        >
                          <span className={`task-icon ${row.task}`}>
                            <Icon size={19} aria-hidden="true" />
                          </span>
                          <span className="row-label">
                            <strong>{taskLabels[row.task]}</strong>
                            <small>
                              {model?.name} ·{" "}
                              {Number.isFinite(row.requests)
                                ? row.requests.toLocaleString("en-US")
                                : "—"}{" "}
                              requests/mo
                            </small>
                          </span>
                          {result && <b>{usd(result.current)}</b>}
                          <ChevronDown aria-hidden="true" size={18} />
                        </button>
                        {lines.length > 1 && (
                          <button
                            type="button"
                            className="remove"
                            aria-label={`Remove workload ${i + 1}`}
                            onClick={() => remove(i)}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <div id={`row${i}`} hidden={!open}>
                        {open && <Editor line={row} change={(fields) => patch(i, fields)} />}
                      </div>
                    </section>
                  );
                })}
                {!valid.success && (
                  <p role="status" className="hint">
                    Complete workload {Number(valid.error.issues[0]?.path[0]) + 1} to see the
                    estimate.
                  </p>
                )}
                <details className="settings">
                  <summary>
                    <Settings2 size={17} aria-hidden="true" />
                    Calculation settings <ChevronDown size={16} aria-hidden="true" />
                  </summary>
                  <p>
                    Try a different estimate if you know how often cache reads succeed, how many
                    tasks are easy or when your DeepSeek traffic runs.
                  </p>
                  <div className="fields">
                    {(["hitPercent", "easyPercent", "peakPercent"] as const).map((key, i) => (
                      <Slider
                        key={key}
                        label={["Cache hit rate", "Easy requests", "DeepSeek peak share"][i] ?? key}
                        max={key === "easyPercent" ? 50 : 100}
                        value={scenario[key]}
                        change={(value) => {
                          setSample(false);
                          setScenario({ ...scenario, [key]: value });
                        }}
                      />
                    ))}
                  </div>
                </details>
              </section>
              <EstimatePanel report={report} openReport={() => switchView(true)} />
            </div>
          </>
        )}
      </main>
      <footer className="wrap">
        <span>InferWise &nbsp;·&nbsp; Smarter Inference. Lower Costs. Better Performance.</span>
        <a href={`${repo}/blob/main/MODEL_TIERS.md`} target="_blank" rel="noreferrer">
          How we rank models <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </footer>
      <dialog ref={dialog} aria-labelledby="help">
        <h2 id="help">How it works</h2>
        <p>
          Enter your own figures or open “Describe your workload”. When AI is available, it suggests
          values from your description. When it’s off, you can try an editable sample. Check the
          estimates before you calculate.
        </p>
        <p>
          Start with one task per workload. Use monthly requests and the average billed tokens per
          request. Include reasoning tokens in the output.
        </p>
        <p>
          <b>Repeated input</b> is the part at the start of each request that stays exactly the
          same, such as your system prompt. Only that part can earn a cache discount.
        </p>
        <p>
          <b>Can wait 24 hours</b> is the share of requests you can send in a batch. An overnight
          tagging job might be 100%. A live chat is usually 0%.
        </p>
        <p>
          We compare a full switch with routing only easy requests to a smaller model. We apply
          cache and batch prices to the winning plan. Test a few real answers before switching.
        </p>
        <p>The form saves edits in this browser. No account or email is needed.</p>
        <form method="dialog">
          <button className="primary" type="submit">
            Got it
          </button>
        </form>
      </dialog>
    </>
  );
}
