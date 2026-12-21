import { ChevronDown, Copy, Mail, X } from "lucide-react";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import type { Report } from "../domain/estimate";
import { spendBands } from "../domain/lead";
import styles from "./lead.module.css";
import { useService } from "./useService";

const offers = {
  call: {
    action: "Request a call",
    consent: "Ask Meterline to contact me about a call.",
    submit: "Send report and request a call",
    saved: "Your request for a call is saved.",
  },
  "price-alert": {
    action: "Get price alerts",
    consent: "Tell me when prices drop for these models.",
    submit: "Send report and sign up",
    saved: "You signed up for price alerts.",
  },
};

function message(code: unknown) {
  switch (code) {
    case "disabled":
      return "Email is switched off. Copy the link to keep your report.";
    case "rate_limit":
      return "Too many requests. Try again in 10 minutes.";
    case "too_large":
      return "Your details are too long. Shorten them and try again.";
    case "invalid_input":
      return "Check your email address and work details, then try again.";
    case "unavailable":
      return "Email is unavailable right now. Copy the link to keep your report.";
    case "mail_unconfirmed":
      return "Your details were saved, but we couldn't confirm the email. Copy the link below.";
    default:
      return "We couldn't confirm your request. Check your inbox or copy the link below.";
  }
}

type Props = { token: string; followUp: Report["followUp"] };

function ReportLink({ token }: { token: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");
  const link = new URL(`/r/${token}`, window.location.origin).href;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setNotice("Link copied.");
    } catch {
      input.current?.focus();
      input.current?.select();
      setNotice("Copy the selected link from the text field.");
    }
  }

  return (
    <>
      <label>
        Copy report link
        <input
          ref={input}
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          onClick={(e) => e.currentTarget.select()}
        />
      </label>
      <button type="button" className={styles.send} onClick={copy}>
        <Copy size={17} aria-hidden="true" /> Copy link
      </button>
      {notice && <p role="status">{notice}</p>}
    </>
  );
}

export function LeadForm({ token, followUp }: Props) {
  const offer = followUp === "save" ? null : offers[followUp];
  const modal = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [optIn, setOptIn] = useState(false);
  const [status, setStatus] = useState<"closed" | "ready" | "sending" | "accepted">("closed");
  const [error, setError] = useState("");
  const service = useService("leads", status !== "closed");
  const sending = status === "sending";

  useEffect(() => () => request.current?.abort(), []);

  function open(wantsContact: boolean) {
    setError("");
    setOptIn(wantsContact);
    setStatus("ready");
    modal.current?.showModal();
  }

  function close() {
    request.current?.abort();
    request.current = null;
    setStatus("closed");
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => fields.get(key)?.toString().trim() || undefined;
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 16_000);
    setStatus("sending");
    setError("");
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          email: read("email"),
          company: read("company"),
          role: read("role"),
          spendBand: read("spendBand"),
          interest: offer && optIn ? followUp : "report",
        }),
        signal: controller.signal,
        redirect: "error",
      });
      const result = await response.json();
      if (request.current !== controller) return;
      if (response.ok && result?.status === "accepted") {
        setStatus("accepted");
        return;
      }
      setError(message(result?.error));
    } catch {
      if (request.current !== controller) return;
      setError(message(null));
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) request.current = null;
    }
    setStatus("ready");
  }

  return (
    <div className={styles.actions}>
      <button
        type="button"
        aria-haspopup="dialog"
        className={styles.send}
        onClick={() => open(false)}
      >
        <Mail size={17} aria-hidden="true" /> Email report
      </button>
      {offer && (
        <button
          type="button"
          aria-haspopup="dialog"
          className={styles.extra}
          onClick={() => open(true)}
        >
          {offer.action}
        </button>
      )}
      <dialog className={styles.modal} ref={modal} onClose={close} aria-labelledby="email-title">
        <div className={styles.title}>
          <h2 id="email-title">
            {service === "disabled" || service === "unknown"
              ? "Keep your report"
              : "Email your report"}
          </h2>
          <button type="button" aria-label="Close" onClick={() => modal.current?.close()}>
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        {status === "accepted" ? (
          <div role="status" className={styles.success}>
            Your report email is queued. {optIn && offer?.saved}
          </div>
        ) : status === "closed" ? null : service === "checking" ? (
          <p role="status">Checking email availability…</p>
        ) : service !== "enabled" ? (
          <div className={styles.offline}>
            <p role="status">
              <strong>
                {service === "disabled"
                  ? "Email is switched off."
                  : "We couldn’t check email availability."}
              </strong>{" "}
              {optIn && followUp === "call"
                ? "No call was requested."
                : optIn && followUp === "price-alert"
                  ? "You haven’t signed up for alerts."
                  : "Copy the public link to save your report."}
            </p>
            <p>
              Anyone with the link can see your models, usage and costs. The link contains no
              contact details.
            </p>
            <ReportLink token={token} />
          </div>
        ) : (
          <form method="post" onSubmit={submit}>
            <p id="email-privacy">
              We save your details with this request. Anyone with the link can see your usage and
              costs. Your contact details stay private.
            </p>
            <fieldset disabled={sending}>
              <label>
                Email address
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  aria-describedby="email-privacy"
                />
              </label>
              <details>
                <summary>
                  Work details (optional) <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <div className={styles.work}>
                  <label>
                    Company name
                    <input type="text" name="company" autoComplete="organization" maxLength={100} />
                  </label>
                  <label>
                    Role
                    <input
                      type="text"
                      name="role"
                      autoComplete="organization-title"
                      maxLength={80}
                    />
                  </label>
                  <label>
                    Monthly LLM spend
                    <select name="spendBand">
                      <option value="">Prefer not to say</option>
                      {spendBands.map((band) => (
                        <option key={band}>{band}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </details>
              {offer && (
                <label className={styles.optIn}>
                  <input
                    type="checkbox"
                    checked={optIn}
                    onChange={(e) => setOptIn(e.target.checked)}
                  />
                  {offer.consent}
                </label>
              )}
              <button type="submit" className={styles.send}>
                {sending ? "Sending…" : optIn && offer ? offer.submit : "Send report"}
              </button>
            </fieldset>
            {error && (
              <div className={styles.failure}>
                <div role="alert">{error}</div>
                <ReportLink token={token} />
              </div>
            )}
          </form>
        )}
      </dialog>
    </div>
  );
}
