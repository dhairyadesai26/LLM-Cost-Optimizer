"use client";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  Layers,
  Play,
  TrendingDown,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import styles from "../app/landing.module.css";
import type { Report } from "../domain/estimate";
import type { WorkloadLine } from "../domain/workload";

const Library = dynamic(() => import("./Library"));
type Mode = "signup" | "login" | "account";

export function AccountNav() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [signed, setSigned] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    async function refresh() {
      try {
        const result = await fetch("/api/account", { cache: "no-store", signal: ctrl.signal });
        if (result.ok && !ctrl.signal.aborted)
          setSigned(Array.isArray((await result.json()).reports));
      } catch {
        /* The calculator works independently of the account service. */
      }
    }
    void refresh();
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      ctrl.abort();
    };
  }, []);
  return (
    <>
      <div className={styles.account}>
        {signed ? (
          <button type="button" className={styles.join} onClick={() => setMode("account")}>
            <Bookmark size={16} aria-hidden />
            My reports
          </button>
        ) : (
          <>
            <button type="button" onClick={() => setMode("login")}>
              Log in
            </button>
            <button type="button" className={styles.join} onClick={() => setMode("signup")}>
              Sign up <ArrowUpRight size={16} aria-hidden />
            </button>
          </>
        )}
      </div>
      {mode && (
        <Library
          initial={mode}
          lines={[]}
          report={null}
          onStatus={setSigned}
          close={() => setMode(null)}
        />
      )}
    </>
  );
}

export function Demo() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [play, setPlay] = useState(false);
  return (
    <>
      <button
        type="button"
        className={styles.demo}
        onClick={() => {
          dialog.current?.showModal();
          setPlay(true);
        }}
      >
        <span>
          <Play fill="currentColor" size={11} aria-hidden />
        </span>
        Watch demo
      </button>
      <dialog
        className={styles.movie}
        ref={dialog}
        aria-label="InferWise walkthrough"
        onClose={() => setPlay(false)}
      >
        <div>
          <b>InferWise in 73 seconds</b>
          <button type="button" aria-label="Close video" onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden />
          </button>
        </div>
        {play && (
          <video
            autoPlay
            controls
            muted
            playsInline
            src="/demo.mp4"
            aria-label="Captioned walkthrough of an example estimate"
          />
        )}
      </dialog>
    </>
  );
}

type Example = Pick<
  Report,
  "current" | "optimized" | "monthlySavings" | "annualSavings" | "scenario"
> & { name: string; lines: WorkloadLine[] };
const price = new Intl.NumberFormat("en-US", { currency: "USD", style: "currency" });
export function SavingsPreview({ examples }: { examples: Example[] }) {
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const sample = examples[index];
  if (!sample) return null;
  const ratio = sample.optimized / sample.current;
  async function open(value: Example) {
    setBusy(true);
    setError(false);
    try {
      const { encodeReport } = await import("../domain/share");
      window.location.assign(`/r/${encodeReport(value.lines, value.scenario)}`);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Example estimate" className={styles.card}>
      <div className={styles.cardHeader}>
        <span>
          <Layers size={17} aria-hidden /> Savings preview
        </span>
        <label className={styles.pick}>
          <select
            aria-label="Example workload"
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
          >
            {examples.map((ex, i) => (
              <option key={ex.name} value={i}>
                {ex.name}
              </option>
            ))}
          </select>
          <ChevronDown size={14} aria-hidden />
        </label>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <div className={styles.saving}>
          <strong>{price.format(sample.monthlySavings)}</strong>
          <span>
            <TrendingDown size={16} aria-hidden />
            {((1 - ratio) * 100).toFixed(1)}%
          </span>
        </div>
        <p>Estimated monthly savings</p>
        <div className={styles.flow}>
          <svg viewBox="0 0 400 115" preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient id="current-flow" x1="0%" x2="100%">
                <stop stopColor="#1d9282" />
                <stop offset="1" stopColor="#0c6d50" />
              </linearGradient>
              <linearGradient id="fill-flow" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop stopColor="#43c9a1" stopOpacity=".38" />
                <stop offset="1" stopColor="#43c9a1" stopOpacity=".02" />
              </linearGradient>
            </defs>
            <path
              d={`M5 7 C180 7 209 ${108 - 101 * ratio} 395 ${108 - 101 * ratio} V108 H5 Z`}
              fill="url(#fill-flow)"
            />
            {Array.from({ length: 25 }, (_, i) => {
              const y = 7 + (i * 101) / 24,
                end = 108 - (108 - y) * ratio;
              return (
                <path
                  key={y}
                  d={`M5 ${y} C180 ${y} 209 ${end} 395 ${end}`}
                  stroke="url(#current-flow)"
                  strokeWidth={i ? 1 : 3}
                  opacity={i ? 0.46 - i * 0.01 : 1}
                  fill="none"
                />
              );
            })}
            <path d="M5 8V108 M395 8V108" strokeDasharray="3 4" stroke="#608c81" opacity=".58" />
            <path d="M5 108H395" stroke="#aacfc4" />
            <g fill="#087763" stroke="#fff" strokeWidth="2">
              <circle cx="5" cy="7" r="5" />
              <circle cx="395" cy={108 - 101 * ratio} r="5" />
            </g>
          </svg>
          <div className={styles.amounts}>
            <span>
              Current spend<b>{price.format(sample.current)}</b>
            </span>
            <span>
              Optimized spend<b>{price.format(sample.optimized)}</b>
            </span>
          </div>
        </div>
      </div>
      <button type="button" disabled={busy} className={styles.report} onClick={() => open(sample)}>
        View sample report <ArrowRight size={17} aria-hidden />
      </button>
      {error && <p role="alert">Couldn’t open the sample. Try the calculator instead.</p>}
    </section>
  );
}
