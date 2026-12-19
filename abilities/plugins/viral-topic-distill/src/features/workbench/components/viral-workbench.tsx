import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ReactElement } from "react";
import type { SourceKey } from "../../../domain/types";
import { PLATFORM_META } from "../../../domain/remake-text";
import type { WorkbenchState, WorkbenchStore } from "../../../services/store";
import { ALL_TEMPLATES } from "../../../reference/template-index";
import { channelInsights, groupComments } from "../../../domain/insights";
import { fmt } from "../../../domain/format";
import { Button } from "../../../shared/components/button";
import { WorkbenchTopbar } from "./workbench-topbar";
import { WorkspaceHeaderBridge, type WorkspaceHostHeader } from "./workspace-header";
import { SidebarForm } from "./sidebar-form";
import { IntroHero } from "./intro-hero";
import { TopicPane } from "./topic-pane";
import { MaterialPane } from "./material-pane";
import { RemakePane } from "./remake-pane";
import { TemplatesPane } from "./templates-pane";
import { CarouselEditor } from "./carousel-editor";
import { HostTaskBanner } from "./host-ai-view";

function useWorkbenchState(store: WorkbenchStore): WorkbenchState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

function countOf(state: WorkbenchState): number {
  return (["yt", "tt", "ch", "cm", "rd", "x", "xhs", "dy", "bili", "wx"] as SourceKey[]).reduce((sum, k) => sum + (state.data[k] as unknown[]).length, 0);
}

