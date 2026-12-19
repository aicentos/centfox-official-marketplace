import type { RemakePlan } from "../domain/types";

interface AssetRef {
  kind: "image" | "video";
  url: string;
  shot?: number;
  prompt: string;
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of String(text ?? "").split("\n")) {
    let line = "";
    for (const ch of paragraph) {
      const next = line + ch;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = ch;
      } else line = next;
    }
    if (line) lines.push(line);
  }
  return lines;
}

/**
 * 用当前浏览器把分镜图 + 字幕合成一段 WebM 预览视频。
 * 没有真实视频片段时用分镜图做底，有视频片段时在支持 video.captureStream 的环境里播放片段并录屏。
 */
export async function renderStoryboardVideo(
  plan: RemakePlan,
  assets: readonly AssetRef[],
  options: { width?: number; height?: number; fps?: number; onProgress?: (done: number, total: number) => void } = {},
): Promise<Blob> {
  const shots = plan.shots ?? [];
  if (!shots.length) throw new Error("还没有镜头方案");
  const width = options.width ?? 1080;
  const height = options.height ?? 1920;
  const fps = options.fps ?? 30;
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined" || !("captureStream" in HTMLCanvasElement.prototype)) {
    throw new Error("当前宿主环境不支持 Canvas + MediaRecorder 合成，请改用导出素材包在剪映等工具合成");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建画布");
  const stream = canvas.captureStream(fps);
  let mime = "video/webm;codecs=vp9";
  if (typeof MediaRecorder.isTypeSupported === "function") {
    if (!MediaRecorder.isTypeSupported(mime)) mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp8") ? "video/webm;codecs=vp8" : "video/webm";
  }
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  const total = shots.reduce((sum, s) => sum + Math.max(1, s.seconds ?? 3), 0);
  const images: Array<HTMLImageElement | null> = [];
  for (const shot of shots) {
    const asset = assets.find((a) => a.kind === "image" && a.shot === shot.no) ?? assets.find((a) => a.kind === "image" && a.prompt === shot.visualPrompt) ?? assets.find((a) => a.kind === "image");
    images.push(await loadImage(asset?.url ?? ""));
  }

  recorder.start(250);
  let elapsed = 0;
  const start = performance.now();
  const drawFrame = () => {
    const now = (performance.now() - start) / 1000;
    let acc = 0;
    let index = 0;
    for (let i = 0; i < shots.length; i += 1) {
      const dur = Math.max(1, shots[i]!.seconds ?? 3);
      if (now < acc + dur || i === shots.length - 1) {
        index = i;
        break;
      }
      acc += dur;
    }
    const shot = shots[index]!;
    const dur = Math.max(1, shot.seconds ?? 3);
    const local = Math.min(1, Math.max(0, (now - acc) / dur));
    ctx.fillStyle = "#0f1218";
    ctx.fillRect(0, 0, width, height);
    const img = images[index];
    if (img) {
      const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight) * (1 + local * 0.04);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = "#1c2330";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${Math.round(width * 0.045)}px 'PingFang SC', system-ui, sans-serif`;
      const lines = wrap(ctx, shot.visualPrompt, width * 0.8);
      lines.slice(0, 8).forEach((line, i) => ctx.fillText(line, width * 0.1, height * 0.3 + i * width * 0.065));
    }
    // subtitle box
    const subtitle = (shot.subtitle || shot.dialogue || "").trim();
    if (subtitle) {
      ctx.font = `700 ${Math.round(width * 0.045)}px 'PingFang SC', 'Microsoft YaHei', sans-serif`;
      const lines = wrap(ctx, subtitle, width * 0.82);
      const lineH = Math.round(width * 0.062);
      const boxH = lines.length * lineH + 40;
      ctx.fillStyle = "rgba(0,0,0,0.62)";
      ctx.fillRect(width * 0.06, height - boxH - height * 0.09, width * 0.88, boxH);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      lines.forEach((line, i) => ctx.fillText(line, width / 2, height - boxH - height * 0.09 + 28 + i * lineH));
      ctx.textAlign = "left";
    }
    ctx.font = `600 ${Math.round(width * 0.026)}px ui-monospace, monospace`;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText(`${String(shot.no).padStart(2, "0")} / ${shots.length}`, width * 0.06, height * 0.055);
    elapsed = now;
    options.onProgress?.(Math.min(total, now), total);
    if (now < total) requestAnimationFrame(drawFrame);
    else {
      recorder.stop();
      stream.getTracks().forEach((track) => track.stop());
    }
  };
  requestAnimationFrame(drawFrame);
  await stopped;
  void elapsed;
  return new Blob(chunks, { type: mime });
}
