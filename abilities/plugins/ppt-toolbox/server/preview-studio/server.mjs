#!/usr/bin/env node
/**
 * Preview Studio — zero-dependency live preview / presenter for SVG slide decks.
 *
 *   node server.mjs <project_dir> [--port 5050] [--no-browser] [--dir svg_output]
 *                    [--timeout 3600] [--no-fallback]
 *
 * Why a Node server instead of the skill's Flask editor: Preview Studio needs no
 * Python packages, starts instantly, watches `svg_output/` while the deck is
 * being written, embeds `data-icon` placeholders and project images on the fly,
 * and adds an overview grid, presenter mode, notes, zoom/pan, search and an
 * ASCII-safe keyboard map on top of plain slide viewing.
 *
 * Endpoints:
 *   GET  /                  studio UI (ui.html)
 *   GET  /api/health        readiness probe (used by the skill launcher)
 *   GET  /api/slides        slide list + titles + notes
 *   GET  /slide/<name>.svg  transformed slide SVG (icons embedded, images rebased)
 *   GET  /files/<path>      project files referenced by the slides (images, fonts…)
 *   GET  /api/events        Server-Sent Events: `change` when the slide folder changes
 *   POST /api/exit          stop the server (the UI's Exit button)
 */
import { createServer, get as httpGet } from "node:http";
import { createServer as createNetServer } from "node:net";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, watch, writeFileSync, unlinkSync } from "node:fs";
import { basename, dirname, extname, join, normalize, relative, resolve, sep } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ICONS_ROOT = resolve(HERE, "..", "..", "agent", "skills", "ppt-master", "templates", "icons");
const UI_FILE = join(HERE, "ui.html");

function parseArgs(argv) {
	const args = { project: null, port: 5050, browser: true, dir: null, timeout: 3600, fallback: true, daemon: false };
	for (let i = 0; i < argv.length; i += 1) {
		const a = argv[i];
		if (a === "--port") args.port = Number(argv[++i]) || 5050;
		else if (a === "--no-browser") args.browser = false;
		else if (a === "--daemon") args.daemon = true;
		else if (a === "--dir") args.dir = argv[++i];
		else if (a === "--timeout") args.timeout = Number(argv[++i]) || 0;
		else if (a === "--no-fallback") args.fallback = false;
		else if (a === "--help" || a === "-h") args.help = true;
		else if (!a.startsWith("-") && !args.project) args.project = a;
	}
	return args;
}

const args = parseArgs(process.argv.slice(2));
if (args.help || !args.project) {
	console.log("Usage: node server.mjs <project_dir> [--port 5050] [--no-browser] [--daemon] [--dir svg_output] [--timeout 3600] [--no-fallback]");
	process.exit(args.help ? 0 : 1);
}

const requestedRoot = resolve(args.project);
if (!existsSync(requestedRoot) || !statSync(requestedRoot).isDirectory()) {
	console.error(`Preview Studio: project directory not found: ${requestedRoot}`);
	process.exit(1);
}
const projectRoot = realpathSync(requestedRoot);

function projectFile(target) {
	try {
		const real = realpathSync(target);
		if ((real === projectRoot || real.startsWith(projectRoot + sep)) && statSync(real).isFile()) return real;
	} catch {
		/* missing or unreadable */
	}
	return null;
}

const SLIDE_DIRS = ["svg_output", "svg_final", "slides"];
const slideDirName = args.dir || SLIDE_DIRS.find((name) => existsSync(join(projectRoot, name))) || "";
const slideDir = slideDirName ? join(projectRoot, slideDirName) : projectRoot;

const naturalCompare = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

function listSlideFiles() {
	if (!existsSync(slideDir)) return [];
	let names;
	try {
		names = readdirSync(slideDir).filter((name) => name.toLowerCase().endsWith(".svg"));
	} catch {
		return [];
	}
	return names.sort(naturalCompare);
}

