import { describe, expect, it } from "vitest";
import { USER_AGENT } from "../../domain/constants";
import {
  buildExecuteScriptArgs,
  buildGetActiveTenantArgs,
  buildSearchDatabaseArgs,
  parseActiveTenant,
  parseExecuteScriptResult,
  parseSearchDatabases,
  validateReadOnlySql,
} from "../../domain/dms";

describe("DMS command builders", () => {
  it("builds tenant, search and execute-script commands with UA and timeouts", () => {
    expect(buildGetActiveTenantArgs({ region: "cn-hangzhou" })).toEqual([
      "dms-enterprise",
      "get-user-active-tenant",
      "--region",
      "cn-hangzhou",
      "--user-agent",
      USER_AGENT,
      "--read-timeout",
      "10",
      "--connect-timeout",
      "10",
    ]);
    expect(buildSearchDatabaseArgs({ tid: "123", searchKey: "orders", region: "cn-beijing" })).toEqual([
      "dms-enterprise",
      "search-database",
      "--tid",
      "123",
      "--search-key",
      "orders",
      "--region",
      "cn-beijing",
      "--user-agent",
      USER_AGENT,
      "--read-timeout",
      "10",
      "--connect-timeout",
      "10",
    ]);
    expect(buildExecuteScriptArgs({ tid: "123", dbId: "42", script: "SHOW TABLES", region: "cn-hangzhou" })).toEqual([
      "dms-enterprise",
      "execute-script",
      "--tid",
      "123",
      "--db-id",
      "42",
      "--script",
      "SHOW TABLES",
      "--logic",
      "false",
      "--region",
      "cn-hangzhou",
      "--user-agent",
      USER_AGENT,
      "--read-timeout",
      "30",
      "--connect-timeout",
      "10",
    ]);
  });
});

describe("DMS response parsers", () => {
  it("reads the active tenant id and reports API errors", () => {
    expect(parseActiveTenant({ Success: true, Tenant: { Tid: 987654 } })).toEqual({ tid: "987654", errorMessage: null });
    expect(parseActiveTenant({ Success: false, ErrorMessage: "No permission" })).toEqual({
      tid: null,
      errorMessage: "No permission",
    });
    expect(parseActiveTenant({ Success: true, Tenant: {} }).tid).toBeNull();
  });

  it("parses database search results", () => {
    const parsed = parseSearchDatabases({
      Success: true,
      SearchDatabaseList: {
        SearchDatabase: [
          { DatabaseId: 101, SchemaName: "orders", DbType: "MySQL", Host: "rm-1.mysql.rds.aliyuncs.com", Port: 3306 },
          { DatabaseId: 102, SchemaName: "users", DbType: "PostgreSQL", Host: "pg-1", Port: "5432" },
        ],
      },
    });
    expect(parsed.errorMessage).toBeNull();
    expect(parsed.databases).toEqual([
      { databaseId: "101", schemaName: "orders", dbType: "MySQL", host: "rm-1.mysql.rds.aliyuncs.com", port: "3306" },
      { databaseId: "102", schemaName: "users", dbType: "PostgreSQL", host: "pg-1", port: "5432" },
    ]);
    expect(parseSearchDatabases({ Success: false, ErrorMessage: "denied" }).errorMessage).toBe("denied");
  });

  it("parses RowValue rows and plain object rows", () => {
    const rowValueResult = parseExecuteScriptResult({
      Success: true,
      Results: {
        Results: [
          {
            Success: true,
            Message: "",
            RowCount: 2,
            ColumnNames: ["id", "name"],
            Rows: { Row: [{ RowValue: ["1", "Alice"] }, { RowValue: [2, "Bob"] }] },
          },
        ],
      },
    });
    expect(rowValueResult.success).toBe(true);
    expect(rowValueResult.results[0]).toMatchObject({
      success: true,
      columns: ["id", "name"],
      rows: [
        ["1", "Alice"],
        ["2", "Bob"],
      ],
      rowCount: 2,
    });

    const objectRows = parseExecuteScriptResult({
      Success: true,
      Results: { Results: [{ Success: true, ColumnNames: ["id", "name"], Rows: [{ id: 7, name: "Carol" }] }] },
    });
    expect(objectRows.results[0].rows).toEqual([["7", "Carol"]]);
  });

  it("reports a failed execute-script payload", () => {
    const parsed = parseExecuteScriptResult({ Success: false, ErrorMessage: "SQL syntax error" });
    expect(parsed).toEqual({ success: false, errorMessage: "SQL syntax error", results: [] });
  });
});

describe("read-only SQL validation", () => {
  it.each([
    "SELECT * FROM orders LIMIT 10",
    "select id, name from users;",
    "SHOW TABLES",
    "show create table orders",
    "DESC orders",
    "DESCRIBE orders",
    "EXPLAIN SELECT * FROM orders",
    "WITH recent AS (SELECT * FROM orders) SELECT * FROM recent",
    "SELECT 'delete from x' AS note",
    "-- comment\nSELECT 1",
    "/* block */ SELECT 1",
  ])("accepts %s", (sql) => {
    expect(validateReadOnlySql(sql)).toEqual({ ok: true });
  });

  it.each([
    ["", "empty"],
    ["   ", "empty"],
    ["DROP TABLE orders", "not-read-only"],
    ["UPDATE orders SET status = 'x'", "not-read-only"],
    ["INSERT INTO orders VALUES (1)", "not-read-only"],
    ["DELETE FROM orders", "not-read-only"],
    ["SELECT 1; DROP TABLE orders", "multiple-statements"],
    ["WITH x AS (SELECT 1) DELETE FROM orders", "forbidden-keyword"],
    ["EXPLAIN ANALYZE DELETE FROM orders", "forbidden-keyword"],
    ["SELECT * INTO OUTFILE '/tmp/x' FROM orders", "forbidden-keyword"],
    ["SELECT * FROM orders FOR UPDATE", "forbidden-keyword"],
  ])("rejects %s (%s)", (sql, reason) => {
    const result = validateReadOnlySql(sql);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe(reason);
  });
});
