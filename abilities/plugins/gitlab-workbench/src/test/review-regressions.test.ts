import { describe, expect, it } from "vitest";
import { GlabClient } from "../domain/glab-client";
import { fetchIssue } from "../domain/issues";
import { itemFromGlobal, itemFromMr } from "../domain/work-item";
import { createFakeGlab } from "./fake-glab";

const project = {
    todos: [],
    mergeRequests: [],
    issues: [
        {
            iid: 3,
            title: "Export CSV is empty",
            description: "No rows when filtering by date.",
            state: "opened",
            web_url: "https://gitlab.com/group/proj/-/issues/3",
            labels: ["bug"],
            updated_at: "2026-12-01T00:00:00Z",
            author: { username: "lin" },
        },
    ],
};

describe("review regressions", () => {
    it("keeps the global item kind and key distinct between issues and merge requests", () => {
        const row = {
            iid: 3,
            title: "Export CSV is empty",
            state: "opened",
            project: "group/proj",
            web_url: "https://gitlab.com/group/proj/-/issues/3",
            updated_at: "2026-12-01T00:00:00Z",
            author: "lin",
            labels: ["bug"],
        };
        const issue = itemFromGlobal("gitlab.com", row, "issue");
        const mr = itemFromGlobal("gitlab.com", row, "mr");
        expect(issue.kind).toBe("issue");
        expect(mr.kind).toBe("mr");
        expect(issue.key).toContain(":issue:");
        expect(issue.key).not.toBe(mr.key);
        expect(mr.key).not.toBe(itemFromGlobal("gitlab.com", { ...row, iid: 4 }, "issue").key);
        expect(mr.key).toBe(itemFromMr("gitlab.com", "group/proj", { iid: 3, title: row.title, state: "opened", source_branch: "feature", target_branch: "main", web_url: row.web_url, updated_at: row.updated_at, labels: ["bug"], author: { username: "lin" } }).key);
    });

    it("routes hosts with a port through GITLAB_HOST instead of --hostname", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.example.com:8443:group/proj"] = project;
        fake.authenticated["gitlab.example.com:8443"] = true;
        const client = new GlabClient(fake.run);

        const list = await client.api<unknown[]>("projects/group%2Fproj/issues", { host: "gitlab.example.com:8443" });
        expect(Array.isArray(list)).toBe(true);
        const call = fake.calls.at(-1)!;
        expect(call.args).not.toContain("--hostname");
        expect(call.env?.GITLAB_HOST).toBe("gitlab.example.com:8443");
    });

    it("follows a 302 redirect for header-carrying list requests too", async () => {
        const fake = createFakeGlab();
        fake.projects["new.example.com:group/proj"] = project;
        fake.authenticated["new.example.com"] = true;
        let redirected = false;
        const run: typeof fake.run = async (file, args, options) => {
            if (!redirected && file === "glab" && args[0] === "api" && args.includes("old.example.com")) {
                redirected = true;
                return {
                    stdout: "",
                    stderr: 'Get "https://old.example.com/api/v4/projects/group%2Fproj/issues": refusing to follow the 302 redirect from https://new.example.com/api/v4/projects/group%2Fproj/issues.',
                    exitCode: 1,
                };
            }
            return fake.run(file, args, options);
        };
        const client = new GlabClient(run);
        const result = await client.apiWithHeaders<unknown[]>("projects/group%2Fproj/issues", { host: "old.example.com" });
        expect(Array.isArray(result.body)).toBe(true);
        expect(redirected).toBe(true);
        expect(fake.calls.some((call) => call.args.includes("new.example.com") && call.args.includes("-i"))).toBe(true);
    });

    it("loads an issue with its fields and surfaces a missing issue error", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = project;
        const client = new GlabClient(fake.run);

        const issue = await fetchIssue(client, "gitlab.com", "group/proj", 3);
        expect(issue.title).toBe("Export CSV is empty");
        expect(issue.description).toBe("No rows when filtering by date.");
        expect(issue.notes).toEqual([]);

        await expect(fetchIssue(client, "gitlab.com", "group/proj", 99)).rejects.toThrow(/not found/i);
    });
});
