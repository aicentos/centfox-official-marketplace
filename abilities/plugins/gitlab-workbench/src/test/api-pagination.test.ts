import { describe, expect, it } from "vitest";
import { GlabClient, GlabError } from "../domain/glab-client";
import { fetchIssueNotes } from "../domain/issues";
import { listGlobal } from "../domain/global-items";
import { listLabels } from "../domain/labels";
import { fetchMergeRequestDiffs, fetchPipeline } from "../domain/merge-requests";
import { fetchCommit } from "../domain/project-extras";
import { listBranches, listTree } from "../domain/repository";
import { createFakeGlab } from "./fake-glab";

function items(count: number, make: (index: number) => Record<string, unknown>) {
    return Array.from({ length: count }, (_, index) => make(index));
}

describe("pagination follows X-Next-Page", () => {
    it("keeps paging when the server caps a page below per_page", async () => {
        const fake = createFakeGlab();
        fake.pageCap = 20;
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: items(45, (index) => ({ iid: index + 1, state: "opened", source_branch: "main", labels: [] })),
        };
        const client = new GlabClient(fake.run);

        const labels = await listLabels(client, "gitlab.com", "group/proj");
        expect(labels).toEqual([]);

        const all = await client.apiAll<{ iid: number }>("projects/group%2Fproj/merge_requests", { fields: { state: "opened" } });
        expect(all).toHaveLength(45);
        const pages = fake.calls.map((call) => call.args.join(" ")).filter((args) => args.includes("merge_requests") && args.includes("page="));
        expect(pages.some((args) => args.includes("-f page=1"))).toBe(true);
        expect(pages.some((args) => args.includes("-f page=2"))).toBe(true);
        expect(pages.some((args) => args.includes("-f page=3"))).toBe(true);
    });

    it("reads counts from X-Total instead of the first page length", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: items(7, (index) => ({ iid: index + 1, state: "opened", source_branch: "main", labels: [] })),
        };
        const client = new GlabClient(fake.run);

        await expect(client.count("projects/group%2Fproj/merge_requests", { fields: { state: "opened" } })).resolves.toBe(7);
    });

    it("paginates labels past the first page", async () => {
        const fake = createFakeGlab();
        fake.pageCap = 100;
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [],
            labels: items(130, (index) => ({ name: `label-${String(index).padStart(3, "0")}`, color: "#fff" })),
        };
        const client = new GlabClient(fake.run);

        const labels = await listLabels(client, "gitlab.com", "group/proj");
        expect(labels).toHaveLength(130);
        expect(labels[0]!.name).toBe("label-000");
        expect(labels[129]!.name).toBe("label-129");
    });

    it("paginates issue notes so recent comments are not dropped", async () => {
        const fake = createFakeGlab();
        fake.pageCap = 100;
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [],
            issueNotes: {
                3: items(130, (index) => ({ id: index + 1, body: `note ${index}`, created_at: `2026-12-01T00:00:${String(index % 60).padStart(2, "0")}Z` })),
            },
        };
        const client = new GlabClient(fake.run);

        const notes = await fetchIssueNotes(client, "gitlab.com", "group/proj", 3);
        expect(notes).toHaveLength(130);
        expect(notes[129]!.body).toBe("note 129");
    });

    it("paginates merge request diffs and preserves order", async () => {
        const fake = createFakeGlab();
        fake.pageCap = 50;
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [],
            diffs: items(120, (index) => ({ old_path: `src/${index}.ts`, new_path: `src/${index}.ts`, diff: "@@" })),
        };
        const client = new GlabClient(fake.run);

        const files = await fetchMergeRequestDiffs(client, "gitlab.com", "group/proj", 9);
        expect(files).toHaveLength(120);
        expect(files[119]!.new_path).toBe("src/119.ts");
    });

    it("propagates a non-404 /diffs failure instead of silently switching to /changes", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = { todos: [], mergeRequests: [], diffs: [], changesOnly: [] };
        fake.failWhen = (path) => (path.endsWith("/diffs") ? "500 Internal Server Error" : null);
        const client = new GlabClient(fake.run);

        await expect(fetchMergeRequestDiffs(client, "gitlab.com", "group/proj", 9)).rejects.toThrow(/500|failed/i);
        expect(fake.calls.some((call) => call.args.some((arg) => String(arg).endsWith("/changes")))).toBe(false);
    });

    it("paginates pipeline jobs", async () => {
        const fake = createFakeGlab();
        fake.pageCap = 30;
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [],
            pipelineDetail: { 11: { id: 11, status: "running" } },
            jobs: { 11: items(70, (index) => ({ id: index + 1, name: `job-${index}`, status: "success" })) },
        };
        const client = new GlabClient(fake.run);

        const snapshot = await fetchPipeline(client, "gitlab.com", "group/proj", 11);
        expect(snapshot.jobs).toHaveLength(70);
        expect(snapshot.jobs[69]!.name).toBe("job-69");
    });

    it("paginates the repository tree and branches", async () => {
        const fake = createFakeGlab();
        fake.pageCap = 40;
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [],
            tree: items(95, (index) => ({ id: `id-${index}`, name: `file-${String(index).padStart(3, "0")}.ts`, type: "blob", path: `src/file-${index}.ts` })),
            branches: items(75, (index) => ({ name: `branch-${String(index).padStart(3, "0")}` })),
        };
        const client = new GlabClient(fake.run);

        const tree = await listTree(client, "gitlab.com", "group/proj", { path: "src", ref: "main" });
        expect(tree).toHaveLength(95);
        const branches = await listBranches(client, "gitlab.com", "group/proj");
        expect(branches).toHaveLength(75);
    });

    it("does not hide a branch-list failure as an empty repository", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = { todos: [], mergeRequests: [] };
        fake.failWhen = (path) => (path.endsWith("/branches") ? "401 Unauthorized" : null);
        const client = new GlabClient(fake.run);

        await expect(listBranches(client, "gitlab.com", "group/proj")).rejects.toMatchObject({ code: "not-authenticated" });
    });

    it("paginates commit diffs", async () => {
        const fake = createFakeGlab();
        fake.pageCap = 25;
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [],
            commitDetail: { id: "abc123", title: "big change", parent_ids: [] },
            commitDiff: items(60, (index) => ({ new_path: `src/${index}.ts`, old_path: `src/${index}.ts`, diff: "@@" })),
        };
        const client = new GlabClient(fake.run);

        const detail = await fetchCommit(client, "gitlab.com", "group/proj", "abc123");
        expect(detail.files).toHaveLength(60);
    });
});

