import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import type { ReactElement } from "react";
import { Input as HostInput, cn } from "@astravia-org/ui";

const HostTextInput = HostInput as unknown as (props: InputHTMLAttributes<HTMLInputElement>) => ReactElement;

export function Switch({ checked, onChange, label, disabled = false }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }): ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[22px] w-[40px] shrink-0 cursor-pointer items-center rounded-full border p-[2px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "border-transparent bg-primary" : "border-border bg-muted/60"}`}
    >
      <span className={`block size-[16px] rounded-full bg-white shadow-sm transition-transform duration-150 ${checked ? "translate-x-[18px]" : "translate-x-0"}`} />
    </button>
  );
}

export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: string }): ReactElement {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="vt-field-label text-[12px] font-medium text-muted-foreground">{label}</span>
      {children}
      {hint ? <span className="text-[11px] leading-snug text-muted-foreground/75">{hint}</span> : null}
    </label>
  );
}

const INPUT_CLASS =
  "vt-field !h-8 w-full !rounded-[6px] !border !border-transparent !bg-[var(--vt-inset)] !px-2.5 !text-[12.5px] !text-foreground outline-none transition-colors placeholder:!text-muted-foreground/70 hover:!border-border focus:!border-primary focus:!bg-card focus:!ring-2 focus:!ring-ring/20";

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>): ReactElement {
  return <HostTextInput {...props} className={cn(INPUT_CLASS, props.className)} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>): ReactElement {
  return <textarea {...props} className={`min-h-20 resize-y !py-2 leading-relaxed ${INPUT_CLASS} ${props.className ?? ""}`} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>): ReactElement {
  return <select {...props} className={`cursor-pointer !pr-7 ${INPUT_CLASS} ${props.className ?? ""}`} />;
}
