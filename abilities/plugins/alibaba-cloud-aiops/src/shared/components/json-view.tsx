export interface JsonViewProps {
  value: unknown;
  emptyLabel?: string;
  maxHeightClass?: string;
}

function toPrettyText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function JsonView({ value, emptyLabel = "", maxHeightClass = "max-h-[360px]" }: JsonViewProps) {
  const text = toPrettyText(value);
  if (!text) {
    return <div className="rounded-lg border border-dashed border-border px-3 py-4 text-[12px] text-muted-foreground">{emptyLabel || "—"}</div>;
  }
  return (
    <pre
      className={`overflow-auto rounded-lg border border-border bg-muted/30 p-3 font-mono text-[11px] leading-relaxed text-foreground ${maxHeightClass}`}
    >
      {text}
    </pre>
  );
}
