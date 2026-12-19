import type { ReactElement } from "react";
import type { WorkbenchState, WorkbenchStore } from "../../../services/store";
import type { TemplateEntry } from "../../../domain/types";
import { REMAKE_LANGS, REMAKE_PLATFORMS, REMAKE_SOUNDS } from "../../../domain/remake-text";
import { Button } from "../../../shared/components/button";
import { SelectInput, TextArea, TextInput } from "../../../shared/components/field";
import { Icon } from "../../../shared/components/icons";

function PostPreview({ store, state }: { store: WorkbenchStore; state: WorkbenchState }): ReactElement | null {
  const post = state.remake.post;
  if (!post) return null;
  const stats = Object.entries(post.stats ?? {}).filter(([, v]) => v != null);
  const label: Record<string, string> = { views: "播放", likes: "赞", saves: "收藏", comments: "评论", shares: "转发" };
  return (
    <div className="grid gap-4 rounded-xl border border-border bg-muted/30 p-3 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
      <div className="flex flex-col gap-2">
        <div className="flex max-h-[26rem] items-center justify-center overflow-hidden rounded-lg bg-black/90">
          {post.videoUrl ? (
            <video src={post.videoUrl} poster={post.images[0]?.url} controls playsInline className="max-h-[26rem] w-full object-contain" />
          ) : post.images[0] ? (
            <img src={post.images[0].url} alt="原帖封面" referrerPolicy="no-referrer" className="max-h-[26rem] w-full object-contain" />
          ) : (
            <span className="px-4 py-12 text-[12px] text-white/60">没有封面</span>
          )}
        </div>
        {post.images.length > 1 ? (
          <div className="grid grid-cols-6 gap-1">
            {post.images.slice(0, 12).map((img, i) => <img key={i} src={img.url} alt={`第 ${i + 1} 张`} referrerPolicy="no-referrer" className="aspect-square w-full rounded object-cover" />)}
          </div>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-[#eef1ff] px-2 py-0.5 text-[10.5px] font-bold text-[#1638ff] dark:bg-[#161d45] dark:text-[#8fa2ff]">{post.platform}</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-bold">{post.kind === "video" ? "视频" : "图文"}</span>
          {post.tags?.slice(0, 6).map((t) => <span key={t} className="text-[11px] text-[#1638ff]">#{String(t).replace(/^#/, "")}</span>)}
        </div>
        {post.author?.name || post.author?.handle ? (
          <div className="text-[12px] text-muted-foreground">
            <b className="text-foreground">{post.author?.name}</b> {post.author?.handle ? `@${String(post.author.handle).replace(/^@/, "")}` : ""}
          </div>
        ) : null}
        {post.title ? <h3 className="m-0 text-[15px] leading-snug font-bold">{post.title}</h3> : null}
        {post.text ? <p className="m-0 max-h-52 overflow-y-auto text-[12.5px] leading-relaxed whitespace-pre-wrap text-foreground/85">{post.text}</p> : null}
        {stats.length ? (
          <div className="mt-auto flex flex-wrap gap-2">
            {stats.map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border bg-card px-2.5 py-1.5">
                <b className="block font-mono text-[13.5px]">{Number(v).toLocaleString()}</b>
                <span className="text-[10.5px] text-muted-foreground">{label[k] ?? k}</span>
              </div>
            ))}
          </div>
        ) : null}
        <a href={post.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-[#1638ff] hover:underline">
          <Icon name="external" className="size-3.5" /> 在原平台打开
        </a>
      </div>
    </div>
  );
}

export function RemakePane({
  store,
  state,
  templates,
}: {
  store: WorkbenchStore;
  state: WorkbenchState;
  templates: readonly TemplateEntry[];
}): ReactElement {
  const r = state.remake;
  const busy = r.busy !== null;
  const plan = r.plan;
  const emptyCatalog = templates.length === 0;
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[#eef1ff] text-[#1638ff] dark:bg-[#161d45]"><Icon name="copy" className="size-4" /></span>
          <div>
            <h2 className="m-0 text-[15px] font-bold">粘贴任意链接复刻</h2>
            <p className="m-0 text-[11.5px] text-muted-foreground">抖音、小红书、X、TikTok、YouTube、B 站等链接都行，不用先搜集爆款。解析后用宿主模型做拆解与生成。</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <TextInput
            value={r.url}
            onChange={(e) => store.updateRemake({ url: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && void store.parseRemake()}
            placeholder="粘贴链接或分享文案，例如 https://v.douyin.com/…"
            aria-label="原帖链接"
            className="h-10 flex-1 text-[13.5px]"
          />
          <Button variant="primary" size="md" busy={r.busy === "parse"} onClick={() => void store.parseRemake()}>
            {r.busy === "parse" ? "解析中…" : "解析原帖"}
          </Button>
          <Button variant="secondary" size="md" busy={r.busy === "plan"} onClick={() => void store.planRemake()}>
            {r.busy === "plan" ? "生成中…" : "生成复刻方案"}
          </Button>
        </div>
        {r.error ? <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-600 dark:text-red-400">{r.error}</div> : null}
        {r.message ? <p className="mt-2 mb-0 text-[12px] text-emerald-600 dark:text-emerald-400">{r.message}</p> : null}
      </section>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-md bg-foreground font-mono text-[11px] font-bold text-background">1</span>
          <h3 className="m-0 text-[14px] font-bold">我的内容与目标</h3>
          <span className="text-[11.5px] text-muted-foreground">写清楚主题、人物或产品；比例、时长和交付物会跟着目标平台走</span>
        </div>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_16rem]">
          <TextArea
            value={r.brief}
            onChange={(e) => store.updateRemake({ brief: e.target.value })}
            rows={3}
            aria-label="我的内容是"
            placeholder="我的内容是：例如 我们的角色小雨穿旗袍，在老街茶庄门口跳这段舞"
          />
          <div className="flex flex-col gap-2">
            <label className="flex items-center justify-between gap-2 text-[12px]">
              <span className="text-muted-foreground">目标平台</span>
              <SelectInput value={r.targetPlatform} onChange={(e) => store.updateRemake({ targetPlatform: e.target.value })} aria-label="目标平台" className="w-44">
                {REMAKE_PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
              </SelectInput>
            </label>
            <label className="flex items-center justify-between gap-2 text-[12px]">
              <span className="text-muted-foreground">语言</span>
              <SelectInput value={r.language} onChange={(e) => store.updateRemake({ language: e.target.value })} aria-label="语言" className="w-44">
                {REMAKE_LANGS.map(([name, value]) => <option key={name} value={value}>{name}</option>)}
              </SelectInput>
            </label>
            <label className="flex items-center justify-between gap-2 text-[12px]">
              <span className="text-muted-foreground">原片声音</span>
              <SelectInput value={r.sound} onChange={(e) => store.updateRemake({ sound: e.target.value })} aria-label="原片声音怎么处理" className="w-44">
                {REMAKE_SOUNDS.map(([name, value]) => <option key={name} value={value}>{name}</option>)}
              </SelectInput>
            </label>
            <label className="flex items-center justify-between gap-2 text-[12px]">
              <span className="text-muted-foreground">参考模板</span>
              <SelectInput
                value={r.templateId}
                onChange={(e) => store.updateRemake({ templateId: e.target.value })}
                aria-label="参考模板"
                className="w-44"
              >
                <option value="">不套模板</option>
                {emptyCatalog ? null : templates.slice(0, 220).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </SelectInput>
            </label>
          </div>
        </div>
      </section>

      {r.post ? (
        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-md bg-foreground font-mono text-[11px] font-bold text-background">2</span>
            <h3 className="m-0 text-[14px] font-bold">原帖解析预览</h3>
          </div>
          <PostPreview store={store} state={state} />
        </section>
      ) : null}

      <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-md bg-foreground font-mono text-[11px] font-bold text-background">3</span>
          <h3 className="m-0 text-[14px] font-bold">复刻方案与生成</h3>
          <span className="text-[11.5px] text-muted-foreground">方案由宿主文本模型生成；可改指令，再一键复制或交给 AI</span>
          <span className="flex-1" />
          <Button icon="copy" disabled={!plan} onClick={() => plan && void store.copyText(plan.instruction)}>复制指令</Button>
          <Button variant="primary" icon="spark" disabled={!plan} onClick={() => plan && store.insertPrompt(plan.instruction)}>交给 AI</Button>
        </div>

        {plan ? (
          <div className="flex flex-col gap-4">
            {plan.analysis && Object.values(plan.analysis).some((v) => (Array.isArray(v) ? v.length : Boolean(v))) ? (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-border bg-muted/25 p-3">
                  <h4 className="m-0 mb-1.5 text-[11.5px] font-bold tracking-wide text-muted-foreground">拆解 · 第一印象与钩子</h4>
                  {plan.analysis.firstImpression ? <p className="m-0 text-[12.5px] leading-relaxed">{plan.analysis.firstImpression}</p> : null}
                  {plan.analysis.hook ? <p className="m-0 mt-1 text-[12.5px] leading-relaxed"><b>钩子：</b>{plan.analysis.hook}</p> : null}
                  <p className="m-0 mt-1 text-[12.5px] leading-relaxed"><b>这条独有的：</b>{(plan.analysis.unique ?? []).join("；") || "—"}</p>
                  <p className="m-0 mt-1 text-[12.5px] leading-relaxed"><b>可以照着用的：</b>{(plan.analysis.reusable ?? []).join("；") || "—"}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
                    <h4 className="m-0 mb-1.5 text-[11.5px] font-bold text-emerald-600 dark:text-emerald-400">保留</h4>
                    <ul className="m-0 flex list-disc flex-col gap-1 pl-4 text-[12px]">
                      {(plan.keep ?? []).map((x, i) => <li key={i}>{x}</li>)}
                      {!plan.keep?.length ? <li className="list-none text-muted-foreground">—</li> : null}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3">
                    <h4 className="m-0 mb-1.5 text-[11.5px] font-bold text-amber-700 dark:text-amber-400">换掉</h4>
                    <ul className="m-0 flex list-disc flex-col gap-1 pl-4 text-[12px]">
                      {(plan.swap ?? []).map((x, i) => <li key={i}>{x}</li>)}
                      {!plan.swap?.length ? <li className="list-none text-muted-foreground">—</li> : null}
                    </ul>
                  </div>
                </div>
              </div>
            ) : null}

            {plan.shots?.length ? (
              <div className="overflow-hidden rounded-xl border border-border">
                <div className="flex items-center gap-2 border-b border-border bg-muted/30 px-3 py-2 text-[11.5px] font-bold text-muted-foreground">
                  逐镜头方案 · {plan.shots.length} 镜
                  <span className="flex-1" />
                  <span>可以逐镜生成分镜图</span>
                </div>
                <div className="divide-y divide-border">
                  {plan.shots.map((shot, i) => (
                    <div key={i} className="grid gap-1.5 px-3 py-2.5 text-[12px] sm:grid-cols-[52px_minmax(0,1fr)_auto]">
                      <div className="font-mono font-bold text-[#1638ff]">
                        {String(shot.no).padStart(2, "0")}
                        {shot.seconds ? <div className="text-[10.5px] font-normal text-muted-foreground">{shot.seconds}s</div> : null}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div><b>画面：</b>{shot.visualPrompt}</div>
                        {shot.camera ? <div><b>运镜：</b>{shot.camera}</div> : null}
                        {shot.dialogue ? <div><b>台词：</b>{shot.dialogue}</div> : null}
                        {shot.subtitle ? <div><b>字幕：</b>{shot.subtitle}</div> : null}
                        {shot.sound ? <div><b>声音：</b>{shot.sound}</div> : null}
                      </div>
                      <div className="flex items-start">
                        <Button size="sm" icon="image" busy={r.busy === "shots"} onClick={() => void store.generateShotImage(i)}>生成此镜图</Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11.5px] font-bold text-muted-foreground">生成成片素材</span>
              <Button icon="image" busy={r.busy === "image"} disabled={busy} onClick={() => void store.generateRemakeMedia("image")}>生成封面图</Button>
              <Button icon="video" busy={r.busy === "video"} disabled={busy} onClick={() => void store.generateRemakeMedia("video")}>生成视频</Button>
              <span className="text-[11px] text-muted-foreground">使用宿主已配置的图片 / 视频模型；没有对应模型时会被禁用</span>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-muted-foreground">复刻指令（可直接改，再复制或交给 AI 继续制作）</span>
              <TextArea value={plan.instruction} onChange={(e) => store.editInstruction(e.target.value)} rows={9} aria-label="复刻指令" className="font-mono text-[12px] leading-relaxed" />
            </label>

            {r.assets.length ? (
              <div className="flex flex-col gap-2">
                <span className="text-[11.5px] font-bold text-muted-foreground">生成结果</span>
                <div className="flex flex-wrap gap-3">
                  {r.assets.map((asset, i) => (
                    <div key={i} className="w-44 overflow-hidden rounded-xl border border-border bg-muted/30">
                      {asset.kind === "video" ? (
                        <video src={asset.url} controls playsInline className="aspect-video w-full bg-black object-contain" />
                      ) : (
                        <a href={asset.url} target="_blank" rel="noopener noreferrer" className="block aspect-video bg-muted">
                          <img src={asset.url} alt="生成结果" className="size-full object-cover" />
                        </a>
                      )}
                      <div className="p-2 text-[10.5px] leading-snug text-muted-foreground">
                        <span className="mb-1 block line-clamp-2" title={asset.prompt}>{asset.prompt}</span>
                        <a href={asset.url} target="_blank" rel="noopener noreferrer" download className="font-semibold text-[#1638ff] hover:underline">打开 / 下载</a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="m-0 rounded-xl border border-dashed border-border bg-muted/25 px-3 py-8 text-center text-[12.5px] text-muted-foreground">
            粘贴链接并点「解析原帖」，再点「生成复刻方案」；也可以直接点「生成复刻方案」由 AI 按模板先出方案。
          </p>
        )}
      </section>
    </div>
  );
}
