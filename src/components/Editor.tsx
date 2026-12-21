import { ChevronDown } from "lucide-react";
import { catalog } from "../domain/catalog";
import { type Quality, qualities, type Task, tasks, type WorkloadLine } from "../domain/workload";
import styles from "./intake.module.css";

const providers = Array.from(new Set(catalog.map((model) => model.provider)));
export const taskLabels: Record<Task, string> = {
  chat: "Chat assistant",
  extraction: "Classification / extraction",
  summary: "Summarization",
  code: "Code generation",
  rag: "RAG / Q&A",
  agent: "Agent / multi-step",
};
const qualityLabels: Record<Quality, string> = {
  economy: "Cheapest that works",
  balanced: "Good enough is fine",
  frontier: "Must stay frontier",
};

function FieldLabel({ label, inferred }: { label: string; inferred?: boolean }) {
  if (!inferred) return label;
  return (
    <span className={styles.fieldLabel}>
      {label}
      <em aria-hidden="true" className={styles.marker}>
        Inferred
      </em>
    </span>
  );
}

export function Slider({
  label,
  value,
  max = 100,
  inferred,
  change,
}: {
  label: string;
  value: number;
  max?: number;
  inferred?: boolean;
  change: (value: number) => void;
}) {
  return (
    <label className="slider">
      <span>
        <FieldLabel label={label} inferred={inferred} /> <b>{value}%</b>
      </span>
      <input
        type="range"
        min={0}
        max={max}
        value={value}
        aria-label={label}
        aria-description={inferred ? "Inferred estimate" : undefined}
        aria-valuetext={`${value}%`}
        style={{ backgroundSize: `${(value / max) * 100}% 100%` }}
        onChange={(e) => change(e.target.valueAsNumber)}
      />
    </label>
  );
}

function Count({
  label,
  value,
  min = 1,
  max,
  inferred,
  change,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  inferred?: boolean;
  change: (value: number) => void;
}) {
  const invalid =
    Number.isFinite(value) && (!Number.isInteger(value) || value < min || value > max);
  return (
    <label>
      <FieldLabel label={label} inferred={inferred} />
      <input
        type="number"
        aria-label={label}
        aria-description={inferred ? "Inferred estimate" : undefined}
        inputMode="numeric"
        min={min}
        max={max}
        required
        placeholder="Enter value"
        value={Number.isFinite(value) ? value : ""}
        aria-invalid={invalid}
        onChange={(event) => change(event.target.valueAsNumber)}
      />
      {invalid && (
        <span className="error">
          Enter a whole number from {min} to {max.toLocaleString("en-US")}.
        </span>
      )}
    </label>
  );
}

function Select({
  label,
  value,
  choices,
  inferred,
  change,
}: {
  label: string;
  value: string;
  choices: [string, string][];
  inferred?: boolean;
  change: (value: string) => void;
}) {
  return (
    <label>
      <FieldLabel label={label} inferred={inferred} />
      <span className="select">
        <select
          value={value}
          aria-label={label}
          aria-description={inferred ? "Inferred estimate" : undefined}
          onChange={(e) => change(e.target.value)}
        >
          {choices.map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </span>
    </label>
  );
}

export function Editor({
  line,
  inferred = [],
  change,
}: {
  line: WorkloadLine;
  inferred?: readonly (keyof WorkloadLine)[];
  change: (fields: Partial<WorkloadLine>) => void;
}) {
  const provider = catalog.find((model) => model.id === line.modelId)?.provider ?? "";
  return (
    <div className="editor">
      <div className="fields">
        <Select
          label="Provider"
          inferred={inferred.includes("modelId")}
          value={provider}
          choices={providers.map((p) => [p, p])}
          change={(p) => {
            const model = catalog.find((m) => m.provider === p);
            if (model) change({ modelId: model.id });
          }}
        />
        <Select
          label="Current model"
          inferred={inferred.includes("modelId")}
          value={line.modelId}
          choices={catalog.filter((m) => m.provider === provider).map((m) => [m.id, m.name])}
          change={(modelId) => change({ modelId })}
        />
        <Select
          label="Task type"
          inferred={inferred.includes("task")}
          value={line.task}
          choices={tasks.map((t) => [t, taskLabels[t]])}
          change={(value) => change({ task: value as Task })}
        />
        <Select
          label="Quality needed"
          inferred={inferred.includes("quality")}
          value={line.quality}
          choices={qualities.map((q) => [q, qualityLabels[q]])}
          change={(value) => change({ quality: value as Quality })}
        />
      </div>
      <div className="fields counts">
        <Count
          label="Requests per month"
          inferred={inferred.includes("requests")}
          max={1_000_000_000}
          value={line.requests}
          change={(requests) => change({ requests })}
        />
        <Count
          label="Avg. input tokens"
          inferred={inferred.includes("inputTokens")}
          max={100_000}
          value={line.inputTokens}
          change={(inputTokens) => change({ inputTokens })}
        />
        <Count
          label="Avg. output tokens"
          inferred={inferred.includes("outputTokens")}
          min={0}
          max={16384}
          value={line.outputTokens}
          change={(outputTokens) => change({ outputTokens })}
        />
      </div>
      <div className="fields rates">
        <Slider
          label="Repeated input"
          inferred={inferred.includes("prefixPercent")}
          value={line.prefixPercent}
          change={(prefixPercent) => change({ prefixPercent })}
        />
        <Slider
          label="Can wait 24 hours"
          inferred={inferred.includes("batchPercent")}
          value={line.batchPercent}
          change={(batchPercent) => change({ batchPercent })}
        />
      </div>
    </div>
  );
}
