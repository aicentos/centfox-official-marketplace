import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import type { ReactElement } from "react";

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
  "w-full rounded-lg border border-border bg-muted/40 px-2.5 text-[12.5px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 hover:border-border focus:border-[#1638ff] focus:bg-card focus:ring-2 focus:ring-[#1638ff]/20";

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>): ReactElement {
  return <input {...props} className={`h-8 ${INPUT_CLASS} ${props.className ?? ""}`} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>): ReactElement {
  return <textarea {...props} className={`min-h-20 resize-y py-2 leading-relaxed ${INPUT_CLASS} ${props.className ?? ""}`} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>): ReactElement {
  return <select {...props} className={`h-8 cursor-pointer ${INPUT_CLASS} ${props.className ?? ""}`} />;
}
