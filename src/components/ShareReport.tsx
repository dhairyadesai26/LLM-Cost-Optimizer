"use client";

import { ArrowUpRight, Check, Copy, Share2, X } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";
import styles from "./share.module.css";

export function ShareReport({ token }: { token: string }) {
  const modal = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [status, setStatus] = useState<"ready" | "copied" | "manual">("ready");

  function open() {
    setLink(new URL(`/r/${token}`, window.location.origin).href);
    setStatus("ready");
    modal.current?.showModal();
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setStatus("copied");
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus("manual");
    }
  }
  return (
    <>
      <button className={styles.action} type="button" onClick={open} aria-haspopup="dialog">
        <Share2 size={17} aria-hidden="true" /> Share report
      </button>
      <dialog
        ref={modal}
        className={styles.modal}
        aria-labelledby="share-title"
        aria-describedby="share-privacy"
      >
        <div className={styles.title}>
          <h2 id="share-title">Share your report</h2>
          <button type="button" onClick={() => modal.current?.close()} aria-label="Close">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p id="share-privacy">
          Anyone with the link can see your models, usage and costs. Your email and company name
          stay private.
        </p>
        {link && (
          <Image
            unoptimized
            width={1200}
            height={630}
            src={`/r/${token}/preview`}
            alt="Preview of your monthly and annual savings"
          />
        )}
        <div className={styles.copyRow}>
          <input
            type="text"
            aria-label="Report link"
            readOnly
            value={link}
            ref={input}
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className={styles.action} onClick={copy}>
            {status === "copied" ? (
              <Check size={17} aria-hidden="true" />
            ) : (
              <Copy size={17} aria-hidden="true" />
            )}
            {status === "copied" ? "Copied" : "Copy link"}
          </button>
        </div>
        <div role="status">
          {status === "manual"
            ? "Copy the selected link from the text field."
            : status === "copied"
              ? "Link copied."
              : ""}
        </div>
        <a href={link} target="_blank" rel="noreferrer">
          Open public report <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </dialog>
    </>
  );
}
