import { describe, expect, it } from "vitest";
import { USER_AGENT } from "../../domain/constants";
import {
  buildDescribeDisksArgs,
  buildDescribeInstanceAttributeArgs,
  buildDescribeInstanceStatusArgs,
  buildDescribeInstancesArgs,
  parseEcsDisks,
  parseEcsInstanceDetail,
  parseEcsInstances,
} from "../../domain/ecs";

describe("ECS command builders", () => {
  it("uses region as biz-region-id and includes UA", () => {
    expect(buildDescribeInstancesArgs({ region: "cn-hangzhou" })).toEqual([
      "ecs",
      "describe-instances",
      "--region",
      "cn-hangzhou",
      "--biz-region-id",
      "cn-hangzhou",
      "--page-size",
      "50",
      "--page-number",
      "1",
      "--user-agent",
      USER_AGENT,
    ]);
    expect(buildDescribeDisksArgs({ region: "cn-hangzhou", instanceId: "i-1" })).toEqual([
      "ecs",
      "describe-disks",
      "--region",
      "cn-hangzhou",
      "--biz-region-id",
      "cn-hangzhou",
      "--page-size",
      "100",
      "--instance-id",
      "i-1",
      "--user-agent",
      USER_AGENT,
    ]);
    expect(buildDescribeInstanceAttributeArgs({ region: "cn-hangzhou", instanceId: "i-1" })).toEqual([
      "ecs",
      "describe-instance-attribute",
      "--region",
      "cn-hangzhou",
      "--biz-region-id",
      "cn-hangzhou",
      "--instance-id",
      "i-1",
      "--user-agent",
      USER_AGENT,
    ]);
    expect(buildDescribeInstanceStatusArgs({ region: "cn-shanghai", instanceId: "i-2" })).toContain("describe-instance-status");
  });
});

describe("ECS parsers", () => {
  it("parses instances with network and security groups", () => {
    const [instance] = parseEcsInstances({
      Instances: {
        Instance: [
          {
            InstanceId: "i-123",
            InstanceName: "web-01",
            Status: "Running",
            OSType: "linux",
            InstanceType: "ecs.g7.large",
            Cpu: 2,
            Memory: 8192,
            PublicIpAddress: { IpAddress: ["47.1.2.3"] },
            InnerIpAddress: { IpAddress: ["10.0.0.1"] },
            EipAddress: { IpAddress: "47.9.9.9" },
            SecurityGroupIds: { SecurityGroupId: ["sg-1", "sg-2"] },
            VpcAttributes: { VpcId: "vpc-1", VSwitchId: "vsw-1" },
          },
        ],
      },
    });
    expect(instance).toMatchObject({
      instanceId: "i-123",
      name: "web-01",
      status: "Running",
      osType: "linux",
      instanceType: "ecs.g7.large",
      cpu: 2,
      memoryMb: 8192,
      publicIps: ["47.1.2.3"],
      privateIps: ["10.0.0.1"],
      eipAddress: "47.9.9.9",
      securityGroupIds: ["sg-1", "sg-2"],
      vpcId: "vpc-1",
      vSwitchId: "vsw-1",
    });
    expect(parseEcsInstances({})).toEqual([]);
  });

  it("parses disks", () => {
    expect(
      parseEcsDisks({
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
              InstanceId: "i-123",
            },
          ],
        },
      }),
    ).toEqual([
      {
        diskId: "d-1",
        name: "system",
        sizeGb: 40,
        category: "cloud_essd",
        type: "system",
        status: "In_use",
        device: "/dev/vda",
        instanceId: "i-123",
      },
    ]);
  });

  it("combines attribute and status payloads into an instance detail", () => {
    const detail = parseEcsInstanceDetail(
      {
        InstanceId: "i-123",
        InstanceName: "web-01",
        HostName: "web-01.local",
        ZoneId: "cn-hangzhou-h",
        InstanceType: "ecs.g7.large",
        Cpu: 2,
        Memory: 8192,
        OSType: "linux",
        OsName: "Alibaba Cloud Linux 3",
        InstanceChargeType: "PostPaid",
        CreationTime: "2026-01-01T00:00Z",
        ExpiredTime: "2027-01-01T00:00Z",
        InstanceNetworkType: "vpc",
        VpcAttributes: { VpcId: "vpc-1", VSwitchId: "vsw-1" },
        InnerIpAddress: { IpAddress: ["10.0.0.1"] },
        PublicIpAddress: { IpAddress: ["47.1.2.3"] },
        SecurityGroupIds: { SecurityGroupId: ["sg-1"] },
      },
      { InstanceStatuses: { InstanceStatus: [{ Status: "Running", HealthStatus: "Normal" }] } },
    );
    expect(detail).toMatchObject({
      instanceId: "i-123",
      hostName: "web-01.local",
      osName: "Alibaba Cloud Linux 3",
      vpcId: "vpc-1",
      vSwitchId: "vsw-1",
      privateIps: ["10.0.0.1"],
      publicIps: ["47.1.2.3"],
      securityGroupIds: ["sg-1"],
      status: "Running",
      healthStatus: "Normal",
    });
  });
});
