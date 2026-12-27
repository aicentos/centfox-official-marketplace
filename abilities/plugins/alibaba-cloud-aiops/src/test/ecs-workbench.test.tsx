// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EcsWorkbench } from "../features/ecs/components/ecs-workbench";
import { createTestRuntime, makeT } from "./test-support";

afterEach(cleanup);

const instance = {
  InstanceId: "i-123",
  InstanceName: "web-01",
  Status: "Running",
  OSType: "linux",
  InstanceType: "ecs.g7.large",
  Cpu: 2,
  Memory: 8192,
  PublicIpAddress: { IpAddress: ["47.1.2.3"] },
  SecurityGroupIds: { SecurityGroupId: ["sg-1"] },
  VpcAttributes: { VpcId: "vpc-1", VSwitchId: "vsw-1" },
};

describe("EcsWorkbench", () => {
  it("loads instances, shows details and disks, and filters locally", async () => {
    const { runtime, calls } = createTestRuntime({
      onCommand: (args) => {
        if (args[1] === "describe-instances") return { stdout: JSON.stringify({ Instances: { Instance: [instance] } }) };
        if (args[1] === "describe-instance-attribute") {
          return {
            stdout: JSON.stringify({
              ...instance,
              HostName: "web-01.local",
              InnerIpAddress: { IpAddress: ["10.0.0.1"] },
            }),
          };
        }
        if (args[1] === "describe-instance-status") {
          return { stdout: JSON.stringify({ InstanceStatuses: { InstanceStatus: [{ Status: "Running", HealthStatus: "Normal" }] } }) };
        }
        if (args[1] === "describe-disks") {
          return {
            stdout: JSON.stringify({
              Disks: {
                Disk: [
                  {
                    DiskId: "d-1",
                    DiskName: "system",
                    Size: 40,
                    Category: "cloud_essd",
                    Type: "system",
                    Status: "In_use",
                    Device: "/dev/vda",
                  },
                ],
              },
            }),
          };
        }
        return undefined;
      },
    });

    render(<EcsWorkbench runtime={runtime} notify={undefined} t={makeT()} />);
    await screen.findByText("Connected");

    fireEvent.click(screen.getByRole("button", { name: "Load instances" }));
    const name = await screen.findByText("web-01");
    fireEvent.click(name);

    expect(await screen.findByText("Normal")).toBeTruthy();
    expect(screen.getByText("vpc-1")).toBeTruthy();
    expect(screen.getByText("10.0.0.1")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "View disks" }));
    expect(await screen.findByText("d-1")).toBeTruthy();
    expect(screen.getByText("/dev/vda")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filter"), { target: { value: "no-such-instance" } });
    expect(await screen.findByText("No instances match this filter")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Filter"), { target: { value: "47.1.2.3" } });
    expect((await screen.findAllByText("web-01")).length).toBeGreaterThan(0);

    const instanceCall = calls.find((args) => args[1] === "describe-instances");
    expect(instanceCall).toEqual(
      expect.arrayContaining(["ecs", "describe-instances", "--region", "cn-hangzhou", "--biz-region-id", "cn-hangzhou"]),
    );
    const diskCall = calls.find((args) => args[1] === "describe-disks");
    expect(diskCall).toContain("--instance-id");
    expect(diskCall).toContain("i-123");
  });
});
