import { useEffect, useRef, useState, type ReactElement } from "react";
import { ModelPicker } from "@astravia-org/plugin-sdk";
import type { WorkbenchState, WorkbenchStore } from "../../../services/store";
import { Button } from "../../../shared/components/button";
import { SelectInput } from "../../../shared/components/field";
import { LogoMark } from "../../../shared/components/icons";

export function WorkbenchTopbar({
  store,
  state,
  compact = false,
  containerWidth = 640,
}: {
  store: WorkbenchStore;
  state: WorkbenchState;
  compact?: boolean;
  containerWidth?: number;
}): ReactElement {
  const [open, setOpen] = useState<null | "history" | "model">(null);
  const [historyTab, setHistoryTab] = useState<"S" | "R" | "C">("S");
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const imageModelValue = `${state.settings.imageProvider}::${state.settings.imageModel}`;
  const videoModelValue = `${state.settings.videoProvider}::${state.settings.videoModel}`;
  const imageChoices = state.imageOptions.map((o) => ({ value: `${o.providerId}::${o.modelId ?? ""}`, label: `${o.providerName}${o.modelName ? ` · ${o.modelName}` : ""}` }));
  const videoChoices = state.videoOptions.map((o) => ({ value: `${o.providerId}::${o.modelId ?? ""}`, label: `${o.providerName}${o.modelName ? ` · ${o.modelName}` : ""}` }));

  const exportBackup = async () => {
    const data = await store.exportBackup();
    const blob = new Blob([data], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `youtube-topic-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };

  const importBackup = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text().catch(() => "");
    if (text) await store.importBackup(text);
  };

  return (
    <header className="flex h-14 min-w-0 shrink-0 flex-nowrap items-center gap-2 overflow-visible border-b border-border bg-card px-4" ref={box}>
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <LogoMark className="size-8 shrink-0" />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[15px] font-extrabold tracking-tight whitespace-nowrap">爆款选题工作台</div>
          {compact || containerWidth < 620 ? null : <div className="truncate text-[11.5px] text-muted-foreground">搜集各平台爆款，一键出选题 · 复刻同款</div>}
        </div>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <Button size="sm" variant="ghost" className="vt-glass-btn" icon="home" title="回到首页 / 新建搜集" onClick={() => { store.reset(); store.setActiveTab("T"); }}>
          {containerWidth >= 620 ? <span>首页</span> : null}
        </Button>
        <Button size="sm" variant={state.favoritesOpen ? "primary" : "ghost"} className="vt-glass-btn" icon={state.favoritesOpen ? "starOn" : "star"} title="查看收藏的选题" onClick={() => { store.setActiveTab("T"); store.setFavoritesOpen(!state.favoritesOpen); }}>
          {containerWidth >= 620 ? <span>收藏 {state.favorites.length || ""}</span> : null}
        </Button>
        {state.carouselLibrary.length ? (
          <Button size="sm" variant="secondary" className="vt-glass-btn" icon="image" title="我的图文项目" onClick={() => { setHistoryTab("C"); setOpen(open === "history" && historyTab === "C" ? null : "history"); }}>
            {containerWidth >= 620 ? <span>图文</span> : null}
          </Button>
        ) : null}
        <div className="relative">
          <Button size="sm" variant="secondary" className="vt-glass-btn" icon="history" title="历史记录、收藏与备份" aria-haspopup="dialog" aria-expanded={open === "history"} onClick={() => setOpen(open === "history" ? null : "history")}>
            {containerWidth >= 620 ? <span>历史记录</span> : null}
            <span className="text-[11px] text-muted-foreground">{state.history.length + state.remakeHistory.length || ""}</span>
          </Button>
          {open === "history" ? (
            <div role="dialog" aria-label="历史记录" className="absolute right-0 top-full z-40 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-border bg-card p-0 whitespace-normal shadow-2xl" style={{ width: Math.min(544, Math.max(260, containerWidth - 24)) }}>
              <div className="flex items-center gap-2 border-b border-border px-4 py-3">
                <b className="text-[13px]">历史记录</b>
                <span className="text-[11.5px] text-muted-foreground">存在插件存储里</span>
                <span className="flex-1" />
                <Button size="sm" variant="secondary" onClick={() => void exportBackup()}>导出备份</Button>
                <label className="inline-flex cursor-pointer items-center rounded-lg border border-border bg-card px-2 py-1 text-[12px] font-semibold hover:bg-muted/70">
                  导入
                  <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => void importBackup(e.target.files?.[0])} />
                </label>
              </div>
              <div className="flex items-center gap-1 border-b border-border px-4 pt-2">
                {([["S", `搜集 ${state.history.length}`], ["R", `复刻 ${state.remakeHistory.length}`], ["C", `图文 ${state.carouselLibrary.length}`]] as const).map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setHistoryTab(k)} className={`border-b-2 px-2.5 py-2 text-[12.5px] ${historyTab === k ? "border-[#1638ff] font-semibold text-foreground" : "border-transparent text-muted-foreground"}`}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="max-h-80 overflow-y-auto p-2">
                {historyTab === "S" ? (
                  state.history.length ? (
                    state.history.map((run) => (
                      <div key={run.id} className={`flex items-center gap-2 rounded-xl px-3 py-2 ${run.id === state.runId ? "bg-[#eef1ff] dark:bg-[#161d45]" : ""}`}>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12.5px] font-semibold">{run.title}</div>
                          <div className="truncate text-[11px] text-muted-foreground">{new Date(run.ts).toLocaleString()} · {run.topics.length} 个选题</div>
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => { store.openRun(run.id); setOpen(null); }}>打开</Button>
                        <Button size="sm" variant="ghost" icon="close" aria-label="删除这条记录" onClick={() => void store.deleteRun(run.id)} />
                      </div>
                    ))
                  ) : (
                    <p className="px-3 py-6 text-center text-[12px] text-muted-foreground">还没有搜集记录</p>
                  )
                ) : historyTab === "C" ? (
                  state.carouselLibrary.length ? (
                    state.carouselLibrary.map((doc) => (
                      <div key={doc.id} className="flex items-center gap-2 rounded-xl px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12.5px] font-semibold">{doc.title}</div>
                          <div className="truncate text-[11px] text-muted-foreground">{new Date(doc.updatedAt).toLocaleString()} · {doc.pages.length} 页 · {doc.ratio}</div>
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => { store.openCarouselById(doc.id); setOpen(null); }}>打开</Button>
                        <Button size="sm" variant="ghost" onClick={() => void store.duplicateCarousel(doc.id)}>复制</Button>
                        <Button size="sm" variant="ghost" icon="close" aria-label="删除这份图文" onClick={() => void store.deleteCarouselFromLibrary(doc.id)} />
                      </div>
                    ))
                  ) : (
                    <p className="px-3 py-6 text-center text-[12px] text-muted-foreground">还没有保存的图文项目</p>
                  )
                ) : state.remakeHistory.length ? (
                  state.remakeHistory.map((rec) => (
                    <div key={rec.id} className="flex items-center gap-2 rounded-xl px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12.5px] font-semibold">{rec.platform} · {rec.brief || rec.post?.title || rec.url}</div>
                        <div className="truncate text-[11px] text-muted-foreground">{new Date(rec.ts).toLocaleString()}</div>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => { store.openRemakeRecord(rec.id); setOpen(null); }}>打开</Button>
                      <Button size="sm" variant="ghost" icon="close" aria-label="删除这条复刻记录" onClick={() => void store.deleteRemakeRecord(rec.id)} />
                    </div>
                  ))
                ) : (
                  <p className="px-3 py-6 text-center text-[12px] text-muted-foreground">还没有复刻记录</p>
                )}
              </div>
              {state.favorites.length ? (
                <div className="border-t border-border bg-muted/30 p-3">
                  <div className="mb-1 flex items-center gap-2 text-[12px]">
                    <b>★ 收藏的选题</b>
                    <span className="text-muted-foreground">{state.favorites.length}</span>
                    <span className="flex-1" />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void store.copyText(
                          `# 收藏的选题\n\n${state.favorites.map((f, i) => `${i + 1}. **${f.t}**（${f.fmt ?? ""}）\n   ${f.why}`).join("\n")}`,
                        )
                      }
                    >
                      全部复制为 Markdown
                    </Button>
                  </div>
                  {state.favorites.slice(0, 8).map((f) => (
                    <div key={f.id} className="flex items-center gap-2 py-0.5 text-[12px]">
                      <span className="text-amber-500">★</span>
                      <span className="min-w-0 flex-1 truncate font-medium">{f.t}</span>
                      <span className="max-w-32 truncate text-muted-foreground">{f.title}</span>
                      <Button size="sm" variant="ghost" onClick={() => void store.removeFavorite(f.id)}>取消</Button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="relative">
          <Button size="sm" variant="secondary" className="vt-glass-btn" icon="settings" title="选择宿主已配置的文本 / 图片 / 视频模型" aria-haspopup="dialog" aria-expanded={open === "model"} onClick={() => { if (open !== "model") void store.refreshModels(); setOpen(open === "model" ? null : "model"); }}>
            {containerWidth >= 520 ? <span>模型</span> : null}
          </Button>
          {open === "model" ? (
            <div role="dialog" aria-label="宿主模型设置" className="absolute right-0 top-full z-40 mt-2 max-h-[75vh] overflow-y-auto rounded-2xl border border-border bg-card p-4 whitespace-normal shadow-2xl" style={{ width: Math.min(368, Math.max(240, containerWidth - 24)) }}>
              <div className="mb-1 flex items-center gap-2">
                <b className="text-[13px]">使用宿主模型</b>
                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">无需插件 Key</span>
              </div>
              <p className="m-0 mb-3 text-[11.5px] leading-relaxed text-muted-foreground">
                AI 文本与图片/视频都走 Astravia 已经配置好的国内外模型，插件不保存任何密钥。宿主媒体提供方：已发现 {state.mediaProviderCount} 个，图片模型 {imageChoices.length} 个，视频模型 {videoChoices.length} 个。
              </p>
              {state.modelErrors.media ? (
                <div className="mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-red-600 dark:text-red-400">
                  <div>媒体模型读取失败：{state.modelErrors.media}{/permission|权限/i.test(state.modelErrors.media) ? "（请到 设置 → 能力 → 插件 里重新授权）" : ""}</div>
                </div>
              ) : null}
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-col gap-1">
                  <span className="text-[11.5px] text-muted-foreground">文本模型（出选题 / 复刻方案 / 洞察）· 使用宿主模型选择器</span>
                  <ModelPicker
                    value={state.settings.textModel || null}
                    onChange={(modelKey) => void store.updateSettings({ textModel: modelKey ?? "" })}
                    emptyOption={{ label: "跟随宿主默认模型" }}
                    placeholder="跟随宿主默认模型"
                    ariaLabel="文本模型"
                    variant="field"
                    className="w-full"
                    menuClassName="z-[70]"
                  />
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] text-muted-foreground">图片模型（封面 / 分镜图）{imageChoices.length ? ` · 已读取 ${imageChoices.length} 个` : ""}</span>
                  <SelectInput
                    value={imageModelValue}
                    onChange={(e) => {
                      const [providerId = "", modelId = ""] = e.target.value.split("::");
                      void store.updateSettings({ imageProvider: providerId, imageModel: modelId });
                    }}
                  >
                    {imageChoices.length ? imageChoices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>) : <option value={imageModelValue}>{state.settings.imageProvider ? `上次选择：${state.settings.imageProvider}${state.settings.imageModel ? ` / ${state.settings.imageModel}` : ""}` : "未读取到宿主图片模型"}</option>}
                  </SelectInput>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11.5px] text-muted-foreground">视频模型（复刻视频）{videoChoices.length ? ` · 已读取 ${videoChoices.length} 个` : ""}</span>
                  <SelectInput
                    value={videoModelValue}
                    onChange={(e) => {
                      const [providerId = "", modelId = ""] = e.target.value.split("::");
                      void store.updateSettings({ videoProvider: providerId, videoModel: modelId });
                    }}
                  >
                    {videoChoices.length ? videoChoices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>) : <option value={videoModelValue}>{state.settings.videoProvider ? `上次选择：${state.settings.videoProvider}${state.settings.videoModel ? ` / ${state.settings.videoModel}` : ""}` : "未读取到宿主视频模型"}</option>}
                  </SelectInput>
                </label>
              </div>
              <div className="mt-3 flex justify-end">
                <Button size="sm" variant="secondary" icon="refresh" busy={state.modelBusy} onClick={() => void store.refreshModels()}>{state.modelBusy ? "读取中…" : "重新读取宿主模型"}</Button>
              </div>
            </div>
          ) : null}
        </div>
        <Button size="sm" variant={state.activeTab === "L" ? "primary" : "secondary"} className="vt-glass-btn" icon="spark" title="Popost 模板库" onClick={() => store.setActiveTab(state.activeTab === "L" ? "T" : "L")}>
          {containerWidth >= 520 ? <span>模板库</span> : null}
        </Button>
      </div>
    </header>
  );
}
