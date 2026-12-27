// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RamWorkbench } from "../features/ram/components/ram-workbench";
import { createTestRuntime, makeT } from "./test-support";

const session = {
  mode: "cli-profile" as const,
  profile: "default",
  region: "cn-hangzhou",
  accountId: "1234567890123456",
  identityType: "RAMUser",
  siteType: null,
  lastLoginAt: null,
};

afterEach(cleanup);

describe("RamWorkbench", () => {
  it("reads caller identity, decodes a diagnostic message and lists user policies", async () => {
    const { runtime, calls, notify } = createTestRuntime({
      onCommand: (args) => {
        if (args[0] === "sts" && args[1] === "get-caller-identity") {
          return {
            stdout: JSON.stringify({
              AccountId: "1234567890123456",
              UserId: "user-1",
              Arn: "acs:ram::1234567890123456:user/ops",
              IdentityType: "RAMUser",
              RequestId: "req-1",
            }),
          };
        }
        if (args[0] === "ram" && args[1] === "decode-diagnostic-message") {
          return {
            stdout: JSON.stringify({
              AuthAction: "oss:GetObject",
              AuthResource: "acs:oss:*:1234567890123456:demo-bucket/*",
              MatchedPolicies: [{ PolicyName: "AliyunOSSReadOnlyAccess" }],
            }),
          };
        }
        if (args[0] === "ram" && args[1] === "list-policies-for-user") {
          return {
            stdout: JSON.stringify({
              Policies: {
                Policy: [
                  {
                    PolicyName: "AliyunOSSReadOnlyAccess",
                    PolicyType: "System",
                    DefaultVersion: "v1",
                    Description: "OSS read only",
                  },
                ],
              },
            }),
          };
        }
        return undefined;
      },
    });

    render(<RamWorkbench runtime={runtime} notify={notify} session={session} defaultRegion={session.region} t={makeT()} />);

    expect((await screen.findAllByText("cn-hangzhou")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/LTAI/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Get identity" }));
    expect(await screen.findByText("1234567890123456")).toBeTruthy();
    expect(screen.getByText("acs:ram::1234567890123456:user/ops")).toBeTruthy();
    expect(screen.getAllByText("RAMUser").length).toBeGreaterThan(0);

    const identityCall = calls.find((args) => args[1] === "get-caller-identity");
    expect(identityCall).toEqual(
      expect.arrayContaining(["sts", "get-caller-identity", "--profile", "default", "--user-agent"]),
    );

    fireEvent.change(screen.getByLabelText("Encoded diagnostic message"), {
      target: { value: "eyJhY3Rpb24iOiJvc3M6R2V0T2JqZWN0In0=" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Decode" }));
    expect(await screen.findByText(/oss:GetObject/)).toBeTruthy();
    expect(screen.getByText(/AliyunOSSReadOnlyAccess/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("RAM user name"), { target: { value: "ops-reader" } });
    fireEvent.click(screen.getByRole("button", { name: "List policies" }));
    await waitFor(() => expect(screen.getByText("OSS read only")).toBeTruthy());

    const decodeCall = calls.find((args) => args[1] === "decode-diagnostic-message");
    expect(decodeCall).toContain("eyJhY3Rpb24iOiJvc3M6R2V0T2JqZWN0In0=");
    const policyCall = calls.find((args) => args[1] === "list-policies-for-user");
    expect(policyCall).toEqual(expect.arrayContaining(["--user-name", "ops-reader"]));
    expect(notify).not.toHaveBeenCalled();
  });

  it("keeps decode disabled until a message is entered", async () => {
    const { runtime } = createTestRuntime({ onCommand: () => undefined });
    render(<RamWorkbench runtime={runtime} notify={undefined} session={session} defaultRegion={session.region} t={makeT()} />);
    const decode = () => screen.getByRole("button", { name: "Decode" }) as HTMLButtonElement;
    await waitFor(() => expect(decode().disabled).toBe(true));
    fireEvent.change(screen.getByLabelText("Encoded diagnostic message"), { target: { value: "abc" } });
    expect(decode().disabled).toBe(false);
  });
});
