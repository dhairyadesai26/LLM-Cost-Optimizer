import { ChevronDown } from "lucide-react";
import { catalog } from "../domain/catalog";
import { type Quality, qualities, type Task, tasks, type WorkloadLine } from "../domain/workload";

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

export function Slider({
  label,
  value,
  max = 100,
  change,
}: {
  label: string;
  value: number;
  max?: number;
  change: (value: number) => void;
}) {
  return (
    <label className="slider">
      <span>
        {label} <b>{value}%</b>
      </span>
      <input
        type="range"
        min={0}
        max={max}
        value={value}
        aria-label={label}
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
  change,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  change: (value: number) => void;
}) {
  const invalid =
    Number.isFinite(value) && (!Number.isInteger(value) || value < min || value > max);
  return (
    <label>
      {label}
      <input
        type="number"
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
  change,
}: {
  label: string;
  value: string;
  choices: [string, string][];
  change: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <span className="select">
        <select value={value} onChange={(e) => change(e.target.value)}>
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
  change,
}: {
  line: WorkloadLine;
  change: (fields: Partial<WorkloadLine>) => void;
}) {
  const provider = catalog.find((model) => model.id === line.modelId)?.provider ?? "";
  return (
    <div className="editor">
      <div className="fields">
        <Select
          label="Provider"
          value={provider}
          choices={providers.map((p) => [p, p])}
          change={(p) => {
            const model = catalog.find((m) => m.provider === p);
            if (model) change({ modelId: model.id });
          }}
        />
        <Select
          label="Current model"
          value={line.modelId}
          choices={catalog.filter((m) => m.provider === provider).map((m) => [m.id, m.name])}
          change={(modelId) => change({ modelId })}
        />
        <Select
          label="Task type"
          value={line.task}
          choices={tasks.map((t) => [t, taskLabels[t]])}
          change={(value) => change({ task: value as Task })}
        />
        <Select
          label="Quality needed"
          value={line.quality}
          choices={qualities.map((q) => [q, qualityLabels[q]])}
          change={(value) => change({ quality: value as Quality })}
        />
      </div>
      <div className="fields counts">
        <Count
          label="Requests per month"
          max={1_000_000_000}
          value={line.requests}
          change={(requests) => change({ requests })}
        />
        <Count
          label="Avg. input tokens"
          max={100_000}
          value={line.inputTokens}
          change={(inputTokens) => change({ inputTokens })}
        />
        <Count
          label="Avg. output tokens"
          min={0}
          max={16384}
          value={line.outputTokens}
          change={(outputTokens) => change({ outputTokens })}
        />
      </div>
      <div className="fields rates">
        <Slider
          label="Repeated input"
          value={line.prefixPercent}
          change={(prefixPercent) => change({ prefixPercent })}
        />
        <Slider
          label="Can wait 24 hours"
          value={line.batchPercent}
          change={(batchPercent) => change({ batchPercent })}
        />
      </div>
    </div>
  );
}