function plainText(svg) {
	return svg
		.replace(/<style[\s\S]*?<\/style>/gi, " ")
		.replace(/<script[\s\S]*?<\/script>/gi, " ")
		.replace(/<[^>]+>/g, " ")
		.replace(/&nbsp;/g, " ")
		.replace(/&amp;/g, "&")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/\s+/g, " ")
		.trim();
}

function slideTitle(svg, fileName) {
	const titleMatch = svg.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
	if (titleMatch && titleMatch[1].trim()) return plainText(titleMatch[1]).slice(0, 80);
	const textMatches = [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)]
		.map((m) => plainText(m[1]))
		.filter((t) => t.length > 1);
	if (textMatches.length) return textMatches[0].slice(0, 80);
	return basename(fileName, ".svg");
}

function readNotes() {
	const notes = {};
	const sidecar = join(projectRoot, "notes.json");
	if (existsSync(sidecar)) {
		try {
			const parsed = JSON.parse(readFileSync(sidecar, "utf8"));
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) Object.assign(notes, parsed);
		} catch {
			/* ignore malformed notes.json */
		}
	}
	return notes;
}

function slidesPayload() {
	const notes = readNotes();
	const files = listSlideFiles();
	return {
		project: basename(projectRoot),
		projectPath: projectRoot,
		dir: slideDirName || ".",
		slides: files.map((name, index) => {
			let svg = "";
			try {
				svg = readFileSync(join(slideDir, name), "utf8");
			} catch {
				/* file may vanish while being rewritten */
			}
			const note =
				notes[name] ??
				notes[basename(name, ".svg")] ??
				notes[String(index + 1)] ??
				notes[String(index + 1).padStart(2, "0")] ??
				"";
			return { index, name, title: slideTitle(svg, name), notes: typeof note === "string" ? note : "" };
		}),
	};
}

// ── SVG transform: embed data-icon placeholders + rebase relative asset URLs ──
const iconCache = new Map();
function iconMarkup(ref) {
	const [rawLib, ...rest] = ref.split("/");
	const lib = rawLib === "chunk" ? "chunk-filled" : rawLib;
	const name = rest.join("/");
	if (!name || /[\\/]|\.\./.test(name)) return null;
	const key = `${lib}/${name}`;
	if (iconCache.has(key)) return iconCache.get(key);
	const file = join(ICONS_ROOT, lib, `${name}.svg`);
	let result = null;
	if (existsSync(file)) {
		try {
			const raw = readFileSync(file, "utf8");
			const open = raw.match(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/i);
			if (open) {
				const attrs = open[1];
				const viewBox = (attrs.match(/viewBox="([^"]+)"/) || [])[1] || "0 0 24 24";
				// Keep the root presentation attributes (fill/stroke/stroke-width/…) so outline
				// libraries still stroke and fill libraries still fill once the inner markup is nested.
				const rootAttrs = [...attrs.matchAll(/\b([a-zA-Z][\w:-]*)="([^"]*)"/g)]
					.filter(([, name]) => !["viewBox", "width", "height", "x", "y", "xmlns", "xmlns:xlink", "id"].includes(name))
					.map(([, name, value]) => `${name}="${value}"`)
					.join(" ");
				result = { viewBox, rootAttrs, inner: open[2] };
			}
		} catch {
			/* unreadable icon: leave placeholder as is */
		}
	}
	iconCache.set(key, result);
	return result;
}

function attr(tag, name) {
	const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
	return m ? m[1] : null;
}

function embedIcons(svg) {
	return svg.replace(/<use\b[^>]*?\bdata-icon="([^"]+)"[^>]*?\/?>(?:<\/use>)?/gi, (tag, ref) => {
		const icon = iconMarkup(ref);
		if (!icon) return tag;
		const x = attr(tag, "x") ?? "0";
		const y = attr(tag, "y") ?? "0";
		const width = attr(tag, "width") ?? "24";
		const height = attr(tag, "height") ?? "24";
		const fill = attr(tag, "fill");
		const stroke = attr(tag, "stroke");
		const opacity = attr(tag, "opacity");
		const color = fill && fill !== "none" ? fill : stroke && stroke !== "none" ? stroke : "currentColor";
		const extra = opacity ? ` opacity="${opacity}"` : "";
		return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${icon.viewBox}" overflow="visible" style="color:${color}" ${icon.rootAttrs}${extra}>${icon.inner}</svg>`;
	});
}

