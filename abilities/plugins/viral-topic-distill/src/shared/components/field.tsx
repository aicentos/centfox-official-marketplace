import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import type { ReactElement } from "react";

export function Switch({ checked, onChange, label, disabled = false }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }): ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`vt-switch relative inline-flex h-[22px] w-[40px] shrink-0 cursor-pointer items-center rounded-full border p-[2px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "vt-switch-on border-transparent" : "border-border bg-muted/60"}`}
    >
      <span className={`vt-switch-knob block size-[16px] rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-[18px]" : "translate-x-0"}`} />
    </button>
  );
}

export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: string }): ReactElement {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11.5px] text-muted-foreground">{label}</span>
      {children}
      {hint ? <span className="text-[10.5px] leading-snug text-muted-foreground/80">{hint}</span> : null}
    </label>
  );
}

const INPUT_CLASS =
  "vt-input w-full rounded-xl border px-2.5 text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground/60";

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>): ReactElement {
  return <input {...props} className={`h-8 ${INPUT_CLASS} ${props.className ?? ""}`} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>): ReactElement {
  return <textarea {...props} className={`min-h-20 resize-y py-2 leading-relaxed ${INPUT_CLASS} ${props.className ?? ""}`} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>): ReactElement {
  return <select {...props} className={`h-8 cursor-pointer ${INPUT_CLASS} ${props.className ?? ""}`} />;
}
