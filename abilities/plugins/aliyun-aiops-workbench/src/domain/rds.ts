import { USER_AGENT } from "./constants";
import { asArray, asRecord, pickField, pickFieldNumber, pickFieldString } from "./values";

export interface RdsCommandOptions {
  region: string;
  userAgent?: string;
}

function userAgentOrDefault(userAgent: string | undefined): string {
  return userAgent && userAgent.trim() ? userAgent : USER_AGENT;
}

export interface RdsInstance {
  dbInstanceId: string;
  description: string;
  engine: string;
  engineVersion: string | null;
  dbInstanceClass: string;
  status: string;
  storageGb: number | null;
  regionId: string;
  payType: string;
  expireTime: string;
  vpcId: string | null;
}

export interface RdsInstanceAttribute {
  dbInstanceId: string | null;
  description: string | null;
  engine: string | null;
  engineVersion: string | null;
  category: string | null;
  dbInstanceClass: string | null;
  storage: number | null;
  maxConnections: number | null;
  maxIops: number | null;
  maxIomBps: number | null;
  currentKernelVersion: string | null;
  expireTime: string | null;
  payType: string | null;
  zoneId: string | null;
  vpcId: string | null;
  lockMode: string | null;
  securityIPList: string | null;
}

export function buildDescribeDbInstancesArgs(options: RdsCommandOptions): string[] {
  return [
    "rds",
    "describe-db-instances",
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

export function buildDescribeDbInstanceAttributeArgs(options: RdsCommandOptions & { dbInstanceId: string }): string[] {
  return [
    "rds",
    "describe-db-instance-attribute",
    "--region",
    options.region,
    "--db-instance-id",
    options.dbInstanceId,
    "--user-agent",
    userAgentOrDefault(options.userAgent),
  ];
}

export function parseRdsInstances(payload: unknown): RdsInstance[] {
  const record = asRecord(payload);
  const envelope = asRecord(pickField(record, ["Instances", "instances"]));
  const raw = envelope ? pickField(envelope, ["DBInstance", "dbInstance"]) : pickField(record, ["DBInstance", "Items"]);
  const instances: RdsInstance[] = [];
  for (const item of asArray(raw)) {
    const entry = asRecord(item);
    if (!entry) continue;
    const dbInstanceId = pickFieldString(entry, ["DBInstanceId", "dbInstanceId"]);
    if (!dbInstanceId) continue;
    const description = pickFieldString(entry, ["DBInstanceDescription", "dbInstanceDescription"]) ?? dbInstanceId;
    instances.push({
      dbInstanceId,
      description,
      engine: pickFieldString(entry, ["Engine", "engine"]) ?? "—",
      engineVersion: pickFieldString(entry, ["EngineVersion", "engineVersion"]),
      dbInstanceClass: pickFieldString(entry, ["DBInstanceClass", "dbInstanceClass"]) ?? "—",
      status: pickFieldString(entry, ["DBInstanceStatus", "dbInstanceStatus"]) ?? "—",
      storageGb: pickFieldNumber(entry, ["DBInstanceStorage", "dbInstanceStorage"]),
      regionId: pickFieldString(entry, ["RegionId", "regionId"]) ?? "—",
      payType: pickFieldString(entry, ["PayType", "payType"]) ?? "—",
      expireTime: pickFieldString(entry, ["ExpireTime", "expireTime"]) ?? "—",
      vpcId: pickFieldString(entry, ["VpcId", "vpcId"]),
    });
  }
  return instances;
}

export function parseRdsInstanceAttribute(payload: unknown): RdsInstanceAttribute {
  const record = asRecord(payload) ?? {};
  const items = pickField(record, ["Items", "items"]);
  const list = asArray(items);
  const attributes =
    asRecord(list[0]) ??
    asRecord(pickField(asRecord(items), ["DBInstanceAttribute", "dbInstanceAttribute"])) ??
    asRecord(pickField(record, ["DBInstanceAttribute", "dbInstanceAttribute"])) ??
    record;
  return {
    dbInstanceId: pickFieldString(attributes, ["DBInstanceId", "dbInstanceId"]),
    description: pickFieldString(attributes, ["DBInstanceDescription", "dbInstanceDescription"]),
    engine: pickFieldString(attributes, ["Engine", "engine"]),
    engineVersion: pickFieldString(attributes, ["EngineVersion", "engineVersion"]),
    category: pickFieldString(attributes, ["Category", "category"]),
    dbInstanceClass: pickFieldString(attributes, ["DBInstanceClass", "dbInstanceClass"]),
    storage: pickFieldNumber(attributes, ["DBInstanceStorage", "dbInstanceStorage"]),
    maxConnections: pickFieldNumber(attributes, ["MaxConnections", "maxConnections"]),
    maxIops: pickFieldNumber(attributes, ["MaxIOPS", "maxIops", "MaxIops"]),
    maxIomBps: pickFieldNumber(attributes, ["MaxIOMBPS", "maxIomBps", "MaxIombps"]),
    currentKernelVersion: pickFieldString(attributes, ["CurrentKernelVersion", "currentKernelVersion"]),
    expireTime: pickFieldString(attributes, ["ExpireTime", "expireTime"]),
    payType: pickFieldString(attributes, ["PayType", "payType"]),
    zoneId: pickFieldString(attributes, ["ZoneId", "zoneId"]),
    vpcId: pickFieldString(attributes, ["VpcId", "vpcId"]),
    lockMode: pickFieldString(attributes, ["LockMode", "lockMode"]),
    securityIPList: pickFieldString(attributes, ["SecurityIPList", "securityIPList"]),
  };
}
