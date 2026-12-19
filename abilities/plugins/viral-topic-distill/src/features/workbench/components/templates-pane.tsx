import { useMemo, useState, type ReactElement } from "react";
import { useActivityTab } from "@astravia-org/plugin-sdk";
import type { TemplateEntry } from "../../../domain/types";
import type { WorkbenchStore } from "../../../services/store";
import { Button } from "../../../shared/components/button";
import { GENERIC_TEMPLATE_HTML } from "../../../reference/generic-template-html.generated";
import { TemplateCover } from "./template-cover";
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
  const [category, setCategory] = useState("all");
  const tab = useActivityTab();
  const [previewOpening, setPreviewOpening] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [guideId, setGuideId] = useState<string | null>(null);
  const [visible, setVisible] = useState(60);
  const platforms = useMemo(() => [...new Set(templates.map((t) => t.platform))], [templates]);
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of templates) {
      for (const c of t.categories ?? []) counts.set(c, (counts.get(c) ?? 0) + 1);
      if (!t.categories?.length) for (const g of t.goals.slice(0, 1)) counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return [...counts.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 24)
      .map(([name]) => name);
  }, [templates]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (platform !== "all" && t.platform !== platform) return false;
      if (category !== "all") {
        const tags = [...(t.categories ?? []), ...t.goals];
        if (!tags.some((tag) => tag === category || tag.includes(category))) return false;
      }
      if (!q) return true;
      const hay = [t.id, t.name, t.nameEn, t.summary, t.summaryEn, t.useWhen, ...t.goals, ...(t.categories ?? [])].join(" ").toLowerCase();
      return q.split(/\s+/).every((word) => hay.includes(word));
    });
  }, [templates, query, platform, category]);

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
        <SelectInput value={category} onChange={(e) => setCategory(e.target.value)} aria-label="模板分类" className="w-40">
          <option value="all">全部分类</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </SelectInput>
        <span className="ml-auto text-[11.5px] text-muted-foreground">共 {templates.length} 个模板 · 来自 Popost 模板库</span>
      </div>

      {filtered.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3">
          {filtered.slice(0, visible).map((t) => (
            <article key={t.id} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <TemplateCover template={t} store={store} />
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
                  <Button variant="soft" className="vt-pill w-full" onClick={() => use(t)}>用这个模板复刻 / 出选题</Button>
                  <Button
                    variant="secondary"
                    className="vt-pill w-full"
                    icon="spark"
                    busy={generatingId === t.id}
                    onClick={async () => {
                      if (generatingId) return;
                      setGeneratingId(t.id);
                      try {
                        await store.createCarouselFromTemplate(t, true);
                      } finally {
                        setGeneratingId(null);
                      }
                    }}
                  >
                    {generatingId === t.id ? "正在打开画布并生成…" : "用此模板生成可编辑图文"}
                  </Button>
                  <Button variant="ghost" className="vt-pill w-full" disabled={Boolean(generatingId)} onClick={() => void store.createCarouselFromTemplate(t, false)}>用此模板快速草稿</Button>
                  {GENERIC_TEMPLATE_HTML[t.id] ? (
                    <Button
                      variant="ghost"
                      className="vt-pill w-full"
                      icon="external"
                      busy={previewOpening === t.id}
                      onClick={async () => {
                        if (previewOpening) return;
                        setPreviewOpening(t.id);
                        try {
                          await store.openHtmlInBrowser({
                            name: `${t.id}-popost-template`,
                            html: GENERIC_TEMPLATE_HTML[t.id]!,
                            cwd: tab.cwd ?? undefined,
                          });
                        } finally {
                          setPreviewOpening(null);
                        }
                      }}
                    >
                      {previewOpening === t.id ? "正在外部浏览器打开…" : "在外部浏览器预览原版 HTML"}
                    </Button>
                  ) : null}
                  {t.guide ? (
                    <Button variant="ghost" className="vt-pill w-full" onClick={() => setGuideId(guideId === t.id ? null : t.id)}>{guideId === t.id ? "收起完整模板规范" : "查看完整模板规范"}</Button>
                  ) : null}
                  {guideId === t.id && t.guide ? (
                    <pre className="max-h-56 overflow-auto rounded-2xl border border-border bg-muted/30 p-2.5 font-sans text-[11px] leading-relaxed whitespace-pre-wrap">{t.guide}</pre>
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
