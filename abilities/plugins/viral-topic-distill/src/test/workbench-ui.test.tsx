import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type React from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@astravia-org/plugin-sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@astravia-org/plugin-sdk")>();
  return { ...actual, ModelPicker: () => <div data-testid="model-picker" /> };
});
import { ViralWorkbench } from "../features/workbench/components/viral-workbench";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps } from "./fake-deps";

afterEach(cleanup);

async function setup() {
  const fake = createFakeDeps();
  const store = new WorkbenchStore(fake.deps);
  await store.load();
  const view = render(<ViralWorkbench store={store} />);
  return { store, fake, container: view.container };
}

describe("Viral Topic Workbench UI", () => {
  it("renders the topic workbench intro and loads the bundled sample", async () => {
    await setup();
    expect(screen.getByText("爆款选题")).toBeTruthy();
    expect(screen.getByText(/今天该做什么选题/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /看完整示例/ }));
    await waitFor(() => expect(screen.getByText("示例：AI 视频赛道")).toBeTruthy());
    expect(screen.getByText("示例数据")).toBeTruthy();
    expect(screen.getByRole("tab", { name: /选题 10/ })).toBeTruthy();
  });

  it("switches to the Popost template library and searches templates", async () => {
    const { store } = await setup();
    store.loadDemo();
    await userEvent.click(await screen.findByRole("tab", { name: /模板库/ }));
    expect(screen.getByText(/个模板 · 来自 Popost 模板库/)).toBeTruthy();
    const input = screen.getByLabelText("搜索模板");
    await userEvent.type(input, "对比");
    await waitFor(() => expect(screen.getAllByText(/比较 · 同口径并列/).length).toBeGreaterThan(0));
    await userEvent.click(screen.getAllByRole("button", { name: /用这个模板/ })[0]!);
    expect(screen.getByRole("tab", { name: "复刻" }).getAttribute("aria-selected")).toBe("true");
  });

  it("home button resets data, favorites panel and open overlays", async () => {
    const { store } = await setup();
    store.loadDemo();
    store.setFavoritesOpen(true);
    await userEvent.click(screen.getByRole("button", { name: /历史记录/ }));
    expect(await screen.findByRole("dialog", { name: "历史记录" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /首页/ }));
    expect(store.getState().topics).toHaveLength(0);
    expect(store.getState().demo).toBe(false);
    expect(store.getState().activeTab).toBe("T");
    expect(store.getState().favoritesOpen).toBe(false);
    expect(screen.queryByRole("dialog", { name: "历史记录" })).toBeNull();
    expect(screen.getByText("今天该做什么选题？")).toBeTruthy();
  });

  it("opens favorites from the topbar even on an empty workbench", async () => {
    await setup();
    await userEvent.click(screen.getByRole("button", { name: /收藏/ }));
    expect(await screen.findByText(/我的选题收藏/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /使用教程/ })).toBeTruthy();
  });

  it("renders the tutorial dialog in a scoped body portal so host chrome cannot mix into it", async () => {
    const { container } = await setup();
    await userEvent.click(screen.getByRole("button", { name: /使用教程/ }));
    const dialog = await screen.findByRole("dialog", { name: "使用教程" });
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
    const scopeRoot = dialog.closest("[data-astravia-plugin-root]");
    expect(scopeRoot).toBeTruthy();
    expect(scopeRoot?.querySelector(".vt-root")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "关闭使用教程" }));
  });

  it("opens the full template guide in a modal dialog instead of inline", async () => {
    const { store } = await setup();
    store.loadDemo();
    await userEvent.click(await screen.findByRole("tab", { name: /模板库/ }));
    const guideButtons = await screen.findAllByRole("button", { name: "查看完整模板规范" });
    await userEvent.click(guideButtons[0]!);
    const dialog = await screen.findByRole("dialog", { name: /模板规范/ });
    expect(dialog.querySelector("pre")?.textContent?.length).toBeGreaterThan(20);
    await userEvent.click(screen.getByRole("button", { name: "关闭模板规范" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /模板规范/ })).toBeNull());
  });

  it("loads the demo from the sidebar button and shows toast feedback", async () => {
    const { store } = await setup();
    await userEvent.click(screen.getByRole("button", { name: "更多操作" }));
    await userEvent.click(screen.getByRole("button", { name: /看示例数据/ }));
    await waitFor(() => expect(store.getState().demo).toBe(true));
    expect(store.getState().topics).toHaveLength(10);
  });

  it("selects the whole page when blank canvas is clicked and shows page AI editor", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.createCarouselFromTopic(0, false);
    const page = await waitFor(() => {
      const el = document.querySelector("[data-carousel-page]");
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    fireEvent.pointerDown(page);
    await waitFor(() => expect(screen.getByText(/已选中整页/)).toBeTruthy());
    expect(screen.getByText(/正在修改整页/)).toBeTruthy();
    expect(page.parentElement?.className).toContain("vt-page-selected");
    expect(page.parentElement?.getAttribute("data-selected")).toBe("true");
    expect(screen.getByRole("button", { name: "新增页面" })).toBeTruthy();
    const more = screen.getByRole("button", { name: "更多页面操作" });
    await userEvent.click(more);
    expect(screen.getByRole("menuitem", { name: "删除当前页" })).toBeTruthy();
  });

  it("shows the quick toolbar with eight resize handles and live edits when a text block is selected", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.createCarouselFromTopic(0, false);
    const block = await waitFor(() => {
      const el = Array.from(document.querySelectorAll<HTMLElement>("[data-block-id]")).find((node) => node.style.fontSize !== "");
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.pointerDown(block, { clientX: 10, clientY: 10 });
    fireEvent.pointerUp(block);
    const toolbar = await screen.findByRole("toolbar", { name: "选中元素快捷操作" });
    expect(toolbar).toBeTruthy();
    expect(block.querySelectorAll("[data-resize-dir]")).toHaveLength(8);
    const sizeBefore = block.style.fontSize;
    fireEvent.click(within(toolbar).getByRole("button", { name: "增大字号" }));
    await waitFor(() => expect(block.style.fontSize).not.toBe(sizeBefore));
    expect(screen.queryByText(/正在修改整页/)).toBeNull();
    const weightBefore = block.style.fontWeight;
    fireEvent.click(within(toolbar).getByRole("button", { name: "加粗" }));
    await waitFor(() => expect(block.style.fontWeight).not.toBe(weightBefore));
  });

  it("opens the tutorial dialog and renders text/image/video model fields as unified cards with inline refresh", async () => {
    await setup();
    await userEvent.click(screen.getByRole("button", { name: /使用教程/ }));
    expect(await screen.findByRole("dialog", { name: "使用教程" })).toBeTruthy();
    expect(screen.getByText(/使用教程与完整创作流程/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "关闭使用教程" }));
    await userEvent.click(screen.getByRole("button", { name: /模型/ }));
    const modelDialog = await screen.findByRole("dialog", { name: "宿主模型设置" });
    expect(modelDialog.querySelectorAll(".vt-model-row").length).toBe(3);
    expect(screen.getByRole("button", { name: "重新获取宿主模型" })).toBeTruthy();
    expect(modelDialog.textContent).toContain("图片模型");
    expect(modelDialog.textContent).toContain("视频模型");
  });

  it("opens the image/video model list in a portal with the same option-list style", async () => {
    await setup();
    await userEvent.click(screen.getByRole("button", { name: /模型/ }));
    const dialog = await screen.findByRole("dialog", { name: "宿主模型设置" });
    expect(dialog).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "图片模型" }));
    const listbox = await screen.findByRole("listbox", { name: "图片模型" });
    expect(listbox).toBeTruthy();
    expect(listbox.closest("[data-astravia-plugin-root]")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
  });

  it("opens the remake pane and validates an empty link", async () => {
    const { store } = await setup();
    store.setActiveTab("R");
    await userEvent.click(await screen.findByRole("button", { name: "解析原帖" }));
    await waitFor(() => expect(screen.getByText(/粘贴一条帖子链接或分享文案/)).toBeTruthy());
  });

  it("renders each remake shot on its own card surface with wrapped fields", async () => {
    const { store } = await setup();
    store.updateRemake({
      url: "https://v.douyin.com/test",
      plan: {
        analysis: {},
        keep: [],
        swap: [],
        instruction: "",
        shots: [
          {
            no: 5,
            seconds: 3,
            visualPrompt: "竖版结尾互动卡片，夜晚台灯下的桌面",
            camera: "静态中近景，居中构图",
            dialogue: "无对白（图文默认无对白；如需口播请填写）",
            subtitle: "今天，有什么瞬间让你觉得还不错？",
            sound: "静音 / 纯配乐 / 旁白",
            motion: "push-in",
          },
        ],
      },
    });
    store.setActiveTab("R");
    const dialogue = await screen.findByLabelText("台词");
    const subtitle = screen.getByLabelText("字幕");
    expect(dialogue.tagName).toBe("TEXTAREA");
    expect(subtitle.tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText("镜头运动").tagName).toBe("SELECT");
    const seconds = screen.getByLabelText("第 5 镜秒数（秒）");
    const card = seconds.closest("div.bg-card");
    expect(card).toBeTruthy();
    expect(card?.className).not.toContain("bg-[var(--vt-inset)]");
    expect(card?.querySelector(".vt-field")).toBeTruthy();
    const remove = screen.getByRole("button", { name: "删除此镜" });
    expect(remove.className).toContain("text-red-600");
  });
});
