import type { RemakePlan } from "../../../domain/types";
import type { RenderAudioOptions } from "./video-render";
import { defaultImageResolver } from "./exporter";
import type { AppDeps } from "./deps";

export interface FfmpegExportRequest {
  cwd: string;
  title: string;
  plan: RemakePlan;
  assets: Array<{ kind: "image" | "video"; url: string; prompt: string; shot?: number }>;
  audio?: RenderAudioOptions;
  width?: number;
  height?: number;
}

function blobToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

function dataUrlParts(dataUrl: string): { mime: string; base64: string } {
  const m = /^data:([^;,]+)?(?:;base64)?,(.*)$/s.exec(dataUrl);
  if (!m) throw new Error("音频不是有效的 data URL");
  return { mime: m[1] ?? "audio/mpeg", base64: m[2] ?? "" };
}

function extOf(mime: string, fallback: string): string {
  if (/png/i.test(mime)) return "png";
  if (/jpe?g/i.test(mime)) return "jpg";
  if (/webp/i.test(mime)) return "webp";
  if (/mp4/i.test(mime)) return "mp4";
  if (/webm/i.test(mime)) return "webm";
  if (/wav/i.test(mime)) return "wav";
  if (/aiff/i.test(mime)) return "aiff";
  if (/mpeg|mp3/i.test(mime)) return "mp3";
  if (/m4a|aac/i.test(mime)) return "m4a";
  return fallback;
}

async function fetchBinary(url: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return { bytes: new Uint8Array(await res.arrayBuffer()), mime: res.headers.get("content-type") ?? "application/octet-stream" };
  } catch {
    return null;
  }
}

function safeName(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, "_").slice(0, 40) || "remake";
}

/** 生成 concat demuxer 列表（相对临时目录的简单文件名，避免路径转义问题）。 */
export function buildConcatList(entries: ReadonlyArray<{ file: string; duration: number }>): string {
  const lines: string[] = [];
  for (const item of entries) {
    lines.push(`file '${item.file.replace(/'/g, "'\\''")}'`);
    lines.push(`duration ${Math.max(1, item.duration).toFixed(3)}`);
  }
  if (entries.length) lines.push(`file '${entries[entries.length - 1]!.file.replace(/'/g, "'\\''")}'`);
  return `${lines.join("\n")}\n`;
}

/**
 * 可选的原生 FFmpeg MP4 导出：把分镜图/视频片段 + 配音/配乐交给本机 ffmpeg 合成 MP4。
 * 需要宿主授予 fs + agent.command.run + 已启用 ffmpeg 命令；不可用时由调用方回退浏览器合成。
 */
