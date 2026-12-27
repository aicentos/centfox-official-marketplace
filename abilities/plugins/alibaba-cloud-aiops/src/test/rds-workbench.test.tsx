// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RdsWorkbench } from "../features/rds/components/rds-workbench";
import { createTestRuntime, makeT } from "./test-support";

afterEach(cleanup);

describe("RdsWorkbench", () => {
  it("loads instances and shows parsed attribute details", async () => {
    const { runtime, calls } = createTestRuntime({
      onCommand: (args) => {
        if (args[1] === "describe-db-instances") {
          return {
            stdout: JSON.stringify({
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
                  },
                ],
              },
            }),
          };
        }
        if (args[1] === "describe-db-instance-attribute") {
          return {
            stdout: JSON.stringify({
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
                },
              ],
            }),
          };
        }
        return undefined;
      },
    });

    render(<RdsWorkbench runtime={runtime} notify={undefined} t={makeT()} />);
    await screen.findByText("Connected");

    fireEvent.click(screen.getByRole("button", { name: "Load instances" }));
    const row = await screen.findByText("prod-mysql");
    expect(screen.getByText("rds.mysql.c1.large")).toBeTruthy();
    fireEvent.click(row);

    expect(await screen.findByText("2000")).toBeTruthy();
    expect(screen.getByText("10000")).toBeTruthy();
    expect(screen.getByText("HighAvailability")).toBeTruthy();
    expect(screen.getByText("5.7.0")).toBeTruthy();

    const attributeCall = calls.find((args) => args[1] === "describe-db-instance-attribute");
    expect(attributeCall).toEqual(
      expect.arrayContaining(["rds", "describe-db-instance-attribute", "--region", "cn-hangzhou", "--db-instance-id", "rm-1"]),
    );
  });
});
