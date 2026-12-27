import { describe, expect, it } from "vitest";
import { USER_AGENT } from "../../domain/constants";
import {
  buildDescribeDbInstanceAttributeArgs,
  buildDescribeDbInstancesArgs,
  parseRdsInstanceAttribute,
  parseRdsInstances,
} from "../../domain/rds";

describe("RDS command builders", () => {
  it("builds list and attribute commands", () => {
    expect(buildDescribeDbInstancesArgs({ region: "cn-hangzhou" })).toEqual([
      "rds",
      "describe-db-instances",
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
    expect(buildDescribeDbInstanceAttributeArgs({ region: "cn-hangzhou", dbInstanceId: "rm-1" })).toEqual([
      "rds",
      "describe-db-instance-attribute",
      "--region",
      "cn-hangzhou",
      "--db-instance-id",
      "rm-1",
      "--user-agent",
      USER_AGENT,
    ]);
  });
});

describe("RDS parsers", () => {
  it("parses instance list rows", () => {
    const instances = parseRdsInstances({
      Instances: {
        DBInstance: [
          {
            DBInstanceId: "rm-1",
            DBInstanceDescription: "prod-mysql",
            Engine: "MySQL",
            EngineVersion: "8.0",
            DBInstanceClass: "rds.mysql.c1.large",
            DBInstanceStatus: "Running",
            DBInstanceStorage: 100,
            RegionId: "cn-hangzhou",
            PayType: "Prepaid",
            ExpireTime: "2027-01-01T00:00Z",
            VpcId: "vpc-1",
          },
        ],
      },
    });
    expect(instances).toEqual([
      {
        dbInstanceId: "rm-1",
        description: "prod-mysql",
        engine: "MySQL",
        engineVersion: "8.0",
        dbInstanceClass: "rds.mysql.c1.large",
        status: "Running",
        storageGb: 100,
        regionId: "cn-hangzhou",
        payType: "Prepaid",
        expireTime: "2027-01-01T00:00Z",
        vpcId: "vpc-1",
      },
    ]);
    expect(parseRdsInstances({})).toEqual([]);
  });

  it("parses attribute payloads and leaves missing fields null", () => {
    const attribute = parseRdsInstanceAttribute({
      Items: [
        {
          DBInstanceId: "rm-1",
          Engine: "MySQL",
          EngineVersion: "8.0",
          Category: "HighAvailability",
          MaxConnections: 2000,
          MaxIOPS: 10000,
          MaxIOMBPS: 1000,
          CurrentKernelVersion: "5.7.0",
          ExpireTime: "2027-01-01T00:00Z",
          PayType: "Prepaid",
          SecurityIPList: "10.0.0.0/24",
        },
      ],
    });
    expect(attribute).toMatchObject({
      dbInstanceId: "rm-1",
      category: "HighAvailability",
      maxConnections: 2000,
      maxIops: 10000,
      maxIomBps: 1000,
      currentKernelVersion: "5.7.0",
      securityIPList: "10.0.0.0/24",
      lockMode: null,
    });
    expect(parseRdsInstanceAttribute({}).maxConnections).toBeNull();
  });
});
