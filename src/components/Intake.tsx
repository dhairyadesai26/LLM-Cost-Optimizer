import { ChevronDown, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { type Intake as IntakeData, intakeSchema, MAX_DESCRIPTION } from "../domain/intake";
import { draftCount, type WorkloadLine } from "../domain/workload";
import { Editor, taskLabels } from "./Editor";
import styles from "./intake.module.css";
import { useService } from "./useService";

export type Suggestions = IntakeData["lines"];
const reviewKey = "inferwise:review:v1";
const example =
  "We use GPT-6.3 Astra for 40,000 support chats a month with a long shared prompt. Every night we also classify tickets on Claude Sonnet 5.5, about 200,000 tickets a month.";

function failureMessage(code: unknown) {
  switch (code) {
    case "disabled":
      return "AI is switched off.";
    case "rate_limit":
      return "Too many requests. Try again in 10 minutes.";
    case "daily_limit":
      return "Today's AI budget has been used up. Try again tomorrow.";
    case "timeout":
      return "AI took too long to respond.";
    case "invalid_output":
      return "We couldn't verify the suggested values.";
    case "invalid_input":
      return "Describe a task and include the model and monthly volume if you know them.";
    case "too_large":
      return "The description is too long. Try fewer tasks at a time.";
    default:
      return "AI is unavailable right now.";
  }
}

export function Intake({
  sample,
  onReview,
}: {
  sample: WorkloadLine[];
  onReview: (lines: Suggestions) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const service = useService("intake", expanded);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    request.current?.abort();
    request.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  function reviewSample() {
    onReview(
      sample.map((line) => ({
        ...line,
        inferred: ["inputTokens", "outputTokens", "quality", "prefixPercent", "batchPercent"],
      })),
    );
  }

  async function suggest() {
    if (request.current || !description.trim()) return;
    const controller = new AbortController();
    request.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 16_000);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: description.trim() }),
        signal: controller.signal,
      });
      const body = await response.json();
      if (request.current !== controller) return;
      if (!response.ok) {
        setError(failureMessage(body?.error));
        return;
      }
      const result = intakeSchema.safeParse(body);
      if (result.success) onReview(result.data.lines);
      else setError(failureMessage("invalid_output"));
    } catch {
      if (request.current === controller) {
        setError(failureMessage(controller.signal.aborted ? "timeout" : "unavailable"));
      }
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <details
      className={styles.intake}
      onToggle={(e) => {
        setExpanded(e.currentTarget.open);
        if (!e.currentTarget.open) {
          cancel();
          setBusy(false);
        }
      }}
    >
      <summary>
        <strong>Describe your workload</strong>
        <span>AI suggestions or a sample</span>
        <ChevronDown aria-hidden="true" size={18} />
      </summary>
      <div className={styles.description}>
        {!expanded || service === "checking" ? (
          <p role="status">Checking AI availability…</p>
        ) : service !== "enabled" ? (
          <div className={styles.sample}>
            <p role="status">
              <strong>
                {service === "disabled"
                  ? "AI is switched off."
                  : "We couldn’t check AI availability."}
              </strong>{" "}
              Use the manual form below or try this offline sample.
            </p>
            <blockquote>{example}</blockquote>
            <p>
              These two tasks are filled in ahead of time. You can edit the estimates before
              calculating costs.
            </p>
            <div className={styles.controls}>
              <button className={styles.submit} type="button" onClick={reviewSample}>
                Review offline sample
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.controls}>
              <label htmlFor="description">Workload description</label>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setDescription(description ? "" : example);
                  setError("");
                }}
              >
                {description ? "Clear" : "Use example"}
              </button>
            </div>
            <textarea
              id="description"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setError("");
              }}
              placeholder="We run 40,000 support chats a month on GPT-6.2 Sol. Most replies are about 100 words."
              maxLength={MAX_DESCRIPTION}
              rows={4}
              disabled={busy}
              autoComplete="off"
              aria-describedby="privacy"
            />
            <p id="privacy">
              OpenAI will receive this description. Leave out keys and private details. Your
              estimate stays the same until you confirm the suggested values.
            </p>
            <div className={styles.controls}>
              <span>
                {description.length} / {MAX_DESCRIPTION}
              </span>
              <button
                type="button"
                className={styles.submit}
                onClick={suggest}
                disabled={busy || !description.trim()}
              >
                {busy ? "Reading…" : "Review suggestions"}
              </button>
            </div>
            {error && (
              <p role="alert" className={styles.error}>
                {error} You can use the manual form below.
              </p>
            )}
          </>
        )}
      </div>
    </details>
  );
}

