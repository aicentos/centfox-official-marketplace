import type { ReactNode } from "react";
import { cx } from "../cn";

export interface KeyValueItem {
  label: string;
  value: ReactNode;
  mono?: boolean;
}

export interface KeyValueGridProps {
  items: KeyValueItem[];
  cols?: 1 | 2 | 3;
}

function textValue(value: ReactNode): string | undefined {
  if (typeof value === "string" || typeof value === "number") return String(value);
  return undefined;
}

export function KeyValueGrid({ items, cols }: KeyValueGridProps) {
  const gridClass =
    cols === 1
      ? "grid-cols-1"
      : cols === 2
        ? "grid-cols-1 gap-x-6 @[420px]/workbench:grid-cols-2"
        : "grid-cols-1 gap-x-4 @[360px]/workbench:grid-cols-2 @[600px]/workbench:grid-cols-3";
  return (
    <dl className={`grid gap-x-4 gap-y-1 ${gridClass}`}>
      {items.map((item) => {
        const title = textValue(item.value);
        return (
          <div key={item.label} className="min-w-0 border-b border-line py-1.5 last:border-b-0">
            <dt className="text-[11px] leading-4 text-muted-foreground">{item.label}</dt>
            <dd
              title={title}
              className={cx(
                "mt-0.5 break-words text-[12px] leading-5 text-ink",
                item.mono && "break-all font-mono text-[11px]",
              )}
            >
              {item.value === null || item.value === undefined || item.value === "" ? "—" : item.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
