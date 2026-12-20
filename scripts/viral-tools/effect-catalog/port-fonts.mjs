/**
 * 字体角色到 CSS 字体栈的映射工具。
 * 角色与图文画布编辑器的字体下拉保持一致；额外提供常见字体族到角色的别名解析。
 */

export const FONT_ROLES = Object.freeze({
  system: Object.freeze({
    stack: "'PingFang SC','Microsoft YaHei',system-ui,sans-serif",
    fallback: "sans-serif",
    scripts: Object.freeze(["Hans", "Latn"]),
  }),
  serif: Object.freeze({
    stack: "Georgia,'Songti SC','Noto Serif SC',serif",
    fallback: "serif",
    scripts: Object.freeze(["Hans", "Latn"]),
  }),
  hand: Object.freeze({
    stack: "'Kaiti SC','STKaiti',cursive",
    fallback: "cursive",
    scripts: Object.freeze(["Hans", "Latn"]),
  }),
  mono: Object.freeze({
    stack: "ui-monospace,Menlo,monospace",
    fallback: "monospace",
    scripts: Object.freeze(["Latn"]),
  }),
});

export const DEFAULT_FONT_ROLE = "system";

const FAMILY_ALIASES = Object.freeze({
  system: "system",
  sans: "system",
  "sans-serif": "system",
  "pingfang sc": "system",
  "microsoft yahei": "system",
  "noto sans sc": "system",
  inter: "system",
  serif: "serif",
  songti: "serif",
  "songti sc": "serif",
  "noto serif sc": "serif",
  georgia: "serif",
  hand: "hand",
  kaiti: "hand",
  "kaiti sc": "hand",
  stkaiti: "hand",
  cursive: "hand",
  mono: "mono",
  monospace: "mono",
  "ui-monospace": "mono",
  menlo: "mono",
});

/** 返回角色对应的 CSS 字体栈；未知角色回退到 system。 */
export function cssStackFor(role) {
  const key = String(role ?? "").trim().toLowerCase();
  return (FONT_ROLES[key] ?? FONT_ROLES[DEFAULT_FONT_ROLE]).stack;
}

export function fallbackFor(role) {
  const key = String(role ?? "").trim().toLowerCase();
  return (FONT_ROLES[key] ?? FONT_ROLES[DEFAULT_FONT_ROLE]).fallback;
}

/** 解析一个字体族名称（或完整字体栈）对应的角色 id。 */
export function roleForFamily(family) {
  const first = String(family ?? "")
    .split(",")[0]
    .trim()
    .replace(/^["']|["']$/g, "")
    .toLowerCase();
  if (FAMILY_ALIASES[first]) return FAMILY_ALIASES[first];
  for (const [key, role] of Object.entries(FAMILY_ALIASES)) {
    if (first.includes(key)) return role;
  }
  return DEFAULT_FONT_ROLE;
}

/** 把一段 CSS 中所有 font-family 声明里的字体族名转换为其角色栈（保留 !important 等尾部修饰）。 */
export function portFontCss(cssText) {
  return String(cssText ?? "").replace(
    /(font-family\s*:\s*)([^;!}]+)(\s*!important)?/gi,
    (match, prefix, families, suffix = "") => `${prefix}${cssStackFor(roleForFamily(families))}${suffix}`,
  );
}

/** 列出所有可用角色。 */
export function listFontRoles() {
  return Object.keys(FONT_ROLES);
}

export function selfTest() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`port-fonts self-test failed: ${message}`);
  };
  assert(cssStackFor("serif").includes("Songti SC"), "serif stack resolved");
  assert(cssStackFor("unknown-role") === FONT_ROLES.system.stack, "unknown role falls back to system");
  assert(roleForFamily("'Kaiti SC', cursive") === "hand", "family resolves to hand");
  assert(roleForFamily("JetBrains Mono") === "mono", "unknown family defaults to system");
  assert(portFontCss("p { font-family: Georgia, serif; }").includes("Songti SC"), "css ported to role stack");
  assert(fallbackFor("mono") === "monospace", "fallback resolved");
  return true;
}
