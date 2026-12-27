import { useCallback, useState } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AliyunCommandError, PluginNotify } from "../aliyun-runtime";

export interface WorkbenchErrorState {
  error: AliyunCommandError | null;
  report: (error: AliyunCommandError, contextKey: string) => void;
  clear: () => void;
}

/** Keeps the inline error bar and the toast in sync without swallowing failures. */
export function useWorkbenchError(notify: PluginNotify | undefined, t: PluginTranslate): WorkbenchErrorState {
  const [error, setError] = useState<AliyunCommandError | null>(null);
  const report = useCallback(
    (next: AliyunCommandError, contextKey: string) => {
      setError(next);
      notify?.({
        variant: "error",
        message: `${t(contextKey)}: ${next.message}`,
        error: new Error(next.message),
        durationMs: 0,
      });
    },
    [notify, t],
  );
  const clear = useCallback(() => setError(null), []);
  return { error, report, clear };
}