function slideAssetUrl(raw) {
	if (!raw || raw.startsWith("#") || /^(https?:|data:|blob:|mailto:|javascript:)/i.test(raw)) return null;
	const clean = raw.split("#")[0].split("?")[0];
	if (!clean) return null;
	const candidates = [
		resolve(projectRoot, clean.replace(/^\/+/, "")),
		resolve(slideDir, clean.replace(/^\/+/, "")),
	];
	for (const candidate of candidates) {
		const real = projectFile(candidate);
		if (real) return `/files/${relative(projectRoot, real).split(sep).map(encodeURIComponent).join("/")}`;
	}
	return null;
}

function rebaseAssets(svg) {
	return svg.replace(/\b(href|xlink:href|src)="([^"]+)"/gi, (full, name, value) => {
		const mapped = slideAssetUrl(value);
		return mapped ? `${name}="${mapped}"` : full;
	});
}

function renderSlideSvg(name) {
	const file = join(slideDir, name);
	if (!/\.svg$/i.test(name) || !existsSync(file)) return null;
	const raw = readFileSync(file, "utf8");
	let svg = embedIcons(raw);
	svg = rebaseAssets(svg);
	return svg;
}

const MIME = {
	".svg": "image/svg+xml; charset=utf-8",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".webp": "image/webp",
	".avif": "image/avif",
	".woff": "font/woff",
	".woff2": "font/woff2",
	".ttf": "font/ttf",
	".otf": "font/otf",
	".css": "text/css; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".txt": "text/plain; charset=utf-8",
};

function sendJson(res, status, payload) {
	const body = JSON.stringify(payload);
	res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
	res.end(body);
}

const clients = new Set();
let idleTimer = null;
let lastActivity = Date.now();
let server = null;

function touch() {
	lastActivity = Date.now();
	if (idleTimer) clearTimeout(idleTimer);
	if (args.timeout > 0) {
		idleTimer = setTimeout(() => shutdown("idle timeout"), args.timeout * 1000);
		idleTimer.unref?.();
	}
}

function broadcastChange(reason) {
	const payload = `event: change\ndata: ${JSON.stringify({ reason, at: Date.now() })}\n\n`;
	for (const res of clients) {
		try {
			res.write(payload);
		} catch {
			clients.delete(res);
		}
	}
}

let debounce = null;
function scheduleChange(reason) {
	if (debounce) clearTimeout(debounce);
	debounce = setTimeout(() => {
		debounce = null;
		broadcastChange(reason);
	}, 160);
}

touch();

