/**
 * 预览脚本构建辅助：把预设目录转成页面内可运行的元数据与控制脚本。
 * 输出只包含纯 JavaScript 字符串，不引用外部资源。
 */

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** 页面使用的预设元数据（去掉关键帧，只保留展示与时间信息）。 */
export function buildPresetManifest(catalogue) {
  return (catalogue?.entries ?? []).map((entry) => ({
    name: entry.name,
    label: entry.label,
    category: entry.category,
    duration: entry.duration,
    fontRole: entry.fontRole ?? "system",
    cues: (entry.cues ?? []).map((cue) => ({ at: cue.at, cue: cue.cue, gain: cue.gain })),
  }));
}

/** 生成内联控制脚本：支持播放/暂停/重播以及按预设名定位。 */
export function buildPreviewRuntime() {
  return `(function () {
  var root = document.querySelector("[data-vt-fx-sheet]");
  if (!root) return;
  function targets() { return root.querySelectorAll("[data-vt-fx-anim]"); }
  function setState(mode) {
    targets().forEach(function (el) {
      el.style.animationPlayState = mode;
    });
    root.setAttribute("data-vt-fx-state", mode);
  }
  root.querySelectorAll("[data-vt-fx-action]").forEach(function (button) {
    button.addEventListener("click", function () {
      var action = button.getAttribute("data-vt-fx-action");
      if (action === "play") setState("running");
      else if (action === "pause") setState("paused");
      else if (action === "restart") {
        targets().forEach(function (el) {
          el.style.animation = "none";
          void el.offsetWidth;
          el.style.animation = "";
        });
        setState("running");
      }
    });
  });
  setState("running");
})();`;
}

export function buildSheetHeadScript() {
  return `window.__VT_FX__ = { ready: true, start: Date.now };`;
}

export function selfTest() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`scripts self-test failed: ${message}`);
  };
  const html = escapeHtml('<a href="x">&\'');
  assert(!html.includes("<a"), "html escaped");
  assert(buildPreviewRuntime().includes("data-vt-fx-action"), "runtime exposes actions");
  assert(buildSheetHeadScript().includes("__VT_FX__"), "head script initialised");
  return true;
}
