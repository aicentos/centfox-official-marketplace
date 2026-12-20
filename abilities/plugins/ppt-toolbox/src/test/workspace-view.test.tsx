import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { PluginFsApi } from "@astravia-org/plugin-sdk";
import en from "../../locales/en.json";

vi.mock("@astravia-org/plugin-sdk", () => ({
	useTranslation: () => ({
		locale: "en",
		t: (key: string, values?: Record<string, string | number>) => {
			let text = (en as Record<string, string>)[key] ?? key;
			for (const [name, value] of Object.entries(values ?? {})) text = text.replace(`{{${name}}}`, String(value));
			return text;
		},
	}),
	useActiveConversation: () => ({ id: "conversation-1", cwd: "/workspace" }),
}));

import { PptToolboxView } from "../features/ppt-toolbox/components/ppt-toolbox-view";
import { clearPptToolboxRuntime, setPptToolboxRuntime, type PptToolboxRuntime } from "../runtime";

function memoryFs(files: Record<string, string>): PluginFsApi {
	const map = new Map(Object.entries(files));
	const children = (dir: string) => {
		const prefix = `${dir.replace(/\/$/, "")}/`;
		const seen = new Map<string, boolean>();
		for (const path of map.keys()) {
			if (!path.startsWith(prefix)) continue;
			const [first, ...rest] = path.slice(prefix.length).split("/");
			if (!first) continue;
			seen.set(first, seen.get(first) || rest.length > 0);
		}
		return [...seen.entries()].map(([name, isDirectory]) => ({
			name,
			path: `${prefix}${name}`,
			isDirectory,
			size: isDirectory ? 0 : (map.get(`${prefix}${name}`)?.length ?? 0),
			modifiedAt: 2000,
		}));
	};
	return {
		readDir: async (dir: string) => children(dir),
		readFile: async (path: string) => {
			const content = map.get(path);
			if (content === undefined) throw new Error(`missing ${path}`);
			return { content, encoding: "utf8" };
		},
		readBinaryFile: async () => ({ data: "", mimeType: "image/png", size: 0 }),
		stat: async (path: string) => (map.has(path) ? { size: 0, modifiedAt: 2000, createdAt: 2000 } : null),
		listFilesRecursive: async (root: string) =>
			[...map.keys()]
				.filter((path) => path.startsWith(`${root}/`))
				.map((path) => ({ name: path.split("/").pop()!, path, relPath: path.slice(root.length + 1) })),
		writeFile: async (path: string, content: string) => {
			map.set(path, content);
		},
		createDirectory: async () => undefined,
	} as unknown as PluginFsApi;
}

const root = "/workspace/projects/q4-review";
const files = {
	[`${root}/design_spec.md`]: `# Q4 Business Review\n\n| Field | Value |\n| --- | --- |\n| Project Name | Q4 Business Review |\n| Canvas Format | 16:9 |\n`,
	[`${root}/svg_output/01-cover.svg`]: `<svg viewBox="0 0 1280 720"><title>Cover</title></svg>`,
	[`${root}/notes/01-cover.md`]: "Welcome everyone.",
	[`${root}/exports/q4-review_20261221.pptx`]: "pptx",
	[`${root}/confirm_ui/recommendations.stage1.json`]: "{}",
	[`${root}/.confirm_ui.lock`]: JSON.stringify({ pid: 42, port: 5050 }),
};

const notify = vi.fn();
const previewFile = vi.fn();
const openWorkspaceView = vi.fn();
const writeText = vi.fn(async (_text: string) => undefined);
Object.defineProperty(navigator, "clipboard", {
	value: { writeText },
	configurable: true,
});

beforeEach(() => {
	notify.mockClear();
	previewFile.mockClear();
	openWorkspaceView.mockClear();
	writeText.mockClear();
	const runtime: PptToolboxRuntime = {
		fs: memoryFs(files),
		notify,
		openWorkspaceView,
		previewFile,
	};
	setPptToolboxRuntime(runtime);
});

afterEach(() => {
	cleanup();
	clearPptToolboxRuntime({
		fs: memoryFs({}),
		notify,
		openWorkspaceView,
		previewFile,
	});
});

describe("PPT Toolkit workspace view", () => {
	it("shows the project, browser service banner, confirmed-design card and exports", async () => {
		render(<PptToolboxView />);
		expect(await screen.findAllByText("Q4 Business Review")).not.toHaveLength(0);
		expect(await screen.findByText("http://127.0.0.1:5050")).toBeTruthy();
		expect(await screen.findByText("q4-review_20261221.pptx")).toBeTruthy();
		expect(screen.getByText(en["service.confirmHint"])).toBeTruthy();

		const link = screen.getByRole("link", { name: en["service.open"] });
		expect(link.getAttribute("href")).toBe("http://127.0.0.1:5050");
		expect(link.getAttribute("target")).toBe("_blank");
		expect(link.getAttribute("rel")).toContain("noreferrer");
		expect(await screen.findByText("Cover")).toBeTruthy();
		const stage = document.querySelector(".ppt-stage > div") as HTMLElement | null;
		expect(stage).toBeTruthy();
		expect(stage?.getAttribute("style")).toContain("aspect-ratio");
		expect(screen.queryByText(root)).toBeNull();
	});

	it("saves edited speaker notes and prefills a revision prompt", async () => {
		render(<PptToolboxView />);
		expect(await screen.findByText("Welcome everyone.")).toBeTruthy();

		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["slides.notesEdit"]) }));
		const textarea = screen.getByRole("textbox", { name: en["slides.notes"] });
		fireEvent.change(textarea, { target: { value: "Updated notes." } });
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["slides.notesSave"]) }));

		await waitFor(() => expect(notify).toHaveBeenCalledWith({ message: en["slides.notesSaved"], variant: "success" }));
		expect(await screen.findByText("Updated notes.")).toBeTruthy();

		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["view.edit"]) }));
		await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
		expect(writeText.mock.calls[0]?.[0]).toContain("Q4 Business Review");
		expect(notify).toHaveBeenCalledWith({ message: en["view.editPromptCopied"], variant: "success" });
	});
});