describe("project ref resolution", () => {
    it("searches past the first page when the name has many matches", async () => {
        const fake = createFakeGlab();
        fake.rejectPathStyleIds = true;
        fake.pageCap = 1;
        fake.projects["gitlab.com:group/a/proj"] = { todos: [], mergeRequests: [] };
        fake.projects["gitlab.com:group/b/proj"] = { todos: [], mergeRequests: [] };
        const client = new GlabClient(fake.run);

        const ref = await client.projectRef("gitlab.com", "group/b/proj");
        expect(ref).toMatch(/^\d+$/);
    });

    it("deduplicates concurrent resolution requests for the same project", async () => {
        const fake = createFakeGlab();
        fake.rejectPathStyleIds = true;
        fake.projects["gitlab.com:group/concurrent/proj"] = { todos: [], mergeRequests: [] };
        const client = new GlabClient(fake.run);

        const refs = await Promise.all([
            client.projectRef("gitlab.com", "group/concurrent/proj"),
            client.projectRef("gitlab.com", "group/concurrent/proj"),
            client.projectRef("gitlab.com", "group/concurrent/proj"),
        ]);
        expect(new Set(refs).size).toBe(1);
        const lookups = fake.calls.filter((call) => call.args[0] === "api" && call.args[1] === "projects/group%2Fconcurrent%2Fproj");
        const searches = fake.calls.filter((call) => call.args[0] === "api" && call.args[1] === "projects");
        expect(lookups).toHaveLength(1);
        expect(searches).toHaveLength(1);
    });
});

describe("global item listing", () => {
    it("rejects the unsupported GitLab.com all-issues scope before sending a 400 request", async () => {
        const fake = createFakeGlab();
        const client = new GlabClient(fake.run);
        await expect(listGlobal(client, "gitlab.com", "issue", { scope: "all" })).rejects.toThrow(/does not support listing all issues/i);
        expect(fake.calls.filter((call) => call.args[0] === "api")).toHaveLength(0);
    });
});

describe("error classification", () => {
    it("recognises an HTTP failure written to stdout", async () => {
        const client = new GlabClient(async () => ({ stdout: "404 Not Found", stderr: "", exitCode: 1 }));
        await expect(client.api("projects/group%2Fproj")).rejects.toMatchObject({ code: "not-found" } satisfies Partial<GlabError>);
    });
});
