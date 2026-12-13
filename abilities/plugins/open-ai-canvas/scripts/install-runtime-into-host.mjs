#!/usr/bin/env node
/**
 * 把本轮的运行时装进宿主目录，免得"改完代码但宿主还在跑旧 shim"。
 *
 * 为什么需要它：宿主只在**插件面板跑 ensureRunning() 时**才调 services.install()。
 * 只改源码 / 只重装插件时，新 shim 不会自己落到 <service>/runtime/versions/<ver>/，
 * 于是 MCP 继续用上一版的 boot.mjs——症状是"修好的 bug 还在"，最费时间。
 *
 * 做的事与宿主 install() 完全一致（plugin-service-runtime-installer.ts）：
 *   1. 把包内 dist/assets/boot.mjs 写到 runtime/versions/<runtime.version>/server/boot.mjs
 *   2. 写 .runtime.json 标记，字段与顺序必须与宿主的 markerFor() 产出逐字节一致，
 *      否则 isReadyRuntime() 判为未安装。
 *
 * 只写文件，不动进程：服务是否在跑由宿主决定。
 *
 * 用法：node scripts/install-runtime-into-host.mjs [--dry-run]
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dryRun = process.argv.includes("--dry-run");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "plugin.json"), "utf8"));
const service = manifest.providers.services[0];
const runtime = service.runtime;
const platformTag = `${process.platform === "win32" ? "win32" : process.platform}-${process.arch}`;
const platform = runtime.platforms[platformTag];
if (!platform) throw new Error(`plugin.json 没有 ${platformTag} 的平台条目`);

const artifact = platform.artifacts[0];
// 包内路径是 dist/assets/service/boot.mjs；宿主要记的是 server/boot.mjs。
// 两者不是同一个名字，所以这里显式用包内镜像路径（与 src/runtime.ts 的 ARTIFACT_PATH 一致）。
const source = path.join(ROOT, "dist", "assets", "service", "boot.mjs");
if (!fs.existsSync(source)) throw new Error(`包内工件不存在：${source}`);

const bytes = fs.readFileSync(source);
const digest = createHash("sha256").update(bytes).digest("hex");
if (digest !== artifact.sha256) {
  throw new Error(`包内工件与 plugin.json 声明的 sha256 不一致：${digest} != ${artifact.sha256}`);
}

// 与宿主 markerFor() 相同的字段与顺序；JSON.stringify 的键序即字面量书写顺序。
const marker = {
  schemaVersion: 1,
  kind: "plugin-service",
  runtimeKind: runtime.kind ?? "managed-binary",
  version: runtime.version,
  executable: platform.executable,
  ...(runtime.kind === "host-node" && runtime.entry ? { entry: runtime.entry } : {}),
  artifacts: platform.artifacts.map((item) => ({ destination: item.destination, sha256: item.sha256 })),
};

const root = path.join(os.homedir(), ".astravia", "plugin-services", manifest.id, service.id);
const target = path.join(root, "runtime", "versions", runtime.version);
const destination = path.join(target, ...artifact.destination.split("/"));

console.log(`插件 ${manifest.version} → 运行时 ${runtime.version}（${platformTag}）`);
console.log(`  源   ${source}`);
console.log(`  目标 ${destination}`);
console.log(`  sha256 ${digest}`);

if (dryRun) {
  console.log("--dry-run：未写入");
  process.exit(0);
}

fs.mkdirSync(path.dirname(destination), { recursive: true });
fs.writeFileSync(destination, bytes);
fs.writeFileSync(path.join(target, ".runtime.json"), JSON.stringify(marker));
console.log("已写入。宿主下一次启动服务就会用这一版。");
