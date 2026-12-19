import { useState, type ReactElement } from "react";
import type { SourceKey, VideoItem, RedditItem } from "../../../domain/types";
import type { WorkbenchState, WorkbenchStore } from "../../../services/store";
import { PLATFORM_META, metricOf } from "../../../domain/remake-text";
import { fmt, mmss } from "../../../domain/format";
import { Button } from "../../../shared/components/button";
import { Icon } from "../../../shared/components/icons";

interface CardItem {
  title: string;
  sub?: string;
  metric: number;
  metricLabel: string;
  url?: string;
  thumb?: string;
  dur?: number | null;
  open?: string;
  chips?: string[];
}

export function MaterialPane({
  store,
  state,
  source,
  setSource,
  evidence,
  onBackToTopics,
  onRemake,
}: {
  store: WorkbenchStore;
  state: WorkbenchState;
  source: SourceKey;
  setSource: (source: SourceKey) => void;
  evidence: { i: number; k: SourceKey; why: string } | null;
  onBackToTopics: () => void;
  onRemake: (url: string) => void;
}): ReactElement {
  const [view, setView] = useState<"card" | "list">("card");
  const [expanded, setExpanded] = useState(false);
  const keys = (Object.keys(PLATFORM_META) as SourceKey[]).filter((k) => (state.data[k] as unknown[]).length > 0);
  const active = keys.includes(source) ? source : keys[0] ?? "yt";
  const meta = PLATFORM_META[active];
  const raw = (state.data[active] ?? []) as Array<VideoItem | RedditItem>;
  const items: CardItem[] = raw.map((item) => {
    if (active === "rd") {
      const r = item as RedditItem;
      return { title: r.title, sub: `r/${r.sub} · ${fmt(r.comments ?? 0)} 评论`, metric: r.likes, metricLabel: "赞", url: r.url };
    }
    if (active === "cm") {
      const c = item as unknown as { title: string; likes: number; from: string };
      return { title: c.title, sub: `来自：${c.from}`, metric: c.likes, metricLabel: "赞" };
    }
    const v = item as VideoItem;
    const chips: string[] = [];
    if (active === "xhs" || active === "dy") {
      chips.push(`赞 ${fmt(v.likes ?? 0)}`);
      chips.push(`藏 ${fmt(v.collects ?? 0)}`);
      chips.push(`评 ${fmt(v.comments ?? 0)}`);
    }
    return {
      title: v.title,
      sub: [v.ch ? `@${String(v.ch).replace(/^@/, "")}` : "", v.date ?? ""].filter(Boolean).join(" · "),
      metric: metricOf(active, v as unknown as Record<string, unknown>),
      metricLabel: meta?.metric ?? "播放",
      url: v.url,
      thumb: v.thumb,
      dur: v.dur,
      open: v.open,
      chips,
    };
  });
  const sorted = view === "list" && !["rd", "x", "cm"].includes(active) ? items : items;
  const shown = expanded ? sorted : sorted.slice(0, 12);
  const max = Math.max(...shown.map((x) => x.metric), 1);
  const isListOnly = ["rd", "x", "cm"].includes(active);

  return (
    <div className="flex flex-col gap-3">
      {evidence ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#163ff]/25 bg-[#eef1ff] px-3.5 py-2.5 text-[12.5px] text-foreground/85 dark:bg-[#161d45]">
          <span className="rounded bg-[#1638ff] px-2 py-0.5 text-[10.5px] font-bold text-white">选题 {String(evidence.i + 1).padStart(2, "0")} 的依据</span>
          <span className="min-w-0 flex-1">{evidence.why}</span>
          <Button variant="secondary" onClick={onBackToTopics}>← 回到选题</Button>
        </div>
      ) : null}

      {keys.length ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(100px,1fr))] overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          {keys.map((k) => {
            const m = PLATFORM_META[k];
            const list = state.data[k] as unknown as Array<Record<string, unknown>>;
            const top = Math.max(...list.map((x) => metricOf(k, x)), 1);
            const on = k === active;
            return (
              <button
                key={k}
                type="button"
                onClick={() => { setSource(k); setExpanded(false); }}
                className={`border-l border-border px-3 py-2.5 text-left first:border-l-0 ${on ? "bg-[#eef1ff] shadow-[inset_0_-3px_0_#1638ff] dark:bg-[#161d45]" : "hover:bg-muted/50"}`}
              >
                <span className="flex items-center gap-1.5 text-[11.5px] font-bold">
                  <i className="size-2 rounded-full" style={{ background: m?.color }} />
                  {m?.label ?? k}
                  <span className="ml-auto font-mono text-[10.5px] font-medium text-muted-foreground">{list.length}</span>
                </span>
                <span className="mt-1 block font-mono text-[16px] leading-none font-extrabold">{fmt(top)}</span>
                <span className="mt-0.5 block text-[10.5px] text-muted-foreground">最高{m?.metric}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-8 text-center text-[12.5px] text-muted-foreground">还没有素材数据</div>
      )}

      {keys.length ? (
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-[15px] font-semibold">{meta?.label ?? active} 爆款</h2>
            <span className="text-[11.5px] text-muted-foreground">
              {active === "tt" ? "按播放量排序，带开头字幕的会显示前几句" : active === "dy" ? "按点赞排序（抖音不返回播放量）· 绿色：收藏比点赞多 · 橙色：评论比点赞多" : active === "rd" ? "按点赞排序" : active === "x" ? "按浏览量排序" : active === "cm" ? "热门视频下点赞最高的评论" : "按" + (meta?.metric ?? "数据") + "排序"}
            </span>
            {!isListOnly ? (
              <span className="ml-auto inline-flex overflow-hidden rounded-lg border border-border">
                {(["card", "list"] as const).map((v) => (
                  <button key={v} type="button" onClick={() => setView(v)} className={`h-7 px-2.5 text-[12px] font-semibold ${view === v ? "bg-foreground text-background" : "bg-card text-muted-foreground"}`}>
                    {v === "card" ? "卡片" : "列表"}
                  </button>
                ))}
              </span>
            ) : null}
          </div>

          {isListOnly || view === "list" ? (
            <div className="flex flex-col">
              {shown.map((item, i) => (
                <div key={`${item.title}-${i}`} className="grid grid-cols-[28px_minmax(0,1fr)_74px] items-center gap-2 rounded-lg px-2 py-2 hover:bg-muted/40">
                  <span className="text-center font-mono text-[12px] text-muted-foreground">{i + 1}</span>
                  <div className="min-w-0">
                    <div className="line-clamp-2 text-[12.5px] leading-snug">
                      {item.url ? <a href={item.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{item.title}</a> : item.title}
                    </div>
                    {item.sub ? <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{item.sub}</div> : null}
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
                      <i className="block h-full rounded-full" style={{ width: `${Math.max(2, (item.metric / max) * 100)}%`, background: meta?.color }} />
                    </div>
                  </div>
                  <div className="text-right">
                    <b className="block font-mono text-[13.5px]">{fmt(item.metric)}</b>
                    <span className="text-[10.5px] text-muted-foreground">{item.metricLabel}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className={`grid gap-3 ${active === "tt" || active === "xhs" || active === "dy" ? "grid-cols-[repeat(auto-fill,minmax(170px,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(210px,1fr))]"}`}>
              {shown.map((item, i) => (
                <div key={`${item.title}-${i}`} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-md">
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="relative block aspect-video overflow-hidden bg-gradient-to-br from-[#1b2350] to-[#0d0f13]">
                    {item.thumb ? <img src={item.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" /> : <span className="absolute inset-0 flex flex-col justify-end gap-1 p-3 text-[12px] font-bold text-white"><small className="text-[10px] font-semibold opacity-70">{meta?.label}</small><span className="line-clamp-3">{item.title.slice(0, 70)}</span></span>}
                    <span className="absolute top-2 left-2 rounded bg-black/70 px-1.5 font-mono text-[11px] font-bold text-white">{i + 1}</span>
                    {item.dur ? <span className="absolute right-2 bottom-2 rounded bg-black/70 px-1.5 font-mono text-[10.5px] text-white">{mmss(item.dur)}</span> : null}
                  </a>
                  <div className="flex flex-1 flex-col gap-1.5 p-2.5">
                    <div className="line-clamp-2 text-[12.5px] leading-snug font-semibold">{item.title}</div>
                    {item.open ? <div className="line-clamp-3 border-l-2 border-border pl-2 text-[11.5px] text-muted-foreground">{item.open}</div> : null}
                    {item.chips?.length ? (
                      <div className="flex flex-wrap gap-1">
                        {item.chips.map((chip) => <span key={chip} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">{chip}</span>)}
                      </div>
                    ) : null}
                    <div className="mt-auto flex items-baseline gap-1 text-[11.5px] text-muted-foreground">
                      <b className="font-mono text-[14px] font-extrabold text-foreground">{fmt(item.metric)}</b>
                      {item.metricLabel}
                      <span className="ml-auto truncate">{item.sub}</span>
                    </div>
                    {item.url && /^https?:\/\//i.test(item.url) ? (
                      <Button variant="soft" icon="copy" onClick={() => onRemake(item.url!)}>复刻同款</Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}

          {sorted.length > 12 ? (
            <div className="mt-4 flex justify-center">
              <Button onClick={() => setExpanded((v) => !v)}>{expanded ? "收起" : `展开全部 ${sorted.length} 条`}</Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
