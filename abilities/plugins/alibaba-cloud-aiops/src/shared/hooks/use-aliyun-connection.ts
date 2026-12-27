import { useCallback, useEffect, useRef, useState } from "react";
import type { AliyunConnection, AliyunRuntime } from "../aliyun-runtime";

export interface AliyunConnectionState {
  connection: AliyunConnection | null;
  checking: boolean;
  refresh: (force?: boolean) => Promise<void>;
}

/** Loads the cached CLI/profile probe from the runtime and exposes a manual refresh. */
export function useAliyunConnection(runtime: AliyunRuntime): AliyunConnectionState {
  const [connection, setConnection] = useState<AliyunConnection | null>(null);
  const [checking, setChecking] = useState(true);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const refresh = useCallback(
    async (force = true) => {
      setChecking(true);
      try {
        const next = await runtime.getConnection(force);
        if (aliveRef.current) setConnection(next);
      } catch {
        if (aliveRef.current) setConnection(null);
      } finally {
        if (aliveRef.current) setChecking(false);
      }
    },
    [runtime],
  );

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  return { connection, checking, refresh };
}