const requestHandler = (req, res) => {
	touch();
	const url = new URL(req.url ?? "/", "http://127.0.0.1");
	const pathname = decodeURIComponent(url.pathname);

	if (req.method === "POST" && pathname === "/api/exit") {
		const contentType = String(req.headers["content-type"] || "").toLowerCase();
		if (!contentType.includes("application/json")) {
			return sendJson(res, 415, { error: "content-type must be application/json" });
		}
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ ok: true }));
		setTimeout(() => shutdown("ui exit"), 80);
		return;
	}
	if (req.method !== "GET" && req.method !== "HEAD") return sendJson(res, 405, { error: "method not allowed" });

	if (pathname === "/" || pathname === "/index.html") {
		try {
			const html = readFileSync(UI_FILE);
			res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
			res.end(html);
		} catch (error) {
			res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
			res.end(`Preview Studio UI missing: ${error instanceof Error ? error.message : String(error)}`);
		}
		return;
	}
	if (pathname === "/api/health") {
		return sendJson(res, 200, {
			ok: true,
			server: "preview-studio",
			project: basename(projectRoot),
			dir: slideDirName || ".",
			slides: listSlideFiles().length,
			pid: process.pid,
		});
	}
	if (pathname === "/api/slides") return sendJson(res, 200, slidesPayload());

	if (pathname === "/api/events") {
		res.writeHead(200, {
			"content-type": "text/event-stream; charset=utf-8",
			"cache-control": "no-store",
			connection: "keep-alive",
		});
		res.write(`event: hello\ndata: ${JSON.stringify({ slides: listSlideFiles().length })}\n\n`);
		clients.add(res);
		const heartbeat = setInterval(() => {
			try {
				res.write(": ping\n\n");
			} catch {
				clearInterval(heartbeat);
				clients.delete(res);
			}
		}, 20000);
		req.on("close", () => {
			clearInterval(heartbeat);
			clients.delete(res);
		});
		return;
	}

	if (pathname.startsWith("/slide/")) {
		const name = pathname.slice("/slide/".length);
		if (!name || name.includes("/") || name.includes("\\")) return sendJson(res, 404, { error: "not found" });
		try {
			const svg = renderSlideSvg(name);
			if (svg == null) return sendJson(res, 404, { error: "not found" });
			res.writeHead(200, { "content-type": MIME[".svg"], "cache-control": "no-store" });
			res.end(req.method === "HEAD" ? undefined : svg);
		} catch (error) {
			res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
			res.end(error instanceof Error ? error.message : String(error));
		}
		return;
	}

	if (pathname.startsWith("/files/")) {
		const rel = pathname.slice("/files/".length);
		const real = projectFile(resolve(projectRoot, rel));
		if (!real) return sendJson(res, 404, { error: "not found" });
		try {
			const type = MIME[extname(real).toLowerCase()] || "application/octet-stream";
			res.writeHead(200, { "content-type": type, "cache-control": "no-store" });
			res.end(req.method === "HEAD" ? undefined : readFileSync(real));
		} catch {
			sendJson(res, 404, { error: "not found" });
		}
		return;
	}

	sendJson(res, 404, { error: "not found" });
};

function lockPath() {
	return join(projectRoot, ".preview_studio.lock.json");
}

function readLock() {
	try {
		return JSON.parse(readFileSync(lockPath(), "utf8"));
	} catch {
		return null;
	}
}

function writeLock(port) {
	try {
		writeFileSync(lockPath(), JSON.stringify({ pid: process.pid, port, url: `http://127.0.0.1:${port}`, startedAt: Date.now() }));
	} catch {
		/* non-fatal */
	}
}

function clearLock() {
	const lock = readLock();
	if (lock && lock.pid === process.pid) {
		try {
			unlinkSync(lockPath());
		} catch {
			/* ignore */
		}
	}
}

function openBrowser(url) {
	if (!args.browser) return;
	try {
		if (process.platform === "darwin") spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
		else if (process.platform === "win32") spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
		else spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
	} catch {
		/* the URL is printed anyway */
	}
}

