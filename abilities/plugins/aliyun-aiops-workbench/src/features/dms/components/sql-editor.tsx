import { useMemo, useRef, type KeyboardEvent, type UIEvent } from "react";

export interface SqlEditorProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onRun?: () => void;
  disabled?: boolean;
  placeholder?: string;
  rows?: number;
}

/**
 * Monospace SQL editor with a synced line-number gutter (no line wrapping).
 * Cmd/Ctrl + Enter triggers the read-only query handler.
 */
export function SqlEditor({ id, value, onChange, onRun, disabled = false, placeholder, rows = 7 }: SqlEditorProps) {
  const gutterRef = useRef<HTMLDivElement>(null);
  const lineCount = useMemo(() => Math.max(1, value.split("\n").length), [value]);

  function handleScroll(event: UIEvent<HTMLTextAreaElement>) {
    if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      onRun?.();
    }
  }

  return (
    <div className="flex min-h-[132px] overflow-hidden rounded-control border border-line-strong bg-code transition-colors focus-within:border-primary">
      <div
        ref={gutterRef}
        aria-hidden="true"
        data-testid="dms-sql-gutter"
        className="w-10 shrink-0 select-none overflow-hidden border-r border-code-line bg-code-2/60 px-1.5 py-2.5 text-right font-mono text-[11px] leading-[22px] text-faint"
      >
        {Array.from({ length: lineCount }, (_, index) => (
          <div key={index}>{index + 1}</div>
        ))}
      </div>
      <textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        spellCheck={false}
        wrap="off"
        rows={rows}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={undefined}
        className="min-h-[132px] w-full resize-y overflow-auto whitespace-pre bg-transparent px-3 py-2.5 font-mono text-[12.5px] leading-[22px] text-ink outline-none placeholder:text-faint disabled:cursor-not-allowed disabled:opacity-60"
      />
    </div>
  );
}
