/**
 * 离线预览页的内联脚本片段：首屏标记初始化、页脚收尾与无脚本降级。
 * 所有片段均为确定性字符串，可直接拼进导出的 HTML 页面。
 */

export const INLINE_HEAD_SCRIPT = [
  "window.__VT_FX__ = window.__VT_FX__ || {};",
  "window.__VT_FX__.ready = true;",
  "document.documentElement.setAttribute('data-vt-fx-preview', 'on');",
].join("\n");

export const INLINE_FOOTER_SCRIPT = [
  "(function () {",
  "  var sheet = document.querySelector('[data-vt-fx-sheet]');",
  "  if (!sheet) return;",
  "  sheet.setAttribute('data-vt-fx-mounted', 'true');",
  "})();",
].join("\n");

export const INLINE_NOSCRIPT_NOTE = "<noscript>当前预览需要 JavaScript 才能切换播放状态；静态画面与预设列表仍然可见。</noscript>";

export function buildPageScripts() {
  return {
    head: INLINE_HEAD_SCRIPT,
    footer: INLINE_FOOTER_SCRIPT,
    noscript: INLINE_NOSCRIPT_NOTE,
  };
}

export function selfTest() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`page-scripts self-test failed: ${message}`);
  };
  const scripts = buildPageScripts();
  assert(scripts.head.includes("__VT_FX__"), "head marker present");
  assert(scripts.footer.includes("data-vt-fx-mounted"), "footer marker present");
  assert(scripts.noscript.startsWith("<noscript>"), "noscript note present");
  return true;
}
