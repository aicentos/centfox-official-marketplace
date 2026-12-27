import type { PluginNotifyOptions, PluginTranslate } from "@astravia-org/plugin-sdk";
import type { PluginNotify } from "./aliyun-runtime";

export type AiPromptOutcome = "sent" | "queued" | "fallback-inserted" | "failed";

/** Minimal slice of the host conversation API used by the workbench. */
export interface AiConversationBridge {
  insertText(text: string): void;
  sendPrompt(text: string): Promise<{ status: "sent" | "queued" | "failed"; error?: { message: string } }>;
}

export interface AiAssist {
  /** Put the prompt into the active conversation's input bar. */
  insertText(text: string): boolean;
  /** Send to the active conversation; falls back to insertText + notify when no session is active. */
  sendPrompt(text: string): Promise<AiPromptOutcome>;
}

export interface CreateAiAssistOptions {
  conversation?: Partial<AiConversationBridge> | null;
  notify?: PluginNotify;
  t?: PluginTranslate;
}

const FALLBACK_MESSAGES: Record<string, string> = {
  "ai.notify.inserted": "Prompt added to the chat input.",
  "ai.notify.insertFailed": "Could not fill the chat input. Copy the prompt manually.",
  "ai.notify.sent": "Prompt sent to Astravia.",
  "ai.notify.queued": "Prompt queued for the active conversation.",
  "ai.notify.fallback": "No active conversation. The prompt was placed in the chat input instead.",
  "ai.notify.failed": "Could not reach the conversation. Copy the prompt manually.",
};

function aiText(t: PluginTranslate | undefined, key: string): string {
  if (t) {
    try {
      return t(key);
    } catch {
      // Fall through to the built-in English copy.
    }
  }
  return FALLBACK_MESSAGES[key] ?? key;
}

function notifySafe(notify: PluginNotify | undefined, options: PluginNotifyOptions): void {
  if (!notify) return;
  try {
    notify(options);
  } catch {
    // Feedback must never break the workbench action.
  }
}

export function createAiAssist({ conversation, notify, t }: CreateAiAssistOptions): AiAssist {
  function insertRaw(text: string): boolean {
    if (!conversation?.insertText) return false;
    try {
      conversation.insertText(text);
      return true;
    } catch {
      return false;
    }
  }

  function insertText(text: string): boolean {
    const ok = insertRaw(text);
    notifySafe(notify, {
      variant: ok ? "success" : "error",
      message: aiText(t, ok ? "ai.notify.inserted" : "ai.notify.insertFailed"),
    });
    return ok;
  }

  async function sendPrompt(text: string): Promise<AiPromptOutcome> {
    if (!conversation?.sendPrompt) {
      return fallback(text, "ai.notify.fallback");
    }
    try {
      const result = await conversation.sendPrompt(text);
      if (result.status === "sent" || result.status === "queued") {
        notifySafe(notify, {
          variant: "success",
          message: aiText(t, result.status === "queued" ? "ai.notify.queued" : "ai.notify.sent"),
        });
        return result.status;
      }
      return fallback(text, "ai.notify.fallback");
    } catch {
      return fallback(text, "ai.notify.fallback");
    }
  }

  function fallback(text: string, key: string): AiPromptOutcome {
    const inserted = insertRaw(text);
    notifySafe(notify, {
      variant: inserted ? "warning" : "error",
      message: aiText(t, inserted ? key : "ai.notify.failed"),
    });
    return inserted ? "fallback-inserted" : "failed";
  }

  return { insertText, sendPrompt };
}
