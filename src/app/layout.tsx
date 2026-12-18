import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource-variable/manrope/wght.css";
import "./home.css";

export const metadata: Metadata = {
  title: "InferWise — Intelligent LLM Cost Optimization & Model Routing Platform",
  description:
    "Check your LLM bill, compare models by task and see the effect of prompt caching, batching and routing. Free to use, no login needed.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
