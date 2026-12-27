import { USER_AGENT } from "./constants";
import { asArray, asRecord, asString, pickField, pickFieldString, scalarText } from "./values";

export interface RamCommandOptions {
  userAgent?: string;
}

function userAgentOrDefault(userAgent: string | undefined): string {
  return userAgent && userAgent.trim() ? userAgent : USER_AGENT;
}

export interface RamIdentity {
  accountId: string | null;
  userId: string | null;
  arn: string | null;
  identityType: string | null;
  principalId: string | null;
  roleId: string | null;
  requestId: string | null;
}

export interface RamPolicy {
  policyName: string;
  policyType: string;
  description: string;
  defaultVersion: string;
}

export function buildGetCallerIdentityArgs(options: RamCommandOptions & { profile?: string | null }): string[] {
  const args = ["sts", "get-caller-identity", "--user-agent", userAgentOrDefault(options.userAgent)];
  if (options.profile && options.profile.trim()) args.push("--profile", options.profile.trim());
  return args;
}

export function buildDecodeDiagnosticMessageArgs(options: RamCommandOptions & { encodedMessage: string }): string[] {
  return [
    "ram",
    "decode-diagnostic-message",
    "--encoded-diagnostic-message",
    options.encodedMessage,
    "--user-agent",
    userAgentOrDefault(options.userAgent),
  ];
}

export function buildListPoliciesForUserArgs(options: RamCommandOptions & { userName: string }): string[] {
  return [
    "ram",
    "list-policies-for-user",
    "--user-name",
    options.userName,
    "--user-agent",
    userAgentOrDefault(options.userAgent),
  ];
}

export function parseCallerIdentity(payload: unknown): RamIdentity {
  const record = asRecord(payload) ?? {};
  const nested = asRecord(pickField(record, ["Identity", "identity"]));
  const source = nested ?? record;
  return {
    accountId: pickFieldString(source, ["AccountId", "accountId"]),
    userId: pickFieldString(source, ["UserId", "userId"]),
    arn: pickFieldString(source, ["Arn", "ARN", "arn"]),
    identityType: pickFieldString(source, ["IdentityType", "identityType"]),
    principalId: pickFieldString(source, ["PrincipalId", "principalId"]),
    roleId: pickFieldString(source, ["RoleId", "roleId"]),
    requestId: pickFieldString(record, ["RequestId", "requestId"]),
  };
}

export function parsePoliciesForUser(payload: unknown): RamPolicy[] {
  const record = asRecord(payload) ?? {};
  const envelope = asRecord(pickField(record, ["Policies", "policies"]));
  const raw = envelope ? pickField(envelope, ["Policy", "policy"]) : pickField(record, ["Policies", "policies", "Items"]);
  const policies: RamPolicy[] = [];
  for (const item of asArray(raw)) {
    const direct = asString(item);
    if (direct) {
      policies.push({ policyName: direct, policyType: "—", description: "—", defaultVersion: "—" });
      continue;
    }
    const entry = asRecord(item);
    if (!entry) continue;
    const policyName = pickFieldString(entry, ["PolicyName", "policyName", "Name"]);
    if (!policyName) continue;
    policies.push({
      policyName,
      policyType: pickFieldString(entry, ["PolicyType", "policyType"]) ?? "—",
      description: pickFieldString(entry, ["Description", "description"]) ?? "—",
      defaultVersion: pickFieldString(entry, ["DefaultVersion", "defaultVersion"]) ?? "—",
    });
  }
  return policies;
}

/** Pretty-prints the decoded diagnostic payload for the JSON viewer. */
export function formatDecodedDiagnostic(payload: unknown): string {
  if (typeof payload === "string") {
    const trimmed = payload.trim();
    if (!trimmed) return "";
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return payload;
    }
  }
  if (payload === null || payload === undefined) return "";
  try {
    return JSON.stringify(payload, null, 2);
  } catch {
    return scalarText(payload);
  }
}
