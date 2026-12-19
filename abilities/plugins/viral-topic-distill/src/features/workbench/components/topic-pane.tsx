import { useState, type ReactElement } from "react";
import type { Topic } from "../../../domain/types";
import type { WorkbenchState, WorkbenchStore } from "../../../services/store";
import { COVER_RATIOS, PLATFORM_META, coverDef, coverPrompt, sourceOf } from "../../../domain/remake-text";
import { Button } from "../../../shared/components/button";
import { SelectInput, TextArea } from "../../../shared/components/field";
import { FlowProgress } from "./flow-progress";

function TopicRow({
  store,
  state,
  topic,
  index,
  onShowEvidence,
}: {
  store: WorkbenchStore;
  state: WorkbenchState;
  topic: Topic;
  index: number;
  onShowEvidence: (topicIndex: number, source: string, why: string) => void;
}): ReactElement {
  const [coverOpen, setCoverOpen] = useState(false);
  const [prompt, setPrompt] = useState(coverPrompt(topic.t));
  const [ratio, setRatio] = useState(coverDef(topic.fmt));
  const covers = state.covers[index] ?? [];
  const busy = Boolean(state.coverBusy[index]);
  const favorite = store.isFavorite(index);
  const src = sourceOf(topic.why, state.data);
  const meta = PLATFORM_META[src];

  return (
    <div className={`border-t border-border px-4 py-3.5 first:border-t-0 px-4 ${favorite ? "bg-amber-500/[0.03]" : ""}`}>
      <div className="flex items-start gap-3">
        <span className="w-7 shrink-0 pt-0.5 font-mono text-[16px] leading-tight font-extrabold text-[#1638ff]">{String(index + 1).padStart(2, "0")}</span>
        <div className="min-w-0 flex-1">
          <h3 className="m-0 flex flex-wrap items-center gap-2 text-[14.5px] leading-snug font-semibold">
            {topic.t}
            {topic.fmt ? <span className="rounded bg-[#eef1ff] px-1.5 py-0.5 text-[10.5px] font-bold text-[#1638ff] dark:bg-[#161d45] dark:text-[#8fa2ff]">{topic.fmt}</span> : null}
            {favorite ? <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10.5px] font-bold text-amber-700 dark:text-amber-400">★ 已收藏</span> : null}
          </h3>
          <p className="m-0 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted-foreground">
            {src && meta ? (
              <span className="inline-flex items-center gap-1 font-semibold text-foreground/80">
                <i className="size-2 rounded-full" style={{ background: meta.color }} />
                {meta.label}
              </span>
            ) : null}
            <span>{topic.why}</span>
            {src ? (
              <button type="button" className="text-[12px] font-semibold text-[#1638ff] hover:underline" onClick={() => onShowEvidence(index, src, topic.why)}>
                看依据 →
              </button>
            ) : null}
          </p>

          {coverOpen ? (
            <div className="mt-3 flex flex-col gap-2 rounded-xl border border-border bg-muted/30 p-3">
              <TextArea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} aria-label="封面画面描述" />
              <div className="flex flex-wrap items-center gap-2">
                <SelectInput value={ratio} onChange={(e) => setRatio(e.target.value)} aria-label="封面尺寸" className="w-52">
                  {Object.entries(COVER_RATIOS).map(([key, value]) => (
                    <option key={key} value={key}>{key} · {value.label}</option>
                  ))}
                </SelectInput>
                <Button variant="primary" icon="image" busy={busy} onClick={() => void store.generateCover(index, ratio, prompt)}>
                  {busy ? "生成中…" : "生成封面（宿主图片模型）"}
                </Button>
                <span className="text-[11px] text-muted-foreground">使用右上角「模型」里选中的图片模型。</span>
              </div>
              {busy || state.coverJobs[index]?.status === "error" || state.coverJobs[index]?.status === "queued" ? (
                <FlowProgress
                  label={`封面 #${String(index + 1).padStart(2, "0")} · ${topic.t.slice(0, 20)}`}
                  phase={state.coverJobs[index]?.phase}
                  progress={state.coverJobs[index]?.progress ?? 0.05}
                  startedAt={state.coverJobs[index]?.startedAt}
                  error={state.coverJobs[index]?.status === "error" ? (state.coverJobs[index]?.error ?? "生成失败") : null}
                  onRetry={() => void store.generateCover(index, ratio, prompt)}
                />
              ) : null}
              {covers.length ? (
                <div className="flex flex-wrap gap-2">
                  {covers.map((cover, i) => (
                    <div key={i} className="w-40 overflow-hidden rounded-lg border border-border bg-card">
                      <a href={cover.url} target="_blank" rel="noopener noreferrer" className="block" style={{ aspectRatio: cover.ratio.replace(":", "/") }}>
                        <img src={cover.url} alt={`选题 ${index + 1} 的封面`} className="size-full object-cover" />
                      </a>
                      <a href={cover.url} target="_blank" rel="noopener noreferrer" download={`封面-${index + 1}-${cover.ratio.replace(":", "x")}.png`} className="block px-2 py-1 text-[11px] text-[#1638ff] hover:underline">
                        打开 / 下载
                      </a>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          <Button variant="ghost" icon={favorite ? "starOn" : "star"} className={favorite ? "text-amber-500" : ""} onClick={() => store.toggleFavorite(topic, index)}>
            <span className="inline">{favorite ? "已收藏" : "收藏"}</span>
          </Button>
          <Button variant="ghost" icon="image" onClick={() => setCoverOpen((v) => !v)}>
            <span className="inline">出封面</span>
          </Button>
          <Button variant="ghost" icon="spark" busy={state.carouselBusy === "plan"} onClick={() => void store.createCarouselFromTopic(index, true)}>
            <span className="inline">做图文</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function TopicPane({
  store,
  state,
  onShowEvidence,
}: {
  store: WorkbenchStore;
  state: WorkbenchState;
  onShowEvidence: (topicIndex: number, source: string, why: string) => void;
}): ReactElement {
  const topics = state.topics;
  const copies = () => {
    const md = `# 选题清单（${new Date().toLocaleDateString()}）\n\n${topics.map((x, i) => `${i + 1}. **${x.t}**（${x.fmt ?? ""}）\n   ${x.why}`).join("\n")}`;
    void store.copyText(md);
  };
  const download = () => {
    const blob = new Blob([JSON.stringify({ date: new Date().toISOString(), topics, data: state.data }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `选题数据-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  return (
    <div className="flex flex-col gap-3">
      {topics.length ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-muted-foreground">根据这次搜集的数据生成，每条都带依据</span>
          <span className="flex-1" />
          <Button icon="image" variant="primary" disabled={state.queueRunning} onClick={() => void store.enqueueAllCovers()}>批量生成封面</Button>
          <Button icon="copy" onClick={copies}>复制 Markdown</Button>
          <Button icon="download" onClick={download}>下载数据</Button>
        </div>
      ) : null}
      {state.taskQueue.length ? (
        <div className="rounded-2xl border border-border bg-card p-3 shadow-sm">
          {(() => {
            const total = state.taskQueue.length;
            const done = state.taskQueue.filter((t) => t.status === "done").length;
            const failed = state.taskQueue.filter((t) => t.status === "error").length;
            const running = state.taskQueue.find((t) => t.status === "running");
            const queued = state.taskQueue.filter((t) => t.status === "queued").length;
            const ratio = total ? done / total : 0;
            return (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px]">
                  <b>封面任务队列</b>
                  <span className="text-muted-foreground">完成 {done}/{total} · 排队 {queued}{failed ? ` · 失败 ${failed}` : ""}</span>
                  <span className="ml-auto flex flex-wrap gap-1.5">
                    {state.queueRunning ? <Button size="sm" variant="ghost" onClick={() => void store.cancelTaskQueue()}>取消排队</Button> : null}
                    {failed ? <Button size="sm" variant="secondary" onClick={() => void store.retryFailedTasks()}>重试失败</Button> : null}
                    {!state.queueRunning ? <Button size="sm" variant="ghost" onClick={() => void store.clearFinishedTasks()}>清除已完成</Button> : null}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className={state.queueRunning ? "vt-flow-bar h-full rounded-full transition-[width] duration-500" : "h-full rounded-full bg-[#1638ff] transition-[width] duration-500"} style={{ width: `${Math.max(2, ratio * 100)}%` }} />
                </div>
                {running ? <p className="m-0 mt-1.5 truncate text-[11.5px] text-muted-foreground">正在生成：{running.label}</p> : null}
              </>
            );
          })()}
        </div>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {topics.length ? (
          topics.map((topic, index) => <TopicRow key={index} store={store} state={state} topic={topic} index={index} onShowEvidence={onShowEvidence} />)
        ) : (
          <p className="m-0 px-5 py-10 text-center text-[13px] text-muted-foreground">
            {state.busy === "topics" ? "正在出选题，请稍候…" : "搜集完数据后，点左下角「出选题」，会在这里出 10 个带依据的选题。"}
          </p>
        )}
      </div>
    </div>
  );
}
