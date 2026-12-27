import { describe, expect, it } from "vitest";
import { USER_AGENT } from "../../domain/constants";
import {
  buildGetLogsV2Args,
  buildListLogStoresArgs,
  buildListProjectsArgs,
  formatSlsTime,
  parseGetLogsV2,
  parseSlsLogStores,
  parseSlsProjects,
  slsRangeSeconds,
} from "../../domain/sls";

describe("SLS command builders", () => {
  it("builds project, logstore and get-logs-v2 commands", () => {
    expect(buildListProjectsArgs({ region: "cn-hangzhou" })).toEqual([
      "sls",
      "list-project",
      "--region",
      "cn-hangzhou",
      "--user-agent",
      USER_AGENT,
    ]);
    expect(buildListLogStoresArgs({ project: "prod-log", region: "cn-hangzhou" })).toEqual([
      "sls",
      "list-log-stores",
      "--project",
      "prod-log",
      "--region",
      "cn-hangzhou",
      "--user-agent",
      USER_AGENT,
    ]);
    expect(
      buildGetLogsV2Args({
        project: "prod-log",
        logstore: "app-logs",
        from: 1700000000,
        to: 1700003600,
        query: "*",
        region: "cn-hangzhou",
      }),
    ).toEqual([
      "sls",
      "get-logs-v2",
      "--project",
      "prod-log",
      "--logstore",
      "app-logs",
      "--from",
      "1700000000",
      "--to",
      "1700003600",
      "--query",
      "*",
      "--line",
      "100",
      "--offset",
      "0",
      "--reverse",
      "true",
      "--region",
      "cn-hangzhou",
      "--user-agent",
      USER_AGENT,
    ]);
    expect(slsRangeSeconds("15m")).toBe(900);
    expect(slsRangeSeconds("1h")).toBe(3600);
    expect(slsRangeSeconds("24h")).toBe(86400);
  });
});

describe("SLS parsers", () => {
  it("normalizes project and logstore payload shapes", () => {
    expect(parseSlsProjects({ projects: [{ projectName: "p1" }, { projectName: "p2" }, "p1"] })).toEqual(["p1", "p2"]);
    expect(parseSlsProjects([{ project: "top" }])).toEqual(["top"]);
    expect(parseSlsProjects({ Projects: ["a", "b"] })).toEqual(["a", "b"]);
    expect(parseSlsLogStores({ logstores: ["app", "audit"] })).toEqual(["app", "audit"]);
    expect(parseSlsLogStores([{ logstoreName: "one" }, "two"])).toEqual(["one", "two"]);
  });

  it("builds dynamic columns with __time__ first and summarizes meta", () => {
    const result = parseGetLogsV2({
      meta: { count: 42, progress: "Complete" },
      data: [
        { level: "ERROR", __time__: 1700000000, message: "boom" },
        { traceId: "abc", level: "INFO", message: "ok" },
      ],
    });
    expect(result.meta).toEqual({ count: 42, progress: "Complete", returnedRows: 2 });
    expect(result.columns).toEqual(["__time__", "level", "message", "traceId"]);
    expect(result.rows).toHaveLength(2);
  });

  it("formats epoch seconds as local YYYY-MM-DD HH:mm:ss", () => {
    const date = new Date(1700000000 * 1000);
    const pad = (value: number) => String(value).padStart(2, "0");
    const expected = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    expect(formatSlsTime(1700000000)).toBe(expected);
    expect(formatSlsTime("1700000000")).toBe(expected);
    expect(formatSlsTime("not-a-time")).toBe("not-a-time");
  });
});
