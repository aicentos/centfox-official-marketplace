import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AiAssist } from "../ai-assist";
import { Button } from "./button";

export interface AiSuggestion {
  id: string;
  title: string;
  prompt: string;
}

export interface AiAssistBarProps {
  t: PluginTranslate;
  ai?: AiAssist;
  heading?: string;
  description?: string;
  suggestions: AiSuggestion[];
  compact?: boolean;
  testId?: string;
}

export function AiAssistBar({
  t,
  ai,
  heading,
  description,
  suggestions,
  compact = false,
  testId,
}: AiAssistBarProps) {
  if (suggestions.length === 0) return null;
  return (
    <section
      data-testid={testId}
      aria-label={heading ?? t("ai.panel.title")}
      className="rounded-xl border border-brand/25 bg-[linear-gradient(180deg,color-mix(in_oklab,#ff6a00_8%,var(--card)),var(--card))] p-3.5"
    >
      <div className="mb-2.5 flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-strong"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5">
            <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" strokeLinecap="round" />
          </svg>
        </span>
        <div className="min-w-0">
          <h3 className="text-[12px] font-semibold text-foreground">{heading ?? t("ai.panel.title")}</h3>
          {description ? (
            <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{description}</p>
          ) : null}
        </div>
      </div>

      <div className={compact ? "flex flex-col gap-1.5" : "grid grid-cols-1 gap-2 @[560px]/workbench:grid-cols-3"}>
        {suggestions.map((suggestion) => (
          <div
            key={suggestion.id}
            className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card/80 p-2.5"
          >
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-4 text-foreground">{suggestion.title}</p>
              <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-muted-foreground" title={suggestion.prompt}>
                {suggestion.prompt}
              </p>
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={!ai}
                aria-label={`${t("ai.action.insert")}: ${suggestion.title}`}
                onClick={() => ai?.insertText(suggestion.prompt)}
              >
                {t("ai.action.insert")}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!ai}
                aria-label={`${t("ai.action.send")}: ${suggestion.title}`}
                onClick={() => void ai?.sendPrompt(suggestion.prompt)}
              >
                {t("ai.action.send")}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
