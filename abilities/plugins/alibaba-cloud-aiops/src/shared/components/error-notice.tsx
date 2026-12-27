import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AliyunCommandError } from "../aliyun-runtime";

export interface ErrorNoticeProps {
  error: AliyunCommandError;
  t: PluginTranslate;
  extraHint?: string;
  onDismiss?: () => void;
}

export function ErrorNotice({ error, t, extraHint, onDismiss }: ErrorNoticeProps) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-[12px] text-destructive"
    >
      <span
        aria-hidden="true"
        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-destructive/60 text-[10px] font-semibold"
      >
        !
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="break-words font-medium leading-5">{error.message}</p>
        <p className="break-words text-[11px] leading-4 text-destructive/85">{t(error.hintKey)}</p>
        {extraHint ? <p className="break-words text-[11px] leading-4 text-destructive/85">{extraHint}</p> : null}
        <code className="block truncate font-mono text-[11px] text-destructive/70" title={error.command}>
          {error.command}
        </code>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("common.dismiss")}
          className="-mr-1 -mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-destructive/70 outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
