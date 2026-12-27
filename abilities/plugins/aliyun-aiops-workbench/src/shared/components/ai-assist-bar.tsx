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
      className={`flex min-w-0 flex-col rounded-sheet bg-panel ${className}`}
    >
      <div className="flex shrink-0 items-start gap-2.5 px-3.5 pb-2 pt-3">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-control bg-panel-2 text-ink-2"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
            <path d="M4.5 5.5h15a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5v-3.5h-1A1.5 1.5 0 0 1 3 15V7a1.5 1.5 0 0 1 1.5-1.5z" />
            <path d="M8 10.5h8M8 13.5h5" />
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
              {context.map((item, index) => (
                <span
                  key={`${item}-${index}`}
                  className="inline-flex h-5 items-center whitespace-nowrap rounded-control bg-code-2 px-1.5 font-mono text-[10px] text-ink-2"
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
            className="flex min-w-0 flex-col gap-2 rounded-control bg-panel-2/50 p-2.5"
          >
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-4 text-ink">{suggestion.title}</p>
              {suggestion.description ? (
                <p className="mt-1 text-[11px] leading-[18px] text-muted-foreground">{suggestion.description}</p>
              ) : null}
              <p
                className={`${suggestion.description ? "mt-1.5" : "mt-1"} break-words text-[11px] leading-4 ${suggestion.description ? "text-ink-2" : "text-muted-foreground"}`}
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
