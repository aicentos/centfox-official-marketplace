import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AiAssist } from "../ai-assist";
import { Button } from "./button";

export interface AiSuggestion {
  id: string;
  title: string;
  prompt: string;
  description?: string;
}

export interface AiAssistBarProps {
  t: PluginTranslate;
  ai?: AiAssist;
  heading?: string;
  description?: string;
  suggestions: AiSuggestion[];
  compact?: boolean;
  testId?: string;
  context?: string[];
  badge?: string;
  className?: string;
}

export function AiAssistBar({
  t,
  ai,
  heading,
  description,
  suggestions,
  compact = false,
  testId,
  context,
  badge,
  className = "",
}: AiAssistBarProps) {
  if (suggestions.length === 0) return null;
  return (
    <section
      data-testid={testId}
      aria-label={heading ?? t("ai.panel.title")}
      className={`flex min-w-0 flex-col rounded-sheet border border-line bg-panel ${className}`}
    >
      <div className="flex shrink-0 items-start gap-2.5 border-b border-line px-3.5 py-3">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-control border border-primary/30 bg-primary-wash text-primary-ink"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5">
            <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" strokeLinecap="round" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[13px] font-semibold text-ink">{heading ?? t("ai.panel.title")}</h3>
            {badge ? (
              <span className="inline-flex h-5 items-center gap-1 rounded-full bg-success-wash px-2 text-[10px] font-medium text-success">
                <span className="size-1.5 rounded-full bg-success" />
                {badge}
              </span>
            ) : null}
          </div>
          {description ? <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{description}</p> : null}
          {context && context.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {context.map((item) => (
                <span
                  key={item}
                  className="inline-flex h-5 items-center rounded-[5px] border border-line bg-code-2 px-1.5 font-mono text-[10px] text-ink-2"
                >
                  {item}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className={compact ? "flex flex-col gap-2 p-3" : "grid grid-cols-1 gap-2.5 p-3 @[620px]/workbench:grid-cols-3"}>
        {suggestions.map((suggestion) => (
          <div
            key={suggestion.id}
            className="flex min-w-0 flex-col gap-2 rounded-control border border-line bg-code/60 p-2.5"
          >
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-4 text-ink">{suggestion.title}</p>
              {suggestion.description ? (
                <p className="mt-1 text-[11px] leading-[18px] text-muted-foreground">{suggestion.description}</p>
              ) : null}
              <p
                className={`${suggestion.description ? "mt-1.5" : "mt-1"} line-clamp-2 text-[11px] leading-4 ${suggestion.description ? "text-ink-2" : "text-muted-foreground"}`}
                title={suggestion.prompt}
              >
                {suggestion.prompt}
              </p>
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-1.5">
              <Button
                variant="primary"
                size="sm"
                disabled={!ai}
                aria-label={`${t("ai.action.send")}: ${suggestion.title}`}
                onClick={() => void ai?.sendPrompt(suggestion.prompt)}
              >
                {t("ai.action.send")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!ai}
                aria-label={`${t("ai.action.insert")}: ${suggestion.title}`}
                onClick={() => ai?.insertText(suggestion.prompt)}
              >
                {t("ai.action.insert")}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
