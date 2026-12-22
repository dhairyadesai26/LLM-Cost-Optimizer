"use client";

import { ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { passwordMaximum, passwordMinimum } from "../domain/auth";
import styles from "./auth.module.css";

type Props = {
  initial: "signup" | "login";
  complete: (reports: string[]) => void;
};

const messages: Record<string, string> = {
  rate_limit: "Too many attempts. Wait 10 minutes and try again.",
  bad_login: "The email or password didn’t match. Please try again.",
  unavailable_address: "We couldn’t create that account. If you already have one, log in.",
  invalid_input: "Enter a valid email and a password of 15 to 128 characters.",
};

export default function AuthForm({ initial, complete }: Props) {
  const [signup, setSignup] = useState(initial === "signup");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <form
      method="post"
      className={styles.auth}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const fields = new FormData(e.currentTarget);
        const email = String(fields.get("email")).trim();
        const password = String(fields.get("password"));
        if (Array.from(password).length < passwordMinimum || !password.trim()) {
          setMessage(
            "Choose a password with at least 15 characters, including a non-space character.",
          );
          return;
        }
        if (signup && password !== fields.get("confirm")) {
          setMessage("Passwords don’t match. Check both entries.");
          return;
        }
        setBusy(true);
        setMessage("");
        try {
          const result = await fetch("/api/account", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: signup ? "signup" : "login", email, password }),
            redirect: "error",
            signal: AbortSignal.timeout(15000),
            cache: "no-store",
          });
          const data = await result.json();
          if (result.ok && Array.isArray(data.reports)) complete(data.reports);
          else
            setMessage(
              messages[data.error] ??
                "Sign-in is unavailable right now. You can still use the calculator.",
            );
        } catch {
          setMessage("Connection interrupted. Please try logging in again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className={styles.mark} aria-hidden="true" />
      <h3>{signup ? "Create your account" : "Welcome back"}</h3>
      <p>
        {signup
          ? "Save and compare your LLM cost estimates across devices."
          : "Log in to open your saved reports on this device."}
      </p>
      <label htmlFor="auth-email">Email address</label>
      <input
        type="email"
        id="auth-email"
        name="email"
        required
        autoComplete="username"
        maxLength={254}
        placeholder="you@company.com"
        disabled={busy}
      />
      <label htmlFor="auth-password">Password</label>
      <div className={styles.password}>
        <input
          id="auth-password"
          name="password"
          key={signup ? "new" : "old"}
          type={shown ? "text" : "password"}
          required
          minLength={passwordMinimum}
          maxLength={passwordMaximum}
          autoComplete={signup ? "new-password" : "current-password"}
          placeholder={signup ? "At least 15 characters" : "Enter your password"}
          disabled={busy}
        />
        <button
          type="button"
          aria-label={shown ? "Hide password" : "Show password"}
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {signup && (
        <>
          <label htmlFor="auth-confirm">Confirm password</label>
          <input
            id="auth-confirm"
            name="confirm"
            type={shown ? "text" : "password"}
            required
            minLength={passwordMinimum}
            maxLength={passwordMaximum}
            autoComplete="new-password"
            disabled={busy}
          />
          <small>
            <LockKeyhole size={14} aria-hidden />
            Use a password manager. Email reset is unavailable.
          </small>
        </>
      )}
      {message && <div role="alert">{message}</div>}
      <button type="submit" disabled={busy} className={styles.primary}>
        {busy ? "Please wait…" : signup ? "Create account" : "Log in"}
        <ArrowRight size={18} aria-hidden />
      </button>
      <div className={styles.toggle}>
        {signup ? "Already have an account?" : "New to InferWise?"}{" "}
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setSignup(!signup);
            setMessage("");
            setShown(false);
          }}
        >
          {signup ? "Log in" : "Sign up"}
        </button>
      </div>
    </form>
  );
}
