import { useEffect, useRef, useState, type ReactElement } from "react";
import { ModelPicker } from "@astravia-org/plugin-sdk";
import type { WorkbenchState, WorkbenchStore } from "../../../services/store";
import { Button } from "../../../shared/components/button";
import { SelectInput } from "../../../shared/components/field";
import { LogoMark } from "../../../shared/components/icons";
import { SolarIcon } from "../../../shared/components/solar-icons";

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
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState<"S" | "R" | "C">("S");
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (box.current?.contains(target as Node)) return;
      // 宿主 ModelPicker 的选项菜单可能挂在 portal 中，点击选项时不能把模型弹窗关掉。
      if (target?.closest?.('[role="listbox"], [role="option"], [role="menu"], [role="combobox"], [data-radix-popper-content-wrapper]')) return;
      setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!tutorialOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setTutorialOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tutorialOpen]);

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
    <>
    <header className="vt-masthead min-w-0 shrink-0 flex-nowrap overflow-visible" ref={box}>
      <div className="vt-masthead-brand">
        <LogoMark className="size-8 shrink-0" />
        <div className="min-w-0 leading-tight">
          <div className="vt-masthead-title truncate">爆款选题工作台</div>
          {compact || containerWidth < 620 ? null : <div className="vt-masthead-sub truncate">搜集各平台爆款，一键出选题 · 复刻同款</div>}
        </div>
      </div>
      <div className="vt-masthead-actions">
        <Button size="sm" variant="ghost" title="回到首页 / 新建搜集" onClick={() => { store.reset(); store.setActiveTab("T"); }}>
          <SolarIcon name="home" className="size-4 shrink-0" style={{ color: "#4f7cff" }} />
          {containerWidth >= 620 ? <span>首页</span> : null}
        </Button>
        <Button size="sm" variant={state.favoritesOpen ? "primary" : "ghost"} title="查看收藏的选题" onClick={() => { store.setActiveTab("T"); store.setFavoritesOpen(!state.favoritesOpen); }}>
          <SolarIcon name="star" className="size-4 shrink-0" style={{ color: state.favoritesOpen ? "#ffffff" : "#f5a524" }} />
          {containerWidth >= 620 ? <span>收藏 {state.favorites.length || ""}</span> : null}
        </Button>
        {state.carouselLibrary.length ? (
          <Button size="sm" variant="ghost" title="我的图文项目" onClick={() => { setHistoryTab("C"); setOpen(open === "history" && historyTab === "C" ? null : "history"); }}>
            <SolarIcon name="gallery" className="size-4 shrink-0" style={{ color: "#a855f7" }} />
            {containerWidth >= 620 ? <span>图文</span> : null}
          </Button>
        ) : null}
        <div className="relative">
          <Button size="sm" variant="ghost" title="历史记录、收藏与备份" aria-haspopup="dialog" aria-expanded={open === "history"} onClick={() => setOpen(open === "history" ? null : "history")}>
            <SolarIcon name="history" className="size-4 shrink-0" style={{ color: "#14b8a6" }} />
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
          <Button size="sm" variant="ghost" title="选择宿主已配置的文本 / 图片 / 视频模型" aria-haspopup="dialog" aria-expanded={open === "model"} onClick={() => { if (open !== "model") void store.refreshModels(); setOpen(open === "model" ? null : "model"); }}>
            <SolarIcon name="cpu" className="size-4 shrink-0" style={{ color: "#ff7454" }} />
            {containerWidth >= 520 ? <span>模型</span> : null}
          </Button>
          {open === "model" ? (
            <div role="dialog" aria-label="宿主模型设置" className="absolute right-0 top-full z-40 mt-2 max-h-[75vh] overflow-y-auto rounded-2xl border border-border bg-card p-4 whitespace-normal shadow-2xl" style={{ width: Math.min(388, Math.max(260, containerWidth - 24)) }}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <b className="text-[13px]">使用宿主模型</b>
                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">无需插件 Key</span>
                <Button size="sm" variant="ghost" icon="refresh" busy={state.modelBusy} className="ml-auto" onClick={() => void store.refreshModels()}>{state.modelBusy ? "读取中…" : "刷新模型"}</Button>
              </div>
              <p className="m-0 mb-3 text-[11.5px] leading-relaxed text-muted-foreground">
                文本与图片/视频都走 Astravia 已配置的国内外模型，插件不保存任何密钥。宿主媒体提供方 {state.mediaProviderCount} 个 · 图片模型 {imageChoices.length} 个 · 视频模型 {videoChoices.length} 个。
              </p>
              {state.modelErrors.media ? (
                <div className="mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-red-600 dark:text-red-400">
                  <div>媒体模型读取失败：{state.modelErrors.media}{/permission|权限/i.test(state.modelErrors.media) ? "（请到 设置 → 能力 → 插件 里重新授权）" : ""}</div>
                </div>
              ) : null}
              <div className="flex flex-col gap-2">
                <div className="vt-model-card">
                  <div className="flex items-center gap-2">
                    <span className="vt-model-label">文本模型</span>
                    <span className="vt-model-hint">出选题 / 复刻方案 / 洞察</span>
                  </div>
                  <ModelPicker
                    value={state.settings.textModel || null}
                    onChange={(modelKey) => void store.updateSettings({ textModel: modelKey ?? "" })}
                    emptyOption={{ label: "跟随宿主默认模型" }}
                    placeholder="跟随宿主默认模型"
                    ariaLabel="文本模型"
                    variant="field"
                    className="vt-model-control w-full"
                    menuClassName="z-[70]"
                  />
                </div>
                <div className="vt-model-card">
                  <div className="flex items-center gap-2">
                    <span className="vt-model-label">图片模型</span>
                    <span className="vt-model-hint">封面 / 分镜图{imageChoices.length ? ` · 已读取 ${imageChoices.length} 个` : ""}</span>
                  </div>
                  <SelectInput
                    value={imageModelValue}
                    aria-label="图片模型"
                    className="vt-model-control w-full"
                    onChange={(e) => {
                      const [providerId = "", modelId = ""] = e.target.value.split("::");
                      void store.updateSettings({ imageProvider: providerId, imageModel: modelId });
                    }}
                  >
                    {imageChoices.length ? imageChoices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>) : <option value={imageModelValue}>{state.settings.imageProvider ? `上次选择：${state.settings.imageProvider}${state.settings.imageModel ? ` / ${state.settings.imageModel}` : ""}` : "未读取到宿主图片模型"}</option>}
                  </SelectInput>
                </div>
                <div className="vt-model-card">
                  <div className="flex items-center gap-2">
                    <span className="vt-model-label">视频模型</span>
                    <span className="vt-model-hint">复刻视频{videoChoices.length ? ` · 已读取 ${videoChoices.length} 个` : ""}</span>
                  </div>
                  <SelectInput
                    value={videoModelValue}
                    aria-label="视频模型"
                    className="vt-model-control w-full"
                    onChange={(e) => {
                      const [providerId = "", modelId = ""] = e.target.value.split("::");
                      void store.updateSettings({ videoProvider: providerId, videoModel: modelId });
                    }}
                  >
                    {videoChoices.length ? videoChoices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>) : <option value={videoModelValue}>{state.settings.videoProvider ? `上次选择：${state.settings.videoProvider}${state.settings.videoModel ? ` / ${state.settings.videoModel}` : ""}` : "未读取到宿主视频模型"}</option>}
                  </SelectInput>
                </div>
              </div>
            </div>
          ) : null}
        </div>
        <Button size="sm" variant="ghost" title="使用教程与说明" onClick={() => setTutorialOpen(true)}>
          <SolarIcon name="help" className="size-4 shrink-0" style={{ color: "#22c55e" }} />
          {containerWidth >= 620 ? <span>使用教程</span> : null}
        </Button>
        <Button size="sm" variant={state.activeTab === "L" ? "primary" : "ghost"} title="Popost 模板库" onClick={() => store.setActiveTab(state.activeTab === "L" ? "T" : "L")}>
          <SolarIcon name="layers" className="size-4 shrink-0" style={{ color: state.activeTab === "L" ? "#ffffff" : "#ff2b83" }} />
          {containerWidth >= 520 ? <span>模板库</span> : null}
        </Button>
      </div>
    </header>
    {tutorialOpen ? (
      <div role="dialog" aria-modal="true" aria-label="使用教程" className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-4" onClick={() => setTutorialOpen(false)}>
        <div className="flex max-h-[88vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[14px] bg-card shadow-2xl" onClick={(event) => event.stopPropagation()}>
          <div className="flex items-center gap-2.5 px-5 pt-4 pb-3">
            <SolarIcon name="help" className="size-5" style={{ color: "#22c55e" }} />
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-extrabold">使用教程与说明</div>
              <div className="text-[11.5px] text-muted-foreground">三步跑通：搜集素材 → 出选题 → 做封面 / 图文 / 复刻同款</div>
            </div>
            <Button size="icon" variant="ghost" icon="close" aria-label="关闭使用教程" onClick={() => setTutorialOpen(false)} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 text-[12.5px] leading-relaxed">
            <div className="mb-3 rounded-xl bg-[var(--vt-inset)] p-3.5">
              <b className="block text-[13px]">1. 搜集对标素材</b>
              <p className="m-0 mt-1 text-muted-foreground">左侧填写我的定位、赛道关键词、YouTube 对标频道、Reddit 社区；更多平台可填 X 账号、小红书 / 抖音 / 微信视频号关键词。点「开始搜集」抓取公开网页数据；没有网络数据时点「看示例数据」或「导入素材 JSON」也能完整体验。</p>
            </div>
            <div className="mb-3 rounded-xl bg-[var(--vt-inset)] p-3.5">
              <b className="block text-[13px]">2. 生成选题与封面</b>
              <p className="m-0 mt-1 text-muted-foreground">点「出选题」，宿主文本模型会按真实数据给出 10 个带依据的选题。可收藏选题、复制 Markdown、下载数据；点「出封面」使用右上角「模型」里选中的宿主图片模型生成封面，支持批量排队、随时取消、失败重试，点击缩略图可全屏预览和下载。</p>
            </div>
            <div className="mb-3 rounded-xl bg-[var(--vt-inset)] p-3.5">
              <b className="block text-[13px]">3. 生成可编辑图文</b>
              <p className="m-0 mt-1 text-muted-foreground">选题右侧「做图文」可生成多页可编辑画布：支持拖拽、缩放、裁剪、滤镜、模板、撤销重做、批量生成配图与导出 PNG/JPG/HTML/PDF/ZIP/SVG。点击画布元素可让宿主 AI 局部修改；点击空白处或按 ⌘/Ctrl+A 选中整页，再让 AI 重排或插入真实图片。</p>
            </div>
            <div className="mb-3 rounded-xl bg-[var(--vt-inset)] p-3.5">
              <b className="block text-[13px]">4. 复刻同款</b>
              <p className="m-0 mt-1 text-muted-foreground">粘贴抖音、小红书、视频号、X、TikTok、YouTube、B 站等链接到页面顶部搜索框或「复刻」页，解析原帖后生成拆解、保留/换掉、分镜与可编辑指令；也可以不填链接，直接填写内容描述让宿主模型出方案。支持逐镜生图/生视频、字幕样式、配音配乐与导出剪映草稿/SRT/分镜脚本。</p>
            </div>
            <div className="rounded-xl bg-[var(--vt-inset)] p-3.5">
              <b className="block text-[13px]">模型与数据说明</b>
              <p className="m-0 mt-1 text-muted-foreground">所有文本、图片、视频生成都复用 Astravia 已配置的国内/国外模型，不需要在插件里填写任何 Key。素材来自可公开访问的网页，部分平台可能被风控或需要登录；抓取失败会在调用记录中写明原因，不会编造数据。微信视频号通过公开索引与链接解析获取。</p>
            </div>
          </div>
        </div>
      </div>
    ) : null}
    </>
  );
}
