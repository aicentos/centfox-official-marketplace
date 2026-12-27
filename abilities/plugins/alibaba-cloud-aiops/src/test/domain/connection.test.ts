import { describe, expect, it } from "vitest";
import { parseConfigureList, pickActiveProfile } from "../../domain/connection";

describe("parseConfigureList", () => {
  it("parses profile, region and validity while dropping credential cells", () => {
    const output = [
      "      Profile            | Credential         | Valid   | Region           | Language",
      "      -------------------|--------------------|---------|------------------|---------",
      "      default *          | AK:LTAI5tAbCdEfGh  | Valid   | cn-hangzhou      | en",
      "      staging            | AK:LTAI5tXyZz1234  | Invalid | cn-beijing       | zh",
    ].join("\n");
    const parsed = parseConfigureList(output);
    expect(parsed.profiles).toEqual([
      { profile: "default", region: "cn-hangzhou", valid: true, current: true },
      { profile: "staging", region: "cn-beijing", valid: false, current: false },
    ]);
    expect(JSON.stringify(parsed)).not.toContain("LTAI");
    expect(JSON.stringify(parsed)).not.toContain("AK:");
    expect(pickActiveProfile(parsed.profiles)?.profile).toBe("default");
  });

  it("supports header without pipes and missing region", () => {
    const output = ["Profile    Credential    Valid    Region", "default    AK:xxx        Valid    cn-shanghai"].join("\n");
    const parsed = parseConfigureList(output);
    expect(parsed.profiles[0]).toEqual({ profile: "default", region: "cn-shanghai", valid: true, current: false });
  });

  it("returns no profiles for empty or unconfigured output", () => {
    expect(parseConfigureList("").profiles).toEqual([]);
    expect(parseConfigureList("Profile | Credential | Valid | Region\n----|----|----|----").profiles).toEqual([]);
  });

  it("selects the current profile and never falls back to another valid profile", () => {
    const profiles = [
      { profile: "broken", region: null, valid: false, current: true },
      { profile: "work", region: "cn-shenzhen", valid: true, current: false },
    ];
    expect(pickActiveProfile(profiles)).toMatchObject({ profile: "broken", valid: false });
    expect(
      pickActiveProfile([
        { profile: "broken", region: null, valid: false, current: false },
        { profile: "work", region: "cn-shenzhen", valid: true, current: true },
      ])?.profile,
    ).toBe("work");
    // Several profiles without a `*` marker: the CLI's active profile is unknown.
    expect(
      pickActiveProfile([
        { profile: "a", region: "cn-hangzhou", valid: true, current: false },
        { profile: "b", region: "cn-beijing", valid: true, current: false },
      ]),
    ).toBeNull();
  });
});
