import { useCallback, useEffect, useRef, useState } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AiAssist } from "../../../shared/ai-assist";
import type { AliyunRuntime, AliyunSessionInfo, PluginNotify } from "../../../shared/aliyun-runtime";
import type { DmsGatewayClient } from "../../../shared/dms-gateway";
import { BrandMark } from "../../../shared/components/brand-mark";
import { Spinner } from "../../../shared/components/spinner";
import { LoginScreen } from "../../auth/components/login-screen";
import { WorkspaceShell } from "../../workspace/components/workspace-shell";

export interface WorkbenchAppProps {
  t: PluginTranslate;
  runtime: AliyunRuntime;
  notify?: PluginNotify;
  ai?: AiAssist;
  dmsGateway?: DmsGatewayClient;
  iconUrl?: string;
  locale?: string;
}

type Phase = "restoring" | "login" | "workspace";

export function WorkbenchApp({ t, runtime, notify, ai, dmsGateway, iconUrl, locale }: WorkbenchAppProps) {
  const [phase, setPhase] = useState<Phase>("restoring");
  const [session, setSession] = useState<AliyunSessionInfo | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    void (async () => {
      const restored = await runtime.restoreSession();
      if (!aliveRef.current) return;
      if (restored) {
        setSession(restored);
        setPhase("workspace");
      } else {
        setPhase("login");
      }
    })();
    return () => {
      aliveRef.current = false;
    };
  }, [runtime]);

  const handleLoggedIn = useCallback((next: AliyunSessionInfo) => {
    setSession(next);
    setPhase("workspace");
  }, []);

  const handleLogout = useCallback(async () => {
    await runtime.logout();
    if (!aliveRef.current) return;
    setSession(null);
    setPhase("login");
  }, [runtime]);

  if (phase === "restoring") {
    return (
      <div className="@container/workbench acw-root flex h-full min-h-0 min-w-[260px] flex-col items-center justify-center gap-3 overflow-hidden bg-background p-6 text-foreground">
        <BrandMark iconUrl={iconUrl} size="lg" />
        <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
          <Spinner />
          <span>{t("workspace.restoring")}</span>
        </div>
      </div>
    );
  }

  if (phase === "login" || !session) {
    return <LoginScreen t={t} runtime={runtime} notify={notify} iconUrl={iconUrl} locale={locale} onLoggedIn={handleLoggedIn} />;
  }

  return (
    <WorkspaceShell
      t={t}
      runtime={runtime}
      notify={notify}
      ai={ai}
      dmsGateway={dmsGateway}
      session={session}
      iconUrl={iconUrl}
      onLogout={handleLogout}
    />
  );
}
