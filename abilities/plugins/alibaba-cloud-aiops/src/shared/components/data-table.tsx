import type { KeyboardEvent, ReactNode } from "react";
import { scalarText } from "../../domain/values";
import { cx } from "../cn";
import { Spinner } from "./spinner";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  render?: (row: T, index: number) => ReactNode;
  mono?: boolean;
  align?: "left" | "right";
  className?: string;
  headerClassName?: string;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  loading?: boolean;
  loadingLabel?: string;
  emptyLabel?: string;
  onRowClick?: (row: T, index: number) => void;
  selectedIndex?: number | null;
  caption?: string;
  maxHeightClass?: string;
}

function defaultCell(row: unknown, key: string): string {
  if (row && typeof row === "object" && key in (row as Record<string, unknown>)) {
    return scalarText((row as Record<string, unknown>)[key]);
  }
  return "";
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  loadingLabel = "",
  emptyLabel = "",
  onRowClick,
  selectedIndex = null,
  caption,
  maxHeightClass = "max-h-[360px]",
}: DataTableProps<T>) {
  if (loading && rows.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 py-6 text-[12px] text-muted-foreground">
        <Spinner />
        <span>{loadingLabel}</span>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/30 px-3 py-6 text-center text-[12px] text-muted-foreground">
        {emptyLabel || "—"}
      </div>
    );
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTableRowElement>, row: T, index: number) {
    if (!onRowClick) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick(row, index);
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_0_rgba(255,255,255,0.02)_inset]">
      {loading ? (
        <div className="flex items-center gap-2 border-b border-border bg-muted/30 px-3 py-1.5 text-[11px] text-muted-foreground">
          <Spinner className="h-3 w-3" />
          <span>{loadingLabel}</span>
        </div>
      ) : null}
      <div className={cx("overflow-auto", maxHeightClass)}>
        <table className="w-full border-collapse text-left text-[12px]" aria-label={caption}>
          <thead>
            <tr className="border-b border-border bg-muted/40">
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cx(
                    "whitespace-nowrap px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground",
                    column.align === "right" && "text-right",
                    column.headerClassName,
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const selected = selectedIndex === index;
              return (
                <tr
                  key={rowKey(row, index)}
                  tabIndex={onRowClick ? 0 : undefined}
                  aria-selected={onRowClick ? selected : undefined}
                  onClick={onRowClick ? () => onRowClick(row, index) : undefined}
                  onKeyDown={onRowClick ? (event) => handleKeyDown(event, row, index) : undefined}
                  className={cx(
                    "border-b border-border transition-colors last:border-b-0",
                    onRowClick &&
                      "cursor-pointer hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50",
                    selected ? "bg-brand-soft hover:bg-brand-soft" : "bg-transparent",
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cx(
                        "px-3 py-2 align-top text-foreground",
                        column.mono && "font-mono text-[11px]",
                        column.align === "right" && "text-right tabular-nums",
                        column.className,
                      )}
                    >
                      {column.render ? column.render(row, index) : defaultCell(row, column.key)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