// A reload during an edit should preserve even a blank or out-of-range number.
// Only the full intake schema can approve these rows for pricing.
const pendingLine = intakeSchema.shape.lines.element.extend({
  requests: draftCount,
  inputTokens: draftCount,
  outputTokens: draftCount,
});
const pendingReview = z.strictObject({ lines: z.array(pendingLine).min(1).max(20) });

export function restoreReview() {
  try {
    const saved = sessionStorage.getItem(reviewKey);
    if (saved) return pendingReview.parse(JSON.parse(saved)).lines;
  } catch {
    // A malformed or inaccessible review should never block the manual form.
  }
  return null;
}

export function IntakeReview({
  initial,
  onFinish,
}: {
  initial: Suggestions;
  onFinish: (confirmed?: WorkloadLine[]) => void;
}) {
  const [lines, setLines] = useState(initial);
  const valid = intakeSchema.safeParse({ lines });

  useEffect(() => {
    try {
      sessionStorage.setItem(reviewKey, JSON.stringify({ lines }));
    } catch {
      // Private browsing may disable session storage.
    }
  }, [lines]);

  function finish(confirmed?: WorkloadLine[]) {
    try {
      sessionStorage.removeItem(reviewKey);
    } catch {
      // Continue even if browser storage is unavailable.
    }
    onFinish(confirmed);
  }

  function edit(index: number, values: Partial<WorkloadLine>) {
    setLines(
      lines.map((line, i) =>
        i === index
          ? { ...line, ...values, inferred: line.inferred.filter((key) => !(key in values)) }
          : line,
      ),
    );
  }

  return (
    <div className={styles.review}>
      <div className="intro">
        <div>
          <h1>Review your workloads</h1>
          <p>
            Fields marked “Inferred” are estimates. Check each workload and edit anything that looks
            wrong.
          </p>
        </div>
      </div>
      <div className={styles.rows}>
        {lines.map((line, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: Controlled fields can have duplicate values.
          <article key={index} aria-labelledby={`task-${index}`}>
            <div className={styles.title}>
              <h2 id={`task-${index}`}>
                {index + 1}. {taskLabels[line.task]}
              </h2>
              {lines.length > 1 && (
                <button
                  type="button"
                  className="remove"
                  aria-label={`Remove workload ${index + 1}`}
                  onClick={() => setLines(lines.filter((_, i) => i !== index))}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            <Editor line={line} inferred={line.inferred} change={(fields) => edit(index, fields)} />
          </article>
        ))}
      </div>
      <div className={styles.actions}>
        <p role="status">
          {valid.success
            ? "Calculating replaces your current draft with these workloads."
            : `Check the fields in workload ${Number(valid.error.issues[0]?.path[1]) + 1} to continue.`}
        </p>
        <button type="button" onClick={() => finish()}>
          Cancel review
        </button>
        <button
          type="button"
          className={styles.submit}
          disabled={!valid.success}
          onClick={() => {
            if (valid.success) {
              finish(valid.data.lines.map(({ inferred: _inferred, ...line }) => line));
            }
          }}
        >
          Calculate costs
        </button>
      </div>
    </div>
  );
}
