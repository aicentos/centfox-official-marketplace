import { useMemo, useState, type ReactElement } from "react";
import type { TemplateEntry } from "../../../domain/types";
import type { WorkbenchStore } from "../../../services/store";
import { Button } from "../../../shared/components/button";
import { GENERIC_TEMPLATE_HTML } from "../../../reference/generic-template-html.generated";
import { SmartImage } from "../../../shared/components/smart-image";
import placeholderCover from "../../../assets/placeholder-cover.svg";
import { SelectInput, TextInput } from "../../../shared/components/field";

const PLATFORM_LABELS: Record<string, string> = {
  generic: "通用结构",
  xiaohongshu: "小红书",
  tiktok: "TikTok",
  instagram: "Instagram",
};

export function TemplatesPane({
  store,
  templates,
}: {
  store: WorkbenchStore;
  templates: readonly TemplateEntry[];
}): ReactElement {
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("all");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [guideId, setGuideId] = useState<string | null>(null);
  const [visible, setVisible] = useState(60);
  const platforms = useMemo(() => [...new Set(templates.map((t) => t.platform))], [templates]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (platform !== "all" && t.platform !== platform) return false;
      if (!q) return true;
      const hay = [t.id, t.name, t.nameEn, t.summary, t.summaryEn, t.useWhen, ...t.goals].join(" ").toLowerCase();
      return q.split(/\s+/).every((word) => hay.includes(word));
    });
  }, [templates, query, platform]);

  const use = (t: TemplateEntry) => {
    store.updateRemake({
      templateId: t.id,
      brief: `使用「${t.name}」结构：${t.useWhen}`,
    });
    store.setActiveTab("R");
    store.notify(`已套用模板：${t.name}`);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3 shadow-sm">
        <div className="w-full [max-width:20rem]">
          <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索模板：观点解读 / 对比 / 带货 / 教程…" aria-label="搜索模板" />
        </div>
        <SelectInput value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="模板平台" className="w-40">
          <option value="all">全部平台</option>
          {platforms.map((p) => <option key={p} value={p}>{PLATFORM_LABELS[p] ?? p}</option>)}
        </SelectInput>
        <span className="ml-auto text-[11.5px] text-muted-foreground">共 {templates.length} 个模板 · 来自 Popost 模板库</span>
      </div>

      {filtered.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3">
          {filtered.slice(0, visible).map((t) => (
            <article key={t.id} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              {t.previews[0] ? (
                <div className="relative aspect-[4/5] max-h-56 overflow-hidden bg-muted">
                  <span className="absolute inset-0 flex flex-col justify-end gap-1 bg-gradient-to-br from-[#1b2350] to-[#0d0f13] p-3 text-white">
                    <small className="text-[10px] font-bold tracking-wide opacity-70">{PLATFORM_LABELS[t.platform] ?? t.platform}</small>
                    <span className="text-[14px] font-bold">{t.name}</span>
                  </span>
                  <SmartImage store={store} src={t.previews[0]} fallbackSrc={placeholderCover} alt={t.name} loading="lazy" className="absolute inset-0 size-full object-cover" />
                </div>
              ) : (
                <div className="flex aspect-[4/3] flex-col justify-end gap-1 bg-gradient-to-br from-[#1b2350] to-[#0d0f13] p-3 text-white">
                  <small className="text-[10px] font-bold tracking-wide opacity-70">{PLATFORM_LABELS[t.platform] ?? t.platform}</small>
                  <span className="text-[14px] font-bold">{t.name}</span>
                </div>
              )}
              <div className="flex flex-1 flex-col gap-1.5 p-3">
                <div className="flex items-start gap-2">
                  <h3 className="m-0 min-w-0 flex-1 text-[13.5px] leading-snug font-bold break-words">{t.name}</h3>
                  <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">{PLATFORM_LABELS[t.platform] ?? t.platform}</span>
                </div>
                {t.nameEn && t.nameEn !== t.id ? <div className="text-[11px] text-muted-foreground">{t.nameEn}</div> : null}
                <p className="m-0 text-[12px] leading-relaxed break-words text-foreground/80">{t.summary}</p>
                <p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground"><b>适用：</b>{t.useWhen}</p>
                <p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground"><b>产出：</b>{t.output}</p>
                <div className="mt-auto grid gap-1.5 pt-1.5">
                  <Button variant="soft" className="w-full" onClick={() => use(t)}>用这个模板复刻 / 出选题</Button>
                  <Button variant="secondary" className="w-full" icon="spark" onClick={() => void store.createCarouselFromTemplate(t, true)}>用此模板生成可编辑图文</Button>
                  <Button variant="ghost" className="w-full" onClick={() => void store.createCarouselFromTemplate(t, false)}>用此模板快速草稿</Button>
                  {GENERIC_TEMPLATE_HTML[t.id] ? (
                    <Button variant="ghost" className="w-full" onClick={() => setPreviewId(previewId === t.id ? null : t.id)}>预览 Popost 原版 HTML 版式</Button>
                  ) : null}
                  {t.guide ? (
                    <Button variant="ghost" className="w-full" onClick={() => setGuideId(guideId === t.id ? null : t.id)}>{guideId === t.id ? "收起完整模板规范" : "查看完整模板规范"}</Button>
                  ) : null}
                  {guideId === t.id && t.guide ? (
                    <pre className="max-h-56 overflow-auto rounded-lg border border-border bg-muted/30 p-2 font-sans text-[11px] leading-relaxed whitespace-pre-wrap">{t.guide}</pre>
                  ) : null}
                  {previewId === t.id && GENERIC_TEMPLATE_HTML[t.id] ? (
                    <iframe title={`${t.name} 原版预览`} srcDoc={GENERIC_TEMPLATE_HTML[t.id]} sandbox="" className="h-72 w-full rounded-lg border border-border bg-white" />
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-muted/25 px-4 py-10 text-center text-[12.5px] text-muted-foreground">没有匹配的模板，换个关键词试试。</div>
      )}
      {filtered.length > visible ? (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setVisible((v) => v + 60)}>加载更多（已显示 {Math.min(visible, filtered.length)} / {filtered.length}）</Button>
        </div>
      ) : null}
    </div>
  );
}