export function ViralWorkbench({
  store,
  compact = false,
  headerInHost = false,
  setWorkspaceHeader,
}: {
  store: WorkbenchStore;
  /** 活动栏 tab 嵌入时用紧凑顶部，不隐藏任何功能。 */
  compact?: boolean;
  /** 工作区视图已把品牌与顶部操作注册进宿主页头，内容区不再重复渲染报头。 */
  headerInHost?: boolean;
  /** 工作区视图把页头节点注册进宿主页头；组件挂载期间生效，卸载自动撤销。 */
  setWorkspaceHeader?: (header: WorkspaceHostHeader | null) => void;
}): ReactElement {
  const state = useWorkbenchState(store);
  const [source, setSource] = useState<SourceKey>("yt");
  const [evidence, setEvidence] = useState<{ i: number; k: SourceKey; why: string } | null>(null);
  const initialized = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [configOpen, setConfigOpen] = useState(!compact);
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem("vt-sidebar-width"));
      return Number.isFinite(saved) && saved >= 232 && saved <= 440 ? saved : 272;
    } catch {
      return 272;
    }
  });
  const sidebarWidthRef = useRef(sidebarWidth);
  sidebarWidthRef.current = sidebarWidth;

  useEffect(() => {
    try {
      window.localStorage.setItem("vt-sidebar-width", String(sidebarWidth));
    } catch {
      /* ignore */
    }
  }, [sidebarWidth]);

  // 老宿主不支持工作区页头插槽时：仅在内容区保留自带报头，并只隐藏宿主 h1，绝不移除整条页头。
  useEffect(() => {
    if (compact || headerInHost) return;
    const style = document.createElement("style");
    style.dataset.vtHostHeader = "true";
    style.textContent = 'html.vt-hide-host-title [data-theme-surface-root="app.pageHeader"] h1{display:none!important}';
    document.head.appendChild(style);
    document.documentElement.classList.add("vt-hide-host-title");
    return () => {
      document.documentElement.classList.remove("vt-hide-host-title");
      style.remove();
    };
  }, [compact, headerInHost]);

  const startSidebarResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!wide) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = sidebarWidthRef.current;
    const maxWidth = Math.max(280, Math.min(440, (containerWidth || 1100) - 420));
    const onMove = (moveEvent: PointerEvent) => {
      setSidebarWidth(Math.max(232, Math.min(maxWidth, Math.round(startWidth + moveEvent.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  useEffect(() => {
    store.setTemplateCatalog(ALL_TEMPLATES);
    if (initialized.current) return;
    initialized.current = true;
    void store.load();
  }, [store]);

  useEffect(() => {
    const timer = setInterval(() => {
      const current = store.getState();
      if (!current.imageOptions.length || !current.videoOptions.length) void store.refreshModels();
    }, 6000);
    return () => clearInterval(timer);
  }, [store]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => setContainerWidth(el.getBoundingClientRect().width || el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const wide = containerWidth >= 860;

  const total = countOf(state);
  const busy = state.busy !== null;
  const hasWork = busy || state.demo || total > 0 || state.topics.length > 0 || Boolean(state.runId);
  const showIntro = !hasWork && state.activeTab === "T" && !state.favoritesOpen;
  const failed = state.logs.filter((l) => !l.ok).length;

  const tabCounts = useMemo(
    () => ({
      T: state.topics.length,
      M: total,
      R: state.remakeHistory.length,
      L: ALL_TEMPLATES.length,
    }),
    [state.topics.length, total, state.remakeHistory.length],
  );

  const showEvidence = (topicIndex: number, sourceKey: string, why: string) => {
    const k = (Object.keys(PLATFORM_META).includes(sourceKey) ? sourceKey : "yt") as SourceKey;
    setSource(k);
    setEvidence({ i: topicIndex, k, why });
    store.setActiveTab("M");
    scrollRef.current?.scrollTo({ top: 0 });
  };

  const remakeFromUrl = (url: string) => {
    store.updateRemake({ url, post: null, plan: null, assets: [], error: null, message: null });
    store.setActiveTab("R");
    void store.parseRemake(url);
    scrollRef.current?.scrollTo({ top: 0 });
  };

  const sidebar = (
    <aside
      className="flex min-w-0 flex-col"
      style={{ width: "100%", minHeight: 0 }}
    >
      {!wide ? (
        <button
          type="button"
          onClick={() => setConfigOpen((v) => !v)}
          aria-expanded={configOpen}
          className="flex w-full items-center gap-2 border-b border-border px-4 py-2.5 text-left text-[12px] hover:bg-muted/50"
        >
          <span className="shrink-0 font-bold text-foreground">搜集配置</span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{state.settings.form.keywords || state.settings.form.channel || state.settings.form.reddit || "关键词 / 对标频道 / 平台"}</span>
          <span className="shrink-0 text-[11px] font-bold text-[#1638ff]">{configOpen ? "收起 ▲" : "展开 ▼"}</span>
        </button>
      ) : null}
      {wide || configOpen ? <SidebarForm store={store} state={state} /> : null}
    </aside>
  );

  return (
    <div
      ref={rootRef}
      className={`vt-root vt-workbench relative flex min-w-0 flex-col${compact ? " vt-compact" : " vt-workspace-view"}`}
      data-host-sidebar={!compact && Boolean(state.hostSidebar?.visible) ? "true" : "false"}
      style={{ width: "100%", height: "100%", minHeight: 0, overflow: "hidden", flex: "1 1 auto" }}
    >
      {headerInHost && setWorkspaceHeader ? <WorkspaceHeaderBridge store={store} setHeader={setWorkspaceHeader} /> : null}
      {compact || !headerInHost ? <WorkbenchTopbar store={store} state={state} compact={compact} containerWidth={containerWidth || (compact ? 360 : 640)} /> : null}

      <div
        className="vt-workbench-body min-w-0"
        style={
          wide
            ? { display: "grid", gridTemplateColumns: `${sidebarWidth}px 6px minmax(0, 1fr)`, columnGap: 0, rowGap: 0, flex: "1 1 auto", minHeight: 0, overflow: "hidden" }
            : { display: "flex", flexDirection: "column", gap: 8, flex: "1 1 auto", minHeight: 0, overflow: "hidden", overflowY: "auto", paddingRight: 12, paddingLeft: 12 }
        }
      >
        {wide ? sidebar : null}
        {wide ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="拖动调整侧栏宽度"
            title="拖动调整侧栏宽度"
            onPointerDown={startSidebarResize}
            className="group relative flex cursor-col-resize touch-none items-stretch justify-center self-stretch select-none"
          >
            <span className="my-2 block w-[3px] rounded-full bg-transparent transition-colors group-hover:bg-[var(--vt-line-strong)] group-active:bg-[var(--vt-accent)]" />
          </div>
        ) : null}
        <div
          ref={scrollRef}
          className="vt-sheet min-w-0"
          style={{ width: "100%", minHeight: 0, overflowY: "auto", overflowX: "hidden", ...(wide ? {} : { flex: "1 1 auto" }) }}
        >
          {!wide ? sidebar : null}
          {state.hostTask ? (
            <div className="px-6 pt-4">
              <HostTaskBanner store={store} task={state.hostTask} />
            </div>
          ) : null}
          {showIntro ? (
            <div className="flex min-h-full w-full min-w-0 flex-col">
              <IntroHero store={store} state={state} />
            </div>
          ) : (
            <div className="w-full min-w-0 max-w-none px-6 py-5">
              <div className="flex min-w-0 flex-col gap-3">
                <div className="flex min-w-0 flex-nowrap items-center gap-2 overflow-hidden">
                  <h1 className="m-0 min-w-0 truncate text-[18px] font-bold tracking-tight whitespace-nowrap">
                    {state.demo ? "示例：AI 视频赛道" : state.busy === "collect" ? `正在搜集…（已返回 ${state.logs.length} 项）` : state.busy === "topics" ? "正在生成选题…" : state.activeTab === "R" ? "复刻同款" : state.activeTab === "L" ? "Popost 模板库" : "搜集结果"}
                  </h1>
                  {state.demo ? <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-700 dark:text-amber-400">示例数据</span> : null}
                  <div className="ml-auto flex shrink-0 flex-nowrap items-center gap-2 text-[11.5px] whitespace-nowrap text-muted-foreground">
                    <span><b className="font-mono text-foreground">{total}</b> 条内容</span>
                    {containerWidth >= 640 ? <span className="inline">· 调用记录 <b className="font-mono text-foreground">{state.logs.length || "—"}</b>{failed ? `（${failed} 次未取到数据）` : ""}</span> : null}
                    {state.lastCarousel && !state.carousel ? <Button size="sm" variant="soft" icon="spark" onClick={() => state.lastCarousel && store.openCarousel(state.lastCarousel)}>继续上次图文</Button> : null}
                    {state.runId ? <Button size="sm" variant="ghost" onClick={() => store.reset()}>回首页</Button> : null}
                  </div>
                </div>

                {total > 0 || state.topics.length > 0 ? (
                  <div className="grid min-w-0 gap-3 [grid-template-columns:repeat(auto-fit,minmax(160px,1fr))]">
                    {(() => {
                      const platformKeys = (["yt", "tt", "ch", "rd", "x", "xhs", "dy", "bili", "wx"] as SourceKey[]).filter((k) => (state.data[k] as unknown[]).length > 0);
                      const topKey = platformKeys.sort((a, b) => (state.data[b] as unknown[]).length - (state.data[a] as unknown[]).length)[0];
                      const ch = state.data.ch.length ? channelInsights(state.data.ch, state.settings.form.channel) : null;
                      const groups = state.data.cm.length ? groupComments(state.data.cm) : [];
                      const topGroup = groups[0];
                      return [
                        { label: "内容总数", value: String(total), hint: `${platformKeys.length} 个平台有数据` },
                        { label: "最高平台", value: topKey ? topKey.toUpperCase() : "—", hint: topKey ? `${(state.data[topKey] as unknown[]).length} 条` : "暂无" },
                        { label: "对标频道短视频中位数", value: ch ? fmt(ch.shortMedian) : "—", hint: ch ? `长视频 ${fmt(ch.longMedian)}` : "未填频道" },
                        { label: "评论区首要需求", value: topGroup ? topGroup.label : "—", hint: topGroup ? `${topGroup.count} 条 · ${fmt(topGroup.likes)} 赞` : "未抓取热评" },
                      ];
                    })().map((kpi) => (
                      <div key={kpi.label} className="vt-kpi min-w-0 rounded-xl border border-border bg-card px-3 py-2.5 shadow-sm">
                        <div className="truncate text-[11px] text-muted-foreground">{kpi.label}</div>
                        <div className="mt-0.5 font-mono text-[18px] leading-none font-extrabold">{kpi.value}</div>
                        <div className="mt-1 truncate text-[10.5px] text-muted-foreground">{kpi.hint}</div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {state.busy === "collect" ? (
                  <div className="h-1 overflow-hidden rounded-full bg-muted">
                    <i className="block h-full w-1/3 animate-pulse rounded-full bg-[#1638ff]" />
                  </div>
                ) : null}

                {state.error ? <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12.5px] leading-relaxed text-red-600 dark:text-red-400">{state.error}</div> : null}

                {!busy && state.logs.length && total === 0 && state.activeTab === "T" ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-700 dark:text-amber-400">
                    <span className="min-w-0 flex-1">本次没有取到任何内容：请展开下面的调用记录查看每个平台的具体失败原因（常见为网络无法直连、页面被风控或需要登录）。</span>
                    <Button size="sm" variant="secondary" onClick={() => void store.collect()}>重新搜集</Button>
                  </div>
                ) : null}

                {state.logs.length ? (
                  <details className="rounded-xl border border-border bg-card" open={state.busy === "collect" ? true : undefined}>
                    <summary className="cursor-pointer list-none px-3 py-2 text-[12px] text-muted-foreground">调用记录 · {state.logs.length} 次{failed ? `，${failed} 次失败` : ""}</summary>
                    <div className="max-h-44 overflow-y-auto border-t border-border px-3 py-2 font-mono text-[11.5px] leading-relaxed">
                      {state.logs.map((log, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className={log.ok ? "text-emerald-600" : "text-red-600"}>{log.ok ? "✓" : "✗"}</span>
                          <span className="min-w-0 flex-1 truncate">{log.label}</span>
                          <span className="text-muted-foreground">{log.ok ? `${log.count ?? 0} 条` : (log.err ?? "失败").slice(0, 48)}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                ) : null}

                <div className="vt-tabs flex min-w-0 flex-nowrap items-center gap-1 overflow-x-auto p-1 whitespace-nowrap rounded-lg [scrollbar-width:none]">
                  {([
                    ["T", `选题 ${tabCounts.T || ""}`],
                    ["M", `爆款素材 ${tabCounts.M || ""}`],
                    ["R", "复刻"],
                    ["L", `模板库 ${tabCounts.L}`],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={state.activeTab === key}
                      onClick={() => store.setActiveTab(key)}
                      className={`shrink-0 rounded-md px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors ${state.activeTab === key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:bg-card/60 hover:text-foreground"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {state.activeTab === "T" ? (
                  <TopicPane store={store} state={state} onShowEvidence={showEvidence} />
                ) : state.activeTab === "M" ? (
                  <MaterialPane
                    store={store}
                    state={state}
                    source={source}
                    setSource={(next) => { setSource(next); setEvidence(null); }}
                    evidence={evidence}
                    onBackToTopics={() => { setEvidence(null); store.setActiveTab("T"); }}
                    onRemake={remakeFromUrl}
                  />
                ) : state.activeTab === "R" ? (
                  <RemakePane store={store} state={state} templates={ALL_TEMPLATES} />
                ) : (
                  <TemplatesPane store={store} state={state} templates={ALL_TEMPLATES} />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {state.carousel ? <CarouselEditor store={store} doc={state.carousel} /> : null}
      {state.toast ? (
        <div
          role="status"
          className={`pointer-events-auto absolute bottom-4 left-1/2 z-[80] flex max-w-[min(92%,32rem)] -translate-x-1/2 items-center gap-2 rounded-xl border px-3.5 py-2 text-[12.5px] font-semibold shadow-2xl ${
            state.toast.tone === "error"
              ? "border-red-500/40 bg-red-950/95 text-red-100"
              : state.toast.tone === "success"
                ? "border-emerald-500/40 bg-emerald-950/95 text-emerald-100"
                : "border-border bg-card text-foreground"
          }`}
        >
          <span className="min-w-0 break-words">{state.toast.message}</span>
          <button type="button" aria-label="关闭提示" className="shrink-0 opacity-70 hover:opacity-100" onClick={() => store.dismissToast()}>×</button>
        </div>
      ) : null}
    </div>
  );
}

