export interface FontRoleDefinition {
  readonly stack: string;
  readonly fallback: string;
  readonly scripts: readonly string[];
}

export type FontRoleId = "system" | "serif" | "hand" | "mono";

export const FONT_ROLES: Readonly<Record<FontRoleId, FontRoleDefinition>>;
export const DEFAULT_FONT_ROLE: FontRoleId;

export function cssStackFor(role: string): string;
export function fallbackFor(role: string): string;
export function roleForFamily(family: string): FontRoleId;
export function portFontCss(cssText: string): string;
export function listFontRoles(): FontRoleId[];
export function selfTest(): boolean;
