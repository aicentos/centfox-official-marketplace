import { describe, expect, it } from "vitest";
import { USER_AGENT } from "../../domain/constants";
import {
  buildBucketStatArgs,
  buildListBucketsArgs,
  buildListObjectsArgs,
  formatBytes,
  parseBucketStat,
  parseListBuckets,
  parseOssutilLs,
} from "../../domain/oss";

describe("OSS command builders", () => {
  it("builds list-buckets, bucket-stat and ls arguments", () => {
    expect(buildListBucketsArgs({ region: "cn-hangzhou" })).toEqual([
      "ossutil",
      "api",
      "list-buckets",
      "--output-format",
      "json",
      "--read-timeout",
      "60",
      "--connect-timeout",
      "30",
      "--user-agent",
      USER_AGENT,
      "--region",
      "cn-hangzhou",
    ]);
    expect(buildBucketStatArgs({ bucket: "demo", region: "cn-hangzhou" })).toEqual([
      "ossutil",
      "api",
      "get-bucket-stat",
      "--bucket",
      "demo",
      "--output-format",
      "json",
      "--user-agent",
      USER_AGENT,
      "--region",
      "cn-hangzhou",
    ]);
    expect(buildListObjectsArgs({ bucket: "demo", prefix: "/logs/2026/", region: "cn-beijing" })).toEqual([
      "ossutil",
      "ls",
      "oss://demo/logs/2026/",
      "--region",
      "cn-beijing",
      "--user-agent",
      USER_AGENT,
    ]);
    expect(buildListObjectsArgs({ bucket: "demo", prefix: "", region: "cn-beijing" })).toContain("oss://demo/");
  });
});

describe("OSS parsers", () => {
  it("parses bucket envelopes and case variants", () => {
    expect(
      parseListBuckets({
        Buckets: {
          Bucket: [
            { Name: "alpha", Location: "oss-cn-hangzhou", StorageClass: "Standard", CreationDate: "2026-01-01T00:00:00Z" },
            { name: "beta", location: "oss-cn-beijing", storageClass: "IA", creationDate: "2026-02-02" },
          ],
        },
      }),
    ).toEqual([
      { name: "alpha", location: "oss-cn-hangzhou", storageClass: "Standard", creationDate: "2026-01-01T00:00:00Z" },
      { name: "beta", location: "oss-cn-beijing", storageClass: "IA", creationDate: "2026-02-02" },
    ]);
    expect(parseListBuckets([{ Name: "direct" }])[0]).toMatchObject({ name: "direct", location: "—" });
  });

  it("parses bucket statistics and formats byte sizes", () => {
    expect(parseBucketStat({ ObjectCount: 12, Storage: 2048, MultipartUploadCount: 1, LastModifiedTime: "2026-12-01" })).toEqual({
      objectCount: 12,
      storageBytes: 2048,
      multipartUploadCount: 1,
      lastModifiedTime: "2026-12-01",
    });
    expect(formatBytes(null)).toBe("—");
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.00 KB");
    expect(formatBytes(1024 * 1024)).toBe("1.00 MB");
  });

  it("parses ossutil ls text lines and keeps raw lines", () => {
    const output = [
      "LastModifiedTime   Size(B)  StorageClass  ETAG  ObjectName",
      "2026-12-27 10:00:00   1024  Standard  ETAG1  oss://demo-bucket/logs/app.log",
      "2026-12-27 10:05:00   2048  Standard  ETAG2  oss://demo-bucket/logs/error.log",
      "2026-12-27 10:06:00         Directory  oss://demo-bucket/logs/archive/",
      "Object Number is: 2",
    ].join("\n");
    const entries = parseOssutilLs(output, "demo-bucket");
    expect(entries).toHaveLength(3);
    expect(entries[0]).toMatchObject({
      uri: "oss://demo-bucket/logs/app.log",
      key: "logs/app.log",
      sizeBytes: 1024,
      lastModified: "2026-12-27 10:00:00",
      storageClass: "Standard",
      isFolder: false,
      raw: "2026-12-27 10:00:00   1024  Standard  ETAG1  oss://demo-bucket/logs/app.log",
    });
    expect(entries[2]).toMatchObject({ key: "logs/archive/", isFolder: true, sizeBytes: null });
  });
});
