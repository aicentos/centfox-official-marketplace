import { describe, expect, it } from "vitest";
import { USER_AGENT } from "../../domain/constants";
import {
  buildDecodeDiagnosticMessageArgs,
  buildGetCallerIdentityArgs,
  buildListPoliciesForUserArgs,
  formatDecodedDiagnostic,
  parseCallerIdentity,
  parsePoliciesForUser,
} from "../../domain/ram";

describe("RAM command builders", () => {
  it("builds STS and RAM commands, with optional profile for caller identity", () => {
    expect(buildGetCallerIdentityArgs({})).toEqual(["sts", "get-caller-identity", "--user-agent", USER_AGENT]);
    expect(buildGetCallerIdentityArgs({ profile: "prod" })).toEqual([
      "sts",
      "get-caller-identity",
      "--user-agent",
      USER_AGENT,
      "--profile",
      "prod",
    ]);
    expect(buildDecodeDiagnosticMessageArgs({ encodedMessage: "eyJhIjoxfQ==" })).toEqual([
      "ram",
      "decode-diagnostic-message",
      "--encoded-diagnostic-message",
      "eyJhIjoxfQ==",
      "--user-agent",
      USER_AGENT,
    ]);
    expect(buildListPoliciesForUserArgs({ userName: "ops-reader" })).toEqual([
      "ram",
      "list-policies-for-user",
      "--user-name",
      "ops-reader",
      "--user-agent",
      USER_AGENT,
    ]);
  });
});

describe("RAM parsers", () => {
  it("parses caller identity fields and tolerates missing ones", () => {
    expect(
      parseCallerIdentity({
        AccountId: "1234567890123456",
        UserId: "user-1",
        Arn: "acs:ram::1234567890123456:user/ops",
        IdentityType: "RAMUser",
        RequestId: "req-1",
      }),
    ).toEqual({
      accountId: "1234567890123456",
      userId: "user-1",
      arn: "acs:ram::1234567890123456:user/ops",
      identityType: "RAMUser",
      principalId: null,
      roleId: null,
      requestId: "req-1",
    });
    expect(parseCallerIdentity({}).accountId).toBeNull();
  });

  it("parses policies for a user in multiple shapes", () => {
    expect(
      parsePoliciesForUser({
        Policies: {
          Policy: [
            { PolicyName: "AliyunOSSReadOnlyAccess", PolicyType: "System", DefaultVersion: "v1", Description: "OSS read" },
          ],
        },
      }),
    ).toEqual([
      { policyName: "AliyunOSSReadOnlyAccess", policyType: "System", description: "OSS read", defaultVersion: "v1" },
    ]);
    expect(parsePoliciesForUser({ Policies: ["InlineA"] })[0].policyName).toBe("InlineA");
    expect(parsePoliciesForUser({})).toEqual([]);
  });

  it("pretty prints decoded diagnostic payloads", () => {
    expect(formatDecodedDiagnostic({ AuthAction: "oss:GetObject", MatchedPolicies: [] })).toBe(
      JSON.stringify({ AuthAction: "oss:GetObject", MatchedPolicies: [] }, null, 2),
    );
    expect(formatDecodedDiagnostic('{"a":1}')).toBe(JSON.stringify({ a: 1 }, null, 2));
    expect(formatDecodedDiagnostic("plain text")).toBe("plain text");
  });
});
