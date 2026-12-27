import type { ReactNode } from "react";
import { cx } from "../cn";

export interface KeyValueItem {
  label: string;
  value: ReactNode;
  mono?: boolean;
}

export interface KeyValueGridProps {
  items: KeyValueItem[];
}

function textValue(value: ReactNode): string | undefined {
  if (typeof value === "string" || typeof value === "number") return String(value);
  return undefined;
}

export function KeyValueGrid({ items }: KeyValueGridProps) {
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 @[360px]/workbench:grid-cols-2 @[600px]/workbench:grid-cols-3">
      {items.map((item) => {
        const title = textValue(item.value);
        return (
          <div key={item.label} className="min-w-0">
            <dt className="text-[11px] leading-4 text-muted-foreground">{item.label}</dt>
            <dd
              title={title}
              className={cx(
                "mt-0.5 break-words text-[12px] leading-5 text-foreground",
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
