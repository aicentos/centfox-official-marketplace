// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { OssWorkbench } from "../features/oss/components/oss-workbench";
import { createTestRuntime, makeT } from "./test-support";

afterEach(cleanup);

describe("OssWorkbench", () => {
  it("loads buckets, reads bucket statistics and lists objects under a prefix", async () => {
    const { runtime, calls } = createTestRuntime({
      onCommand: (args) => {
        if (args[0] === "ossutil" && args[1] === "api" && args[2] === "list-buckets") {
          return {
            stdout: JSON.stringify({
              Buckets: {
                Bucket: [
                  {
                    Name: "demo-bucket",
                    Location: "oss-cn-hangzhou",
                    StorageClass: "Standard",
                    CreationDate: "2026-01-01T00:00:00Z",
                  },
                ],
              },
            }),
          };
        }
        if (args[0] === "ossutil" && args[1] === "api" && args[2] === "get-bucket-stat") {
          return {
            stdout: JSON.stringify({ ObjectCount: 12, Storage: 2048, MultipartUploadCount: 0, LastModifiedTime: "2026-12-01" }),
          };
        }
        if (args[0] === "ossutil" && args[1] === "ls") {
          return {
            stdout: [
              "LastModifiedTime   Size(B)  StorageClass  ETAG  ObjectName",
              "2026-12-27 10:00:00   1024  Standard  ETAG1  oss://demo-bucket/logs/app.log",
              "2026-12-27 10:05:00   2048  Standard  ETAG2  oss://demo-bucket/logs/error.log",
            ].join("\n"),
          };
        }
        return undefined;
      },
    });

    render(<OssWorkbench runtime={runtime} notify={undefined} t={makeT()} />);
    await screen.findByText("Connected");

    fireEvent.click(screen.getByRole("button", { name: "Load buckets" }));
    const bucket = await screen.findByText("demo-bucket");
    fireEvent.click(bucket);

    expect(await screen.findByText("12")).toBeTruthy();
    expect(screen.getByText("2.00 KB")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Prefix"), { target: { value: "logs/" } });
    fireEvent.click(screen.getByRole("button", { name: "List objects" }));

    expect(await screen.findByText("logs/app.log")).toBeTruthy();
    expect(screen.getByText("logs/error.log")).toBeTruthy();

    const lsCall = calls.find((args) => args[1] === "ls");
    expect(lsCall).toContain("oss://demo-bucket/logs/");
    expect(lsCall).toContain("--region");
    expect(lsCall).toContain("cn-hangzhou");
  });

  it("sanitizes CLI errors and keeps an inline error bar", async () => {
    const { runtime, notify } = createTestRuntime({
      onCommand: () => ({ exitCode: 1, stderr: "ossutil failed: LTAI5tLeakyKey123456 accessKeySecret=secret123" }),
    });
    render(<OssWorkbench runtime={runtime} notify={notify} t={makeT()} />);
    await screen.findByText("Connected");
    fireEvent.click(screen.getByRole("button", { name: "Load buckets" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).not.toContain("LTAI5tLeakyKey123456");
    expect(alert.textContent).not.toContain("secret123");
    expect(notify).toHaveBeenCalled();
  });

  it("ignores a stale bucket response after the region changes mid-flight", async () => {
    let resolveFirst: ((value: { stdout: string }) => void) | undefined;
    const first = new Promise<{ stdout: string }>((resolve) => {
      resolveFirst = resolve;
    });
    let listCalls = 0;
    const { runtime } = createTestRuntime({
      onCommand: (args) => {
        if (args[0] === "ossutil" && args[2] === "list-buckets") {
          listCalls += 1;
          if (listCalls === 1) return first;
          return {
            stdout: JSON.stringify({
              Buckets: {
                Bucket: [
                  { Name: "new-region-bucket", Location: "oss-cn-beijing", StorageClass: "Standard", CreationDate: "2026-01-01" },
                ],
              },
            }),
          };
        }
        return undefined;
      },
    });

    render(<OssWorkbench runtime={runtime} notify={undefined} t={makeT()} />);
    await screen.findByText("Connected");

    fireEvent.click(screen.getByRole("button", { name: "Load buckets" }));
    await waitFor(() => expect(listCalls).toBe(1));

    fireEvent.change(screen.getByLabelText("Region"), { target: { value: "cn-beijing" } });
    // The stale request from the old region resolves after switching regions.
    resolveFirst?.({
      stdout: JSON.stringify({ Buckets: { Bucket: [{ Name: "stale-bucket", Location: "oss-cn-hangzhou", StorageClass: "Standard", CreationDate: "2026-01-01" }] } }),
    });
    fireEvent.click(screen.getByRole("button", { name: "Load buckets" }));
    expect(await screen.findByText("new-region-bucket")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("stale-bucket")).toBeNull());
  });

  it("renders Chinese column headers and folder badges from the locale catalog", async () => {
    const { runtime } = createTestRuntime({
      onCommand: (args) => {
        if (args[0] === "ossutil" && args[2] === "list-buckets") {
          return {
            stdout: JSON.stringify({
              Buckets: { Bucket: [{ Name: "demo-bucket", Location: "oss-cn-hangzhou", StorageClass: "Standard", CreationDate: "2026-01-01" }] },
            }),
          };
        }
        if (args[0] === "ossutil" && args[1] === "api" && args[2] === "get-bucket-stat") {
          return { stdout: JSON.stringify({ ObjectCount: 1, Storage: 10 }) };
        }
        if (args[0] === "ossutil" && args[1] === "ls") {
          return { stdout: "2026-12-27 10:06:00         Directory  oss://demo-bucket/logs/" };
        }
        return undefined;
      },
    });
    render(<OssWorkbench runtime={runtime} notify={undefined} t={makeT("zh")} />);
    await screen.findByText("已连接");
    fireEvent.click(screen.getByRole("button", { name: "加载 Bucket" }));
    expect(await screen.findByText("存储类型")).toBeTruthy();
    fireEvent.click(await screen.findByText("demo-bucket"));
    fireEvent.click(screen.getByRole("button", { name: "列出对象" }));
    expect(await screen.findByText("目录")).toBeTruthy();
    expect(screen.getByText("原始输出")).toBeTruthy();
  });
});
