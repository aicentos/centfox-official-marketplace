import { USER_AGENT } from "./constants";
import {
  asArray,
  asRecord,
  pickField,
  pickFieldNumber,
  pickFieldString,
  stringList,
  type JsonRecord,
} from "./values";

export interface EcsCommandOptions {
  region: string;
  userAgent?: string;
}

function userAgentOrDefault(userAgent: string | undefined): string {
  return userAgent && userAgent.trim() ? userAgent : USER_AGENT;
}

export interface EcsInstance {
  instanceId: string;
  name: string;
  status: string;
  osType: string;
  instanceType: string;
  cpu: number | null;
  memoryMb: number | null;
  publicIps: string[];
  privateIps: string[];
  eipAddress: string | null;
  securityGroupIds: string[];
  vpcId: string | null;
  vSwitchId: string | null;
  zoneId: string | null;
  chargeType: string | null;
  creationTime: string | null;
}

export interface EcsDisk {
  diskId: string;
  name: string;
  sizeGb: number | null;
  category: string;
  type: string;
  status: string;
  device: string;
  instanceId: string | null;
}

export interface EcsInstanceDetail {
  instanceId: string | null;
  instanceName: string | null;
  hostName: string | null;
  zoneId: string | null;
  instanceType: string | null;
  cpu: number | null;
  memoryMb: number | null;
  osType: string | null;
  osName: string | null;
  chargeType: string | null;
  creationTime: string | null;
  expireTime: string | null;
  networkType: string | null;
  vpcId: string | null;
  vSwitchId: string | null;
  privateIps: string[];
  publicIps: string[];
  securityGroupIds: string[];
  status: string | null;
  healthStatus: string | null;
}

export function buildDescribeInstancesArgs(options: EcsCommandOptions): string[] {
  return [
    "ecs",
    "describe-instances",
    "--region",
    options.region,
    "--biz-region-id",
    options.region,
    "--page-size",
    "50",
    "--page-number",
    "1",
    "--user-agent",
    userAgentOrDefault(options.userAgent),
  ];
}

export function buildDescribeDisksArgs(options: EcsCommandOptions & { instanceId: string }): string[] {
  return [
    "ecs",
    "describe-disks",
    "--region",
    options.region,
    "--biz-region-id",
    options.region,
    "--page-size",
    "100",
    "--instance-id",
    options.instanceId,
    "--user-agent",
    userAgentOrDefault(options.userAgent),
  ];
}

export function buildDescribeInstanceAttributeArgs(options: EcsCommandOptions & { instanceId: string }): string[] {
  return [
    "ecs",
    "describe-instance-attribute",
    "--region",
    options.region,
    "--biz-region-id",
    options.region,
    "--instance-id",
    options.instanceId,
    "--user-agent",
    userAgentOrDefault(options.userAgent),
  ];
}

export function buildDescribeInstanceStatusArgs(options: EcsCommandOptions & { instanceId: string }): string[] {
  return [
    "ecs",
    "describe-instance-status",
    "--region",
    options.region,
    "--biz-region-id",
    options.region,
    "--instance-id",
    options.instanceId,
    "--user-agent",
    userAgentOrDefault(options.userAgent),
  ];
}

function ipList(value: unknown): string[] {
  const envelope = asRecord(value);
  if (!envelope) return stringList(value);
  return stringList(pickField(envelope, ["IpAddress", "IpAddresses"]));
}

function parseInstance(entry: JsonRecord): EcsInstance | null {
  const instanceId = pickFieldString(entry, ["InstanceId", "instanceId"]);
  if (!instanceId) return null;
  const eip = asRecord(pickField(entry, ["EipAddress", "eipAddress"]));
  const vpc = asRecord(pickField(entry, ["VpcAttributes", "vpcAttributes"]));
  const securityGroups = asRecord(pickField(entry, ["SecurityGroupIds", "securityGroupIds"]));
  return {
    instanceId,
    name: pickFieldString(entry, ["InstanceName", "instanceName"]) ?? instanceId,
    status: pickFieldString(entry, ["Status", "status"]) ?? "—",
    osType: pickFieldString(entry, ["OSType", "osType"]) ?? "—",
    instanceType: pickFieldString(entry, ["InstanceType", "instanceType"]) ?? "—",
    cpu: pickFieldNumber(entry, ["Cpu", "CPU", "cpu"]),
    memoryMb: pickFieldNumber(entry, ["Memory", "memory"]),
    publicIps: ipList(pickField(entry, ["PublicIpAddress", "publicIpAddress"])),
    privateIps: ipList(pickField(entry, ["InnerIpAddress", "innerIpAddress", "PrivateIpAddress"])),
    eipAddress: pickFieldString(eip, ["IpAddress", "ipAddress"]),
    securityGroupIds: stringList(pickField(securityGroups, ["SecurityGroupId"]) ?? securityGroups),
    vpcId: pickFieldString(vpc, ["VpcId", "vpcId"]),
    vSwitchId: pickFieldString(vpc, ["VSwitchId", "vSwitchId"]),
    zoneId: pickFieldString(entry, ["ZoneId", "zoneId"]),
    chargeType: pickFieldString(entry, ["InstanceChargeType", "instanceChargeType"]),
    creationTime: pickFieldString(entry, ["CreationTime", "creationTime"]),
  };
}