export async function exportWithFfmpeg(
  deps: AppDeps,
  request: FfmpegExportRequest,
): Promise<{ blob: Blob; filename: string }> {
  if (!deps.fs || !deps.command) throw new Error("宿主未授予文件/命令权限，无法使用 FFmpeg 导出");
  if (!request.cwd) throw new Error("当前工作区不可写，无法创建 FFmpeg 临时目录");
  const width = request.width ?? 1080;
  const height = request.height ?? 1920;
  const shots = request.plan.shots ?? [];
  if (!shots.length) throw new Error("还没有镜头方案");
  const version = await deps.command.run("ffmpeg", ["-version"], { timeoutMs: 10_000 }).catch(() => null);
  if (!version || version.exitCode !== 0) throw new Error("本机没有可用的 ffmpeg，请改用浏览器合成或安装 ffmpeg");

  const dir = `${request.cwd}/.viral-topic-ffmpeg-${Date.now().toString(36)}`;
  const created: string[] = [];
  await deps.fs.createDirectory(dir);
  try {
    const entries: Array<{ file: string; duration: number }> = [];
    for (let i = 0; i < shots.length; i += 1) {
      const shot = shots[i]!;
      const dur = Math.max(1, shot.seconds ?? 3);
      const videoAsset = request.assets.find((a) => a.kind === "video" && (a.shot === shot.no || a.prompt.includes(shot.visualPrompt)));
      let file = "";
      if (videoAsset) {
        const bin = await fetchBinary(videoAsset.url);
        if (bin) {
          file = `shot-${String(i + 1).padStart(2, "0")}.${extOf(bin.mime, "mp4")}`;
          const target = `${dir}/${file}`;
          await deps.fs.writeFile(target, blobToBase64(bin.bytes), "base64");
          created.push(target);
        }
      }
      if (!file) {
        const imageAsset = request.assets.find((a) => a.kind === "image" && (a.shot === shot.no || a.prompt.includes(shot.visualPrompt))) ?? request.assets.find((a) => a.kind === "image");
        let bin: { bytes: Uint8Array; mime: string } | null = null;
        if (imageAsset) bin = await fetchBinary(imageAsset.url);
        if (!bin) {
          // 用 canvas 生成带镜头提示词的占位图
          const canvas = document.createElement("canvas");
          canvas.width = 720;
          canvas.height = 1280;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#101722";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = "#ffffff";
            ctx.font = "700 34px 'PingFang SC', 'Microsoft YaHei', sans-serif";
            const lines = String(shot.visualPrompt || shot.subtitle || "镜头").match(/.{1,16}/g) ?? [];
            lines.slice(0, 8).forEach((line, idx) => ctx.fillText(line, 48, 160 + idx * 52));
          }
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
          if (!blob) throw new Error("无法生成占位分镜图");
          bin = { bytes: new Uint8Array(await blob.arrayBuffer()), mime: "image/png" };
        }
        file = `shot-${String(i + 1).padStart(2, "0")}.${extOf(bin.mime, "png")}`;
        const target = `${dir}/${file}`;
        await deps.fs.writeFile(target, blobToBase64(bin.bytes), "base64");
        created.push(target);
      }
      entries.push({ file, duration: dur });
    }
    const concatPath = `${dir}/concat.txt`;
    await deps.fs.writeFile(concatPath, buildConcatList(entries), "utf8");
    created.push(concatPath);

    const args: string[] = ["-y", "-f", "concat", "-safe", "0", "-i", "concat.txt"];
    const inputArgs: string[] = [];
    let nextInput = 1;
    let voiceInput: number | null = null;
    let musicInput: number | null = null;
    for (const [key, audio] of [["voice", request.audio?.voiceover], ["music", request.audio?.music]] as const) {
      if (!audio) continue;
      try {
        const { mime, base64 } = dataUrlParts(audio.dataUrl);
        const file = `${key}.${extOf(mime, "mp3")}`;
        await deps.fs.writeFile(`${dir}/${file}`, base64, "base64");
        created.push(`${dir}/${file}`);
        inputArgs.push("-i", file);
        if (key === "voice") voiceInput = nextInput;
        else musicInput = nextInput;
        nextInput += 1;
      } catch {
        /* 跳过损坏的音频 */
      }
    }
    args.push(...inputArgs);
    const total = entries.reduce((sum, e) => sum + e.duration, 0);
    args.push(
      "-vf",
      `"scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p"`,
      "-t",
      total.toFixed(3),
    );
    if (voiceInput !== null && musicInput !== null) {
      const musicGain = Math.min(1, Math.max(0, request.audio?.musicVolume ?? 0.25));
      args.push("-filter_complex", `"[1:a]volume=1.0[v];[2:a]volume=${musicGain}[m];[v][m]amix=inputs=2:duration=longest[a]"`, "-map", "0:v", "-map", "[a]", "-c:a", "aac", "-b:a", "192k");
    } else if (voiceInput !== null) {
      args.push("-map", "0:v", "-map", `${voiceInput}:a`, "-c:a", "aac", "-b:a", "192k");
    } else if (musicInput !== null) {
      args.push("-map", "0:v", "-map", `${musicInput}:a`, "-c:a", "aac", "-b:a", "192k");
    } else {
      args.push("-an");
    }
    args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-movflags", "+faststart", "out.mp4");
    const run = await deps.command.run("ffmpeg", args, { cwd: dir, timeoutMs: 300_000 });
    if (run.exitCode !== 0) {
      throw new Error(`ffmpeg 导出失败：${(run.stderr || run.stdout).slice(-400)}`);
    }
    const outPath = `${dir}/out.mp4`;
    const bin = await deps.fs.readBinaryFile(outPath);
    const blob = base64ToBlob(bin.data, bin.mimeType || "video/mp4");
    return { blob, filename: `${safeName(request.title)}.mp4` };
  } finally {
    for (const path of created.reverse()) {
      await deps.fs.delete(path).catch(() => undefined);
    }
    await deps.fs.delete(dir).catch(() => undefined);
  }
}
