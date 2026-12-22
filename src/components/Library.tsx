"use client";

import {
  Bookmark,
  Check,
  ChevronLeft,
  Cloud,
  HardDrive,
  LogOut,
  Mail,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { catalog } from "../domain/catalog";
import type { Report } from "../domain/estimate";
import { encodeReport, readReport } from "../domain/share";
import type { WorkloadLine } from "../domain/workload";
import { usd } from "./EstimatePanel";
import styles from "./library.module.css";
import { ReportView } from "./Report";

const storage = "inferwise:library:v1";
const messages: Record<string, string> = {
  rate_limit: "Too many requests. Wait a few minutes before trying again.",
  invalid_code:
    "That code is incorrect or expired. Use the latest code in the browser that requested it.",
  expired: "Your session ended. Sign in again to see your reports.",
  mail_unavailable: "We couldn’t send a code. Try again later or save on this device.",
  full: "You have 20 reports. Remove one to save another.",
  disabled: "Email sign-in is off. You can still save on this device.",
};
type Props = { lines: WorkloadLine[]; report: Report | null; close: () => void };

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

export default function Library({ lines, report, close }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [cloud, setCloud] = useState(false);
  const [device, setDevice] = useState<string[] | null>(null);
  const [account, setAccount] = useState<string[] | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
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

  async function action(
    name: "send" | "verify" | "save" | "remove" | "logout" | "delete",
    value?: string,
  ) {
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
      const body =
        name === "send"
          ? { email: email.trim() }
          : name === "verify"
            ? { code }
            : value
              ? { token: value }
              : {};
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
          setSent(false);
        }
        setFailure(messages[data.error] ?? "We couldn’t complete that request. Please try again.");
        return;
      }
      if (name === "send") {
        setCode("");
        setSent(true);
        setNotice("Check your email for the latest code.");
        return;
      }
      setAccount(data.reports === null ? null : validated(data.reports));
      setSent(false);
      setEmail("");
      setCode("");
      setNotice(
        name === "verify"
          ? "Signed in."
          : name === "save"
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

  return (
    <dialog
      className={detail ? styles.wide : styles.sheet}
      ref={modal}
      onClose={close}
      aria-labelledby="library-title"
    >
      <div className={styles.head}>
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
        <h2 id="library-title">{detail ? "Saved estimate" : "My reports"}</h2>
        <button
          type="button"
          aria-label="Close saved reports"
          onClick={() => modal.current?.close()}
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      {detail ? (
        <ReportView report={detail.report} lines={detail.lines} />
      ) : (
        <>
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
          {list !== null ? (
            <>
              <p className={styles.hint}>
                {cloud
                  ? "Only your account can open this list. Signing out leaves this browser’s local drafts in place."
                  : "Saved in this browser. Anyone using this profile can see these reports. Clearing site data removes them."}
              </p>
              {report && token ? (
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
            <p role="status">Checking email availability…</p>
          ) : !available ? (
            <p role="status">
              Email sign-in is unavailable. Choose This device to save reports in this browser.
            </p>
          ) : (
            <form
              className={styles.form}
              onSubmit={(e) => {
                e.preventDefault();
                void action(sent ? "verify" : "send");
              }}
            >
              <h3>{sent ? "Check your inbox" : "Save reports across devices"}</h3>
              {sent ? (
                <>
                  <p>
                    Enter the 8-digit code sent to {email}. It expires in 10 minutes and works once
                    in this browser.
                  </p>
                  <label>
                    Sign-in code
                    <input
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      pattern="[0-9]{8}"
                      required
                      maxLength={8}
                      disabled={busy}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                  </label>
                </>
              ) : (
                <>
                  <p>
                    We’ll send a one-time code. Your first sign-in creates a private account.
                    Reports stay on this device until you save them to your account.
                  </p>
                  <label>
                    Email address
                    <input
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      value={email}
                      required
                      disabled={busy}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                </>
              )}
              <button className={styles.submit} disabled={busy} type="submit">
                <Mail size={17} aria-hidden />
                {busy ? "Please wait…" : sent ? "Verify and sign in" : "Send code"}
              </button>
              {sent && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    reset();
                    setCode("");
                    setSent(false);
                  }}
                >
                  Change email or request a new code
                </button>
              )}
            </form>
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
