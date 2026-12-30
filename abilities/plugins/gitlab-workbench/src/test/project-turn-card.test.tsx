import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { GlabClient } from "../domain/glab-client";
import { WorkbenchStore } from "../domain/workbench-store";
import { ProjectTurnCard } from "../features/conversation/components/project-turn-card";
import { ProjectProbeCache } from "../features/current-project/services/project-probe-cache";
import type { WorkbenchDeps } from "../shared/state/workbench-deps";
import { createFakeGlab } from "./fake-glab";

vi.mock("@astravia-org/plugin-sdk", () => ({
    useTranslation: () => ({
        locale: "en",
        t: (key: string, params?: Record<string, string | number>) => {
            const text = (en as Record<string, string>)[key];
            if (text === undefined) throw new Error(`Missing locale key: ${key}`);
            return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params?.[name] ?? ""));
        },
    }),
    useActiveConversation: () => ({ cwd: "/code/proj" }),
}));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("project turn card", () => {
    it("renders a compact inline card and opens the project workbench", async () => {
        const fake = createFakeGlab();
        fake.remotes["/code/proj"] = "origin\tgit@gitlab.com:group/proj.git (fetch)\n";
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [
                { iid: 7, title: "Speed up startup", state: "opened", source_branch: "perf", target_branch: "main", assignees: [{ username: "octo" }] },
                { iid: 8, title: "Crash on resume", state: "opened", source_branch: "fix", target_branch: "main", assignees: [] },
            ],
            issues: [
                { iid: 3, title: "Dark mode flicker", state: "opened", assignees: [{ username: "octo" }] },
            ],
            pipelineList: [{ id: 1, status: "success" }],
        };
        const client = new GlabClient(fake.run);
        const store = new WorkbenchStore(client, { readFile: async () => null, writeFile: async () => ({}) });
        const openProject = vi.spyOn(store, "openProject");
        const deps = {
            store,
            client,
            probes: new ProjectProbeCache(client, () => ["gitlab.com"]),
            notify: vi.fn(),
            openExternal: vi.fn(),
            setHeader: vi.fn(),
            openWorkbench: vi.fn(),
            openActivityTab: vi.fn(),
            insertPrompt: vi.fn(),
            openProject: vi.fn(),
            login: vi.fn(),
            version: "0.1.2",
        } as unknown as WorkbenchDeps;

        render(<ProjectTurnCard deps={deps} />);
        const button = await screen.findByRole("button", { name: /group\/proj/ }, { timeout: 5000 });
        expect(button.className).toContain("flex");
        expect(button.className).toContain("w-full");
        expect(button.className).not.toContain("inline-flex");
        expect(button.className).toContain("text-[length:clamp(10px,2.4vw,10.5px)]");
        expect(button.textContent).toContain("2");

        await userEvent.click(button);
        expect(openProject).toHaveBeenCalledWith("gitlab.com:group/proj");
        expect(deps.openWorkbench).toHaveBeenCalled();
    });
});