export function parseEcsInstances(payload: unknown): EcsInstance[] {
  const record = asRecord(payload);
  const instances = pickField(record, ["Instances"]);
  const envelope = asRecord(instances);
  const list = envelope ? pickField(envelope, ["Instance"]) : instances;
  const result: EcsInstance[] = [];
  for (const item of asArray(list)) {
    const entry = asRecord(item);
    if (!entry) continue;
    const parsed = parseInstance(entry);
    if (parsed) result.push(parsed);
  }
  return result;
}

export function parseEcsDisks(payload: unknown): EcsDisk[] {
  const record = asRecord(payload);
  const disksEnvelope = asRecord(pickField(record, ["Disks"]));
  const rawDisks = disksEnvelope ? pickField(disksEnvelope, ["Disk"]) : pickField(record, ["Disks", "Disk"]);
  const disks: EcsDisk[] = [];
  for (const item of asArray(rawDisks)) {
    const entry = asRecord(item);
    if (!entry) continue;
    const diskId = pickFieldString(entry, ["DiskId", "diskId"]);
    if (!diskId) continue;
    disks.push({
      diskId,
      name: pickFieldString(entry, ["DiskName", "diskName"]) ?? "—",
      sizeGb: pickFieldNumber(entry, ["Size", "size"]),
      category: pickFieldString(entry, ["Category", "category"]) ?? "—",
      type: pickFieldString(entry, ["Type", "type"]) ?? "—",
      status: pickFieldString(entry, ["Status", "status"]) ?? "—",
      device: pickFieldString(entry, ["Device", "device"]) ?? "—",
      instanceId: pickFieldString(entry, ["InstanceId", "instanceId"]),
    });
  }
  return disks;
}

export function parseEcsInstanceDetail(attributePayload: unknown, statusPayload: unknown): EcsInstanceDetail {
  const attribute = asRecord(attributePayload) ?? {};
  const vpc = asRecord(pickField(attribute, ["VpcAttributes", "vpcAttributes"]));
  const securityGroups = asRecord(pickField(attribute, ["SecurityGroupIds", "securityGroupIds"]));

  const statusRecord = asRecord(statusPayload);
  const statusEnvelope = asRecord(pickField(statusRecord, ["InstanceStatuses", "instanceStatuses"]));
  const statusList = asArray(
    statusEnvelope ? pickField(statusEnvelope, ["InstanceStatus", "instanceStatus"]) : pickField(statusRecord, ["InstanceStatus"]),
  );
  const statusEntry = asRecord(statusList[0]) ?? statusRecord;

  return {
    instanceId: pickFieldString(attribute, ["InstanceId", "instanceId"]),
    instanceName: pickFieldString(attribute, ["InstanceName", "instanceName"]),
    hostName: pickFieldString(attribute, ["HostName", "hostName"]),
    zoneId: pickFieldString(attribute, ["ZoneId", "zoneId"]),
    instanceType: pickFieldString(attribute, ["InstanceType", "instanceType"]),
    cpu: pickFieldNumber(attribute, ["Cpu", "CPU", "cpu"]),
    memoryMb: pickFieldNumber(attribute, ["Memory", "memory"]),
    osType: pickFieldString(attribute, ["OSType", "osType"]),
    osName: pickFieldString(attribute, ["OsName", "OSName", "osName"]),
    chargeType: pickFieldString(attribute, ["InstanceChargeType", "instanceChargeType"]),
    creationTime: pickFieldString(attribute, ["CreationTime", "creationTime"]),
    expireTime: pickFieldString(attribute, ["ExpiredTime", "expireTime"]),
    networkType: pickFieldString(attribute, ["InstanceNetworkType", "instanceNetworkType"]),
    vpcId: pickFieldString(vpc, ["VpcId", "vpcId"]) ?? pickFieldString(attribute, ["VpcId"]),
    vSwitchId: pickFieldString(vpc, ["VSwitchId", "vSwitchId"]) ?? pickFieldString(attribute, ["VSwitchId"]),
    privateIps: ipList(pickField(attribute, ["InnerIpAddress", "innerIpAddress", "PrivateIpAddress"])),
    publicIps: ipList(pickField(attribute, ["PublicIpAddress", "publicIpAddress"])),
    securityGroupIds: stringList(pickField(securityGroups, ["SecurityGroupId"]) ?? securityGroups),
    status: pickFieldString(statusEntry, ["Status", "status"]),
    healthStatus: pickFieldString(statusEntry, ["HealthStatus", "healthStatus"]),
  };
}
