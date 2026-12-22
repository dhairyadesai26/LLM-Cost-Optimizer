"use client";

import { Bookmark, Check, ChevronLeft, Cloud, HardDrive, LogOut, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { catalog } from "../domain/catalog";
import type { Report } from "../domain/estimate";
import { encodeReport, readReport } from "../domain/share";
import type { WorkloadLine } from "../domain/workload";
import AuthForm from "./AuthForm";
import { usd } from "./EstimatePanel";
import styles from "./library.module.css";
import { ReportView } from "./Report";

const storage = "inferwise:library:v1";
const messages: Record<string, string> = {
  rate_limit: "Too many requests. Wait a few minutes before trying again.",
  expired: "Your session ended. Sign in again to see your reports.",
  full: "You have 20 reports. Remove one to save another.",
  disabled: "Sign-in is off. You can still save on this device.",
};
type Props = {
  lines: WorkloadLine[];
  report: Report | null;
  close: () => void;
  initial?: "login" | "signup" | "account";
  onStatus?: (signedIn: boolean) => void;
};

function validated(items: unknown): string[] {
  if (
    !Array.isArray(items) ||
    items.length > 20 ||
    !items.every((x) => typeof x === "string" && readReport(x))
  )
    throw Error("invalid");
  return items;
}

function sameEstimate(a: string, b: string) {
  // Each share token carries a different random ID. Compare the validated workload instead.
  const x = readReport(a),
    y = readReport(b);
  return !!(
    x &&
    y &&
    JSON.stringify([x.lines, x.report.scenario]) === JSON.stringify([y.lines, y.report.scenario])
  );
}

export default function Library({ lines, report, close, initial, onStatus }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [cloud, setCloud] = useState(!!initial);
  const [device, setDevice] = useState<string[] | null>(null);
  const [account, setAccount] = useState<string[] | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [token] = useState(() => {
    try {
      return report ? encodeReport(lines, report.scenario) : null;
    } catch {
      return null;
    }
  });
  const list = cloud ? account : device;
  const saved = token && list?.some((x) => sameEstimate(x, token));
  const detail = selected ? readReport(selected) : null;

  useEffect(() => {
    const el = modal.current;
    el?.showModal();
    try {
      setDevice(validated(JSON.parse(localStorage.getItem(storage) ?? "[]")));
    } catch {
      setDevice(null);
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5500);
    let closed = false;
    fetch("/api/account", {
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
      referrerPolicy: "no-referrer",
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (closed) return;
        setAvailable(data.enabled === true);
        if (data.enabled === true && Array.isArray(data.reports))
          setAccount(validated(data.reports));
      })
      .catch(() => {
        if (!closed) setAvailable(false);
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      closed = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, []);

  function reset() {
    setNotice("");
    setFailure("");
    setRemove(null);
  }

  async function action(name: "save" | "remove" | "logout" | "delete", value?: string) {
    if (busy) return;
    reset();
    if (!cloud && value && device) {
      try {
        const next = name === "save" ? [value, ...device] : device.filter((x) => x !== value);
        if (next.length > 20) {
          setFailure(messages.full ?? "Library full.");
          return;
        }
        localStorage.setItem(storage, JSON.stringify(next));
        setDevice(next);
        setNotice(name === "save" ? "Saved on this device." : "Report removed.");
      } catch {
        setFailure("This browser couldn’t save your changes. Check site storage.");
      }
      return;
    }
    setBusy(true);
    try {
      const body = value ? { token: value } : {};
      const res = await fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: name, ...body }),
        signal: AbortSignal.timeout(15000),
        redirect: "error",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.error === "expired") {
          setAccount(null);
          onStatus?.(false);
        }
        setFailure(messages[data.error] ?? "We couldn’t complete that request. Please try again.");
        return;
      }
      setAccount(data.reports === null ? null : validated(data.reports));
      onStatus?.(data.reports !== null);
      setNotice(
        name === "save"
          ? "Saved to your account."
          : name === "remove"
            ? "Report removed."
            : name === "delete"
              ? "Account deleted."
              : "Signed out.",
      );
    } catch {
      setFailure("The server didn’t respond. Reopen My reports to check before trying again.");
    } finally {
      setBusy(false);
    }
  }

  const authOnly = initial && cloud && account === null;
  return (
    <dialog
      className={detail ? styles.wide : styles.sheet}
      ref={modal}
      onClose={close}
      aria-labelledby="library-title"
    >
      <div className={styles.head} data-auth={authOnly ? "true" : undefined}>
        {detail ? (
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              reset();
            }}
          >
            <ChevronLeft size={18} aria-hidden />
            Back
          </button>
        ) : null}
        <h2 className={authOnly ? styles.sr : undefined} id="library-title">
          {authOnly ? "InferWise account" : detail ? "Saved estimate" : "My reports"}
        </h2>
        <button
          type="button"
          aria-label={authOnly ? "Close sign in" : "Close saved reports"}
          onClick={() => modal.current?.close()}
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      {detail ? (
        <ReportView report={detail.report} lines={detail.lines} />
      ) : (
        <>
          {!authOnly && (
            <fieldset className={styles.switcher} aria-label="Save location">
              <button
                type="button"
                disabled={busy}
                aria-pressed={!cloud}
                onClick={() => {
                  reset();
                  setCloud(false);
                }}
              >
                <HardDrive size={16} aria-hidden />
                This device
              </button>
              <button
                type="button"
                disabled={busy}
                aria-pressed={cloud}
                onClick={() => {
                  reset();
                  setCloud(true);
                }}
              >
                <Cloud size={16} aria-hidden />
                {account ? "My account" : "Sign in"}
              </button>
            </fieldset>
          )}
          {list !== null ? (
            <>
              <p className={styles.hint}>
                {cloud
                  ? "Only your account can open this list. Signing out leaves this browser’s local drafts in place."
                  : "Saved in this browser. Anyone using this profile can see these reports. Clearing site data removes them."}
              </p>
              {initial ? (
                <a className={styles.start} href="/calculator">
                  Open calculator →
                </a>
              ) : report && token ? (
                <div className={styles.current}>
                  <div>
                    <span>Current monthly savings</span>
                    <strong>{usd(report.monthlySavings)}</strong>
                  </div>
                  <button
                    type="button"
                    disabled={busy || !!saved}
                    onClick={() => action("save", token)}
                  >
                    {saved ? <Check size={17} aria-hidden /> : <Bookmark size={17} aria-hidden />}
                    {saved ? "Saved" : "Save report"}
                  </button>
                </div>
              ) : (
                <p>Finish a valid estimate to save it here.</p>
              )}
              <div className={styles.rowTitle}>
                <h3>Saved reports</h3>
                <span>{list.length} / 20</span>
              </div>
              {list.length === 0 ? (
                <p className={styles.empty}>Your first saved estimate will appear here.</p>
              ) : (
                <ul className={styles.list}>
                  {list.map((item, i) => {
                    const entry = readReport(item);
                    if (!entry) return null;
                    const first = catalog.find((m) => m.id === entry.lines[0]?.modelId)?.name;
                    return (
                      <li key={item}>
                        <button
                          type="button"
                          className={styles.open}
                          disabled={busy}
                          onClick={() => {
                            reset();
                            setSelected(item);
                            modal.current?.scrollTo(0, 0);
                          }}
                        >
                          <b>
                            {first}
                            {entry.lines.length > 1 ? ` + ${entry.lines.length - 1} more` : ""}
                          </b>
                          <span>
                            {usd(entry.report.current)} → {usd(entry.report.optimized)} / month
                          </span>
                        </button>
                        {remove === item ? (
                          <>
                            <button type="button" onClick={() => setRemove(null)}>
                              Cancel
                            </button>
                            <button
                              type="button"
                              className={styles.danger}
                              onClick={() => action("remove", item)}
                            >
                              Remove
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`Remove saved report ${i + 1}`}
                            onClick={() => setRemove(item)}
                          >
                            <Trash2 size={17} aria-hidden />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className={styles.hint}>
                Figures use the latest prices in InferWise. Shared links stay available after
                removal.
              </p>
              {cloud && (
                <div className={styles.footer}>
                  {remove === "account" ? (
                    <>
                      <p>
                        Delete your account and all saved reports on it? This signs you out
                        everywhere. Separate email requests and shared links remain.
                      </p>
                      <button type="button" onClick={reset}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className={styles.danger}
                        onClick={() => action("delete")}
                      >
                        Delete permanently
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" disabled={busy} onClick={() => action("logout")}>
                        <LogOut size={16} aria-hidden />
                        Sign out
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className={styles.danger}
                        onClick={() => setRemove("account")}
                      >
                        Delete account
                      </button>
                    </>
                  )}
                </div>
              )}
            </>
          ) : !cloud ? (
            <p role="alert">Saved reports couldn’t be read. Check your browser storage settings.</p>
          ) : available === null ? (
            <p role="status">Checking sign-in…</p>
          ) : !available ? (
            <p role="status">
              {initial
                ? "Sign-in is unavailable. You can still use the calculator."
                : "Sign-in is unavailable. Choose This device to save reports in this browser."}
            </p>
          ) : (
            <AuthForm
              initial={initial === "signup" && !notice ? "signup" : "login"}
              complete={(reports) => {
                setAccount(validated(reports));
                setNotice("Signed in.");
                onStatus?.(true);
              }}
            />
          )}
          {notice && (
            <p role="status" className={styles.notice}>
              {notice}
            </p>
          )}
          {failure && (
            <p role="alert" className={styles.danger}>
              {failure}
            </p>
          )}
        </>
      )}
    </dialog>
  );
}