function shutdown(reason) {
	try {
		clearLock();
	} catch {
		/* ignore */
	}
	if (debounce) clearTimeout(debounce);
	for (const res of clients) {
		try {
			res.end();
		} catch {
			/* ignore */
		}
	}
	clients.clear();
	const done = () => process.exit(0);
	if (server) {
		server.close(done);
		setTimeout(done, 300).unref?.();
	} else done();
	process.stderr.write(`Preview Studio stopped (${reason})\n`);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

async function listen(port, attempt = 0) {
	return new Promise((resolveListen, reject) => {
		const srv = createServer(requestHandler);
		srv.once("error", (error) => {
			if (error && error.code === "EADDRINUSE" && args.fallback && attempt < 25) {
				resolveListen(listen(port + 1, attempt + 1));
			} else reject(error);
		});
		srv.listen(port, "127.0.0.1", () => resolveListen(srv));
	});
}

function probeFreePort(start) {
	return new Promise((resolvePort) => {
		const probe = (port, attempts) => {
			const srv = createNetServer();
			srv.once("error", () => {
				if (attempts > 0) probe(port + 1, attempts - 1);
				else resolvePort(port);
			});
			srv.listen(port, "127.0.0.1", () => {
				srv.close(() => resolvePort(port));
			});
		};
		probe(start, 30);
	});
}

function waitHealth(port, deadlineMs) {
	return new Promise((resolveHealthy) => {
		const started = Date.now();
		const attempt = () => {
			const req = httpGet({ host: "127.0.0.1", port, path: "/api/health", timeout: 1500 }, (res) => {
				res.resume();
				if (res.statusCode === 200) return resolveHealthy(true);
				retry();
			});
			req.on("error", retry);
			req.on("timeout", () => { req.destroy(); retry(); });
			function retry() {
				if (Date.now() - started > deadlineMs) return resolveHealthy(false);
				setTimeout(attempt, 180);
			}
		};
		attempt();
	});
}

async function runDaemon() {
	const existing = readLock();
	if (existing && existing.pid && existing.pid !== process.pid) {
		let alive = false;
		try {
			process.kill(existing.pid, 0);
			alive = true;
		} catch {
			/* stale lock → fall through and start a fresh server */
		}
		if (alive && existing.port) {
			const url = existing.url || `http://127.0.0.1:${existing.port}`;
			console.log(JSON.stringify({ ok: true, server: "preview-studio", url, reused: true }));
			openBrowser(url);
			process.exit(0);
		}
	}
	const port = await probeFreePort(args.port);
	const childArgs = [fileURLToPath(import.meta.url), projectRoot, "--port", String(port), "--no-browser"];
	if (args.dir) childArgs.push("--dir", args.dir);
	if (args.timeout) childArgs.push("--timeout", String(args.timeout));
	if (!args.fallback) childArgs.push("--no-fallback");
	const child = spawn(process.execPath, childArgs, { detached: true, stdio: "ignore" });
	child.unref();
	const ok = await waitHealth(port, 15000);
	if (!ok) {
		console.error("Preview Studio daemon did not become healthy");
		process.exit(1);
	}
	const url = `http://127.0.0.1:${port}`;
	console.log(JSON.stringify({ ok: true, server: "preview-studio", url, project: basename(projectRoot), dir: slideDirName || ".", slides: listSlideFiles().length, daemon: true }));
	openBrowser(url);
	process.exit(0);
}

if (args.daemon) {
	await runDaemon();
}

try {
	const existing = readLock();
	if (existing && existing.pid && existing.pid !== process.pid) {
		let alive = false;
		try {
			process.kill(existing.pid, 0);
			alive = true;
		} catch {
			/* stale lock */
		}
		if (alive && existing.port) {
			const url = existing.url || `http://127.0.0.1:${existing.port}`;
			console.log(`Preview Studio already running: ${url}`);
			openBrowser(url);
			process.exit(0);
		}
	}
	server = await listen(args.port);
	const address = server.address();
	const port = typeof address === "object" && address ? address.port : args.port;
	writeLock(port);
	const url = `http://127.0.0.1:${port}`;

	try {
		mkdirSync(slideDir, { recursive: true });
		const watcher = watch(slideDir, { persistent: false }, () => scheduleChange("slides"));
		watcher.on("error", () => {});
	} catch {
		/* watching is best effort; the UI still has a refresh button */
	}
	try {
		if (projectRoot !== slideDir) {
			const watcher = watch(join(projectRoot, "notes.json"), { persistent: false }, () => scheduleChange("notes"));
			watcher.on("error", () => {});
		}
	} catch {
		/* notes.json may not exist */
	}

	console.log(JSON.stringify({ ok: true, server: "preview-studio", url, project: basename(projectRoot), dir: slideDirName || ".", slides: listSlideFiles().length }));
	openBrowser(url);
} catch (error) {
	console.error(`Preview Studio failed to start: ${error instanceof Error ? error.message : String(error)}`);
	process.exit(1);
}
