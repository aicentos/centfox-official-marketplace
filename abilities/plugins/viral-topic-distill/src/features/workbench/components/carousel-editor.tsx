import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactElement } from "react";
import type { CarouselBlock, CarouselDoc, CarouselPage, ImageBlock, TextBlock } from "../../../domain/carousel";
import { RATIO_SIZES, blockId, emptyPage, imageBlock, resizeCarouselDoc, textBlock } from "../../../domain/carousel";
import type { WorkbenchStore } from "../services/store";
import { exportCarousel, downloadBlob, buildHtmlExport, buildSeriesPlan, buildCarouselChecklist } from "../services/exporter";
import { Button } from "../../../shared/components/button";
import { SelectInput, TextArea, TextInput } from "../../../shared/components/field";
import { Icon, type IconName } from "../../../shared/components/icons";
import { SmartImage } from "../../../shared/components/smart-image";
import { coverFor } from "../../../assets/covers/index";
import { FlowProgress } from "./flow-progress";
import { PageMiniPreview } from "./page-mini-preview";
import { CarouselQuickToolbar, TEXT_COLOR_SWATCHES } from "./carousel-quick-toolbar";

type PanelTab = "text" | "image" | "page" | "layers" | "export";
type ResizeDir = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function fontFamilyCss(value: string): string {
  if (value === "serif") return "Georgia,'Songti SC','Noto Serif SC',serif";
  if (value === "mono") return "ui-monospace,Menlo,monospace";
  if (value === "hand") return "'Kaiti SC','STKaiti',cursive";
  return "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
}

function blockCss(block: CarouselBlock): CSSProperties {
  const base: CSSProperties = {
    position: "absolute",
    left: block.x,
    top: block.y,
    width: block.width,
    height: block.height,
    opacity: block.opacity ?? 1,
  };
  if (block.type === "image") {
    return { ...base, borderRadius: block.radius ?? 0, overflow: "hidden" };
  }
  return {
    ...base,
    fontSize: block.fontSize,
    fontWeight: block.fontWeight,
    fontFamily: fontFamilyCss(block.fontFamily),
    color: block.color,
    textAlign: block.align,
    lineHeight: block.lineHeight,
    letterSpacing: block.letterSpacing ?? 0,
    background: block.background,
    borderRadius: block.radius,
    padding: block.padding,
    boxSizing: "border-box",
    overflow: "hidden",
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
  };
}

interface PageAction {
  key: string;
  label: string;
  icon: IconName;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}

/** 胶片栏底部操作条：纯图标单行；宽度不够时用三个粗圆点自适应收纳到菜单。 */
function PageActionBar({ actions }: { actions: PageAction[] }): ReactElement {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(128);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || el.getBoundingClientRect().width || 128);
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const size = 30;
  const gap = 4;
  const more = 30;
  const allFit = actions.length * size + Math.max(0, actions.length - 1) * gap <= width;
  const visibleCount = allFit ? actions.length : Math.max(0, Math.floor((width - more - gap) / (size + gap)));
  const visible = actions.slice(0, visibleCount);
  const hidden = actions.slice(visibleCount);
  return (
    <div ref={ref} className="relative flex w-full min-w-0 items-center justify-center gap-1">
      {visible.map((action) => (
        <Button
          key={action.key}
          size="icon"
          variant="ghost"
          icon={action.icon}
          title={action.label}
          aria-label={action.label}
          disabled={action.disabled}
          onClick={action.onClick}
          className={`size-[30px] rounded-[var(--vt-radius-control)] bg-[var(--vt-inset)] shrink-0 ${action.danger ? "hover:text-red-500 dark:hover:text-red-400" : ""}`}
        />
      ))}
      {hidden.length ? (
        <>
          <button
            type="button"
            title="更多页面操作"
            aria-label="更多页面操作"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className={`flex size-[30px] shrink-0 items-center justify-center rounded-lg bg-[var(--vt-inset)] text-foreground transition-colors hover:bg-[var(--vt-wash)] ${open ? "bg-[var(--vt-wash)]" : ""}`}
          >
            <span className="flex items-center gap-[3px]" aria-hidden="true">
              <i className="block size-[4.5px] rounded-full bg-current" />
              <i className="block size-[4.5px] rounded-full bg-current" />
              <i className="block size-[4.5px] rounded-full bg-current" />
            </span>
          </button>
          {open ? (
            <div role="menu" className="vt-pop absolute bottom-full left-0 z-[70] mb-1.5 flex min-w-[132px] flex-col gap-0.5 rounded-xl bg-card p-1">
              {hidden.map((action) => (
                <button
                  key={action.key}
                  type="button"
                  role="menuitem"
                  disabled={action.disabled}
                  onClick={() => {
                    action.onClick();
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] font-semibold whitespace-nowrap hover:bg-[var(--vt-wash)] disabled:cursor-not-allowed disabled:opacity-35 ${action.danger ? "text-red-500 dark:text-red-400" : "text-foreground"}`}
                >
                  <Icon name={action.icon} className="size-3.5 shrink-0" />
                  {action.label}
                </button>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function CarouselEditor({ store, doc }: { store: WorkbenchStore; doc: CarouselDoc }): ReactElement {
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const [draft, setDraft] = useState<CarouselDoc>(() => clone(doc));
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pageSelected, setPageSelected] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [panel, setPanel] = useState<PanelTab>("text");
  const [scale, setScale] = useState(0.42);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const past = useRef<CarouselDoc[]>([]);
  const future = useRef<CarouselDoc[]>([]);
  const dirtyRef = useRef(false);
  const seenDoc = useRef<{ id: string; updatedAt: number; pages: string }>({ id: doc.id, updatedAt: doc.updatedAt, pages: JSON.stringify(doc.pages) });
  useEffect(() => {
    const prev = seenDoc.current;
    const currentPages = JSON.stringify(doc.pages);
    if (prev.id !== doc.id) {
      seenDoc.current = { id: doc.id, updatedAt: doc.updatedAt, pages: currentPages };
      dirtyRef.current = false;
      past.current = [];
      future.current = [];
      setDraft(clone(doc));
      draftRef.current = clone(doc);
      setPageIndex(0);
      setSelectedId(null);
      setEditingId(null);
      return;
    }
    if (prev.updatedAt !== doc.updatedAt && prev.pages !== currentPages) {
      seenDoc.current = { id: doc.id, updatedAt: doc.updatedAt, pages: currentPages };
      if (!dirtyRef.current) {
        setDraft(clone(doc));
        draftRef.current = clone(doc);
        past.current = [];
        future.current = [];
      }
    }
  }, [doc]);
  const drag = useRef<{ id: string; startX: number; startY: number; x: number; y: number; w: number; h: number; mode: "move" | "resize"; dir?: ResizeDir; moved: boolean } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const [previewImg, setPreviewImg] = useState<{ src: string; alt: string } | null>(null);
  const [comparing, setComparing] = useState(false);
  const [refImageFailed, setRefImageFailed] = useState(false);
  const [cropId, setCropId] = useState<string | null>(null);
  const cropDrag = useRef<{ id: string; startX: number; startY: number; fx: number; fy: number; boxW: number; boxH: number; moved: boolean } | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; blockId: string } | null>(null);
  useEffect(() => {
    if (!ctxMenu) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.("[data-vt-ctx-menu]")) return;
      setCtxMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCtxMenu(null);
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [ctxMenu]);
  useEffect(() => {
    if (!previewImg) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewImg(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewImg]);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const styleClipboard = useRef<{ type: "text" | "image"; patch: Partial<CarouselBlock> } | null>(null);
  const dragLayer = useRef<number | null>(null);

  const page = draft.pages[Math.min(pageIndex, draft.pages.length - 1)] ?? draft.pages[0]!;
  const referenceSrc = draft.referenceImages?.length
    ? draft.referenceImages[Math.min(pageIndex, draft.referenceImages.length - 1)] ?? ""
    : "";
  useEffect(() => {
    setRefImageFailed(false);
  }, [referenceSrc]);
  const fitScale = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const width = el.clientWidth - 72;
    const height = el.clientHeight - 72;
    if (width <= 0 || height <= 0) return;
    setScale(Math.max(0.12, Math.min(1, Math.min(width / draftRef.current.width, height / draftRef.current.height))));
  }, []);
  useEffect(() => {
    const el = stageRef.current;
    const timer = setTimeout(fitScale, 60);
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => fitScale());
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    if (el && observer) observer.observe(el);
    window.addEventListener("resize", schedule);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [fitScale, doc.id]);
  const selected = page.blocks.find((b) => b.id === selectedId) ?? null;
  useEffect(() => {
    if (cropId && selectedId !== cropId) setCropId(null);
  }, [cropId, selectedId]);
  useEffect(() => {
    setComparing(false);
    setCropId(null);
    setPreviewImg(null);
    setRefImageFailed(false);
  }, [draft.id]);
  const docImages = useMemo(() => {
    const seen: string[] = [];
    for (const item of draft.pages) {
      for (const block of item.blocks) {
        if (block.type === "image" && block.src && !seen.includes(block.src)) seen.push(block.src);
      }
    }
    return seen.slice(0, 12);
  }, [draft.pages]);
  const pageBgColors = useMemo(() => {
    const hex = /^#[0-9a-f]{6}$/i;
    return Array.from(new Set(draft.pages.map((item) => item.background).filter((color) => hex.test(color)).map((color) => color.toLowerCase()))).slice(0, 6);
  }, [draft.pages]);
  const docColors = useMemo(() => {
    const hex = /^#[0-9a-f]{6}$/i;
    const set = new Set<string>();
    for (const item of draft.pages) {
      if (hex.test(item.background)) set.add(item.background.toLowerCase());
      for (const block of item.blocks) {
        if (block.type === "text") {
          if (hex.test(block.color)) set.add(block.color.toLowerCase());
          if (block.background && hex.test(block.background)) set.add(block.background.toLowerCase());
        }
      }
    }
    return Array.from(set).slice(0, 8);
  }, [draft.pages]);

  const apply = useCallback(
    (next: CarouselDoc, pushHistory = true) => {
      if (pushHistory) {
        past.current.push(clone(draftRef.current));
        if (past.current.length > 40) past.current.shift();
        future.current = [];
      }
      setDraft(next);
      draftRef.current = next;
      void store.saveCarousel(next);
    },
    [store],
  );

  const mutate = useCallback(
    (fn: (current: CarouselDoc) => CarouselDoc, pushHistory = true) => {
      dirtyRef.current = true;
      apply(fn(clone(draftRef.current)), pushHistory);
    },
    [apply],
  );

  const mutatePage = useCallback(
    (fn: (page: CarouselPage, doc: CarouselDoc) => CarouselPage, pushHistory = true) => {
      mutate((current) => {
        const idx = Math.min(pageIndex, current.pages.length - 1);
        const pages = current.pages.map((p, i) => (i === idx ? fn(p, current) : p));
        return { ...current, pages };
      }, pushHistory);
    },
    [mutate, pageIndex],
  );

  const updateBlock = useCallback(
    (id: string, patch: Partial<CarouselBlock>, pushHistory = true) => {
      mutatePage((p) => ({ ...p, blocks: p.blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as CarouselBlock) : b)) }), pushHistory);
    },
    [mutatePage],
  );

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(clone(draftRef.current));
    setDraft(prev);
    draftRef.current = prev;
    void store.saveCarousel(prev);
    setEditingId(null);
  }, [store]);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(clone(draftRef.current));
    setDraft(next);
    draftRef.current = next;
    void store.saveCarousel(next);
    setEditingId(null);
  }, [store]);

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    mutatePage((p) => ({ ...p, blocks: p.blocks.filter((b) => b.id !== selectedId) }));
    setSelectedId(null);
    setEditingId(null);
  }, [mutatePage, selectedId]);

  const duplicateSelected = useCallback(() => {
    if (!selected) return;
    const copy = { ...clone(selected), id: blockId(selected.type === "text" ? "t" : "i"), x: selected.x + 24, y: selected.y + 24 };
    mutatePage((p) => ({ ...p, blocks: [...p.blocks, copy] }));
    setSelectedId(copy.id);
  }, [mutatePage, selected]);

  const alignSelected = useCallback(
    (mode: "left" | "center-x" | "right" | "top" | "center-y" | "bottom") => {
      if (!selectedId) return;
      const block = page.blocks.find((b) => b.id === selectedId);
      if (!block) return;
      const patch: Partial<CarouselBlock> =
        mode === "left" ? { x: 0 } :
        mode === "center-x" ? { x: Math.round((draft.width - block.width) / 2) } :
        mode === "right" ? { x: draft.width - block.width } :
        mode === "top" ? { y: 0 } :
        mode === "center-y" ? { y: Math.round((draft.height - block.height) / 2) } :
        { y: draft.height - block.height };
      updateBlock(selectedId, patch);
    },
    [draft.height, draft.width, page.blocks, selectedId, updateBlock],
  );

  const copySelectedStyle = useCallback(() => {
    if (!selected) return;
    if (selected.type === "text") {
      styleClipboard.current = {
        type: "text",
        patch: {
          fontSize: selected.fontSize,
          fontWeight: selected.fontWeight,
          fontFamily: selected.fontFamily,
          color: selected.color,
          align: selected.align,
          lineHeight: selected.lineHeight,
          letterSpacing: selected.letterSpacing,
          background: selected.background,
          radius: selected.radius,
          padding: selected.padding,
          opacity: selected.opacity,
        },
      };
      setNotice("已复制文字样式，选中另一个文字块后点「粘贴样式」或按 Alt+V");
    } else {
      styleClipboard.current = {
        type: "image",
        patch: {
          fit: selected.fit,
          radius: selected.radius,
          opacity: selected.opacity,
          zoom: selected.zoom,
          focalX: selected.focalX,
          focalY: selected.focalY,
          filter: selected.filter,
        },
      };
      setNotice("已复制图片样式，选中另一个图片块后点「粘贴样式」或按 Alt+V");
    }
  }, [selected]);

  const pasteSelectedStyle = useCallback(() => {
    if (!selectedId || !selected) return;
    const clip = styleClipboard.current;
    if (!clip || clip.type !== selected.type) return;
    updateBlock(selectedId, clip.patch);
    setNotice(clip.type === "text" ? "已粘贴文字样式" : "已粘贴图片样式");
  }, [selected, selectedId, updateBlock]);

  const beginTextEdit = useCallback((id: string) => {
    past.current.push(clone(draftRef.current));
    future.current = [];
    setEditingId(id);
    setSelectedId(id);
    setPageSelected(false);
  }, []);

  const scaleSelectedBlock = useCallback(
    (delta: number) => {
      if (!selectedId) return;
      const block = page.blocks.find((b) => b.id === selectedId);
      if (!block) return;
      const factor = 1 + delta;
      updateBlock(selectedId, {
        width: Math.max(60, Math.round(block.width * factor)),
        height: Math.max(36, Math.round(block.height * factor)),
      });
    },
    [page.blocks, selectedId, updateBlock],
  );

  const reorderSelected = useCallback(
    (delta: 1 | -1) => {
      if (!selectedId) return;
      mutatePage((p) => {
        const index = p.blocks.findIndex((b) => b.id === selectedId);
        const next = index + delta;
        if (index < 0 || next < 0 || next >= p.blocks.length) return p;
        const blocks = [...p.blocks];
        const [moved] = blocks.splice(index, 1);
        blocks.splice(next, 0, moved!);
        return { ...p, blocks };
      });
    },
    [mutatePage, selectedId],
  );

  const distributeBlocks = useCallback(
    (axis: "x" | "y") => {
      const blocks = [...page.blocks];
      if (blocks.length < 3) return;
      const sorted = [...blocks].sort((a, b) => (axis === "x" ? a.x - b.x : a.y - b.y));
      const pad = 40;
      const total = sorted.reduce((sum, b) => sum + (axis === "x" ? b.width : b.height), 0);
      const available = (axis === "x" ? draft.width : draft.height) - pad * 2;
      const gap = (available - total) / (sorted.length - 1);
      if (!Number.isFinite(gap) || gap < 0) return;
      let cursor = pad;
      const positions = new Map<string, number>();
      for (const b of sorted) {
        positions.set(b.id, Math.round(cursor));
        cursor += (axis === "x" ? b.width : b.height) + gap;
      }
      mutatePage((p) => ({
        ...p,
        blocks: p.blocks.map((b) => (positions.has(b.id) ? { ...b, ...(axis === "x" ? { x: positions.get(b.id)! } : { y: positions.get(b.id)! }) } : b)),
      }));
    },
    [draft.height, draft.width, mutatePage, page.blocks],
  );

  const nudge = useCallback(
    (dx: number, dy: number) => {
      if (!selectedId) return;
      const block = page.blocks.find((b) => b.id === selectedId);
      if (!block) return;
      updateBlock(selectedId, { x: Math.round(block.x + dx), y: Math.round(block.y + dy) }, true);
    },
    [page.blocks, selectedId, updateBlock],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable));
      if (event.key === "Escape") {
        setEditingId(null);
        setSelectedId(null);
        setPageSelected(false);
        setAiOpen(false);
        return;
      }
      if (typing) return;
      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.altKey && event.key.toLowerCase() === "c") {
        event.preventDefault();
        copySelectedStyle();
        return;
      }
      if (meta && event.altKey && event.key.toLowerCase() === "v") {
        event.preventDefault();
        pasteSelectedStyle();
        return;
      }
      if (event.key === "Enter" && selected?.type === "text" && !editingId) {
        event.preventDefault();
        beginTextEdit(selected.id);
        return;
      }
      if (event.key === "0" && !meta) {
        event.preventDefault();
        fitScale();
        return;
      }
      if ((event.key === "+" || event.key === "=" || event.key === "-") && !meta) {
        event.preventDefault();
        const delta = event.key === "-" ? -0.05 : 0.05;
        if (selectedId) scaleSelectedBlock(delta);
        else setScale((current) => Math.max(0.15, Math.min(1, Math.round((current + delta) * 100) / 100)));
        return;
      }
      if (event.altKey && selectedId && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        event.preventDefault();
        reorderSelected(event.key === "ArrowUp" ? 1 : -1);
        return;
      }
      if (!selectedId && !pageSelected && (event.key === "PageUp" || event.key === "PageDown" || event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        const delta = event.key === "PageUp" || event.key === "ArrowLeft" ? -1 : 1;
        setPageIndex((i) => Math.max(0, Math.min(draftRef.current.pages.length - 1, i + delta)));
        setEditingId(null);
        return;
      }
      if (meta && event.key.toLowerCase() === "a") {
        event.preventDefault();
        setEditingId(null);
        setSelectedId(null);
        setPageSelected(true);
        setAiError("");
        setAiOpen(true);
        return;
      }
      if (meta && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (meta && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (meta && event.key.toLowerCase() === "d") {
        event.preventDefault();
        duplicateSelected();
        return;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
        event.preventDefault();
        deleteSelected();
        return;
      }
      if (selectedId && event.key.startsWith("Arrow")) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        if (event.key === "ArrowLeft") nudge(-step, 0);
        if (event.key === "ArrowRight") nudge(step, 0);
        if (event.key === "ArrowUp") nudge(0, -step);
        if (event.key === "ArrowDown") nudge(0, step);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [beginTextEdit, copySelectedStyle, deleteSelected, duplicateSelected, editingId, fitScale, nudge, pageSelected, pasteSelectedStyle, redo, reorderSelected, scaleSelectedBlock, selected, selectedId, undo]);

  const startDrag = (event: ReactPointerEvent, block: CarouselBlock, mode: "move" | "resize", dir?: ResizeDir) => {
    if (editingId === block.id) return;
    event.stopPropagation();
    event.preventDefault();
    setSelectedId(block.id);
    setPageSelected(false);
    drag.current = { id: block.id, startX: event.clientX, startY: event.clientY, x: block.x, y: block.y, w: block.width, h: block.height, mode, dir, moved: false };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const block = page.blocks.find((b) => b.id === d.id);
    if (!block) return;
    const dx = (event.clientX - d.startX) / scale;
    const dy = (event.clientY - d.startY) / scale;
    if (Math.abs(event.clientX - d.startX) > 3 || Math.abs(event.clientY - d.startY) > 3) d.moved = true;
    if (d.mode === "move") {
      let nx = Math.round(Math.max(0, Math.min(draft.width - 40, d.x + dx)));
      let ny = Math.round(Math.max(0, Math.min(draft.height - 40, d.y + dy)));
      let guideX: number | null = null;
      let guideY: number | null = null;
      const snap = 8;
      const targetsX = [0, Math.round((draft.width - block.width) / 2), draft.width - block.width];
      const targetsY = [0, Math.round((draft.height - block.height) / 2), draft.height - block.height];
      for (const target of targetsX) {
        if (Math.abs(nx - target) <= snap) {
          nx = target;
          guideX = target === 0 ? 0 : target + block.width / 2;
          break;
        }
      }
      for (const target of targetsY) {
        if (Math.abs(ny - target) <= snap) {
          ny = target;
          guideY = target === 0 ? 0 : target + block.height / 2;
          break;
        }
      }
      setSnapGuides({ x: guideX, y: guideY });
      updateBlock(d.id, { x: nx, y: ny }, false);
    } else {
      const dir = d.dir ?? "se";
      const minW = 60;
      const minH = 36;
      let nx = d.x;
      let ny = d.y;
      let nw = d.w;
      let nh = d.h;
      if (dir.includes("e")) nw = Math.max(minW, d.w + dx);
      if (dir.includes("s")) nh = Math.max(minH, d.h + dy);
      if (dir.includes("w")) {
        nx = d.x + dx;
        nw = d.w - dx;
        if (nw < minW) {
          nw = minW;
          nx = d.x + d.w - minW;
        }
        nx = Math.max(0, nx);
        nw = Math.min(draft.width - nx, d.x + d.w - nx);
      }
      if (dir.includes("n")) {
        ny = d.y + dy;
        nh = d.h - dy;
        if (nh < minH) {
          nh = minH;
          ny = d.y + d.h - minH;
        }
        ny = Math.max(0, ny);
        nh = Math.min(draft.height - ny, d.y + d.h - ny);
      }
      nw = Math.min(Math.max(minW, Math.round(nw)), draft.width - Math.round(nx));
      nh = Math.min(Math.max(minH, Math.round(nh)), draft.height - Math.round(ny));
      updateBlock(d.id, { x: Math.round(nx), y: Math.round(ny), width: nw, height: nh }, false);
    }
  };

  const endDrag = () => {
    const d = drag.current;
    if (d) {
      if (d.moved) {
        past.current.push(clone(draftRef.current));
        future.current = [];
      }
      drag.current = null;
    }
    setSnapGuides({ x: null, y: null });
  };

  const submitAiEdit = async () => {
    const instruction = aiInstruction.trim();
    if (!instruction || aiBusy) return;
    setAiBusy(true);
    setAiError("");
    try {
      const result = selected
        ? await store.aiEditCarouselBlock(pageIndex, selected.id, instruction)
        : await store.aiEditCarouselPage(pageIndex, instruction);
      if (!result.ok) {
        setAiError(result.error ?? "AI 修改失败，请重试。");
        return;
      }
      const latest = store.getState().carousel;
      if (latest && latest.id === draft.id) {
        past.current.push(clone(draftRef.current));
        future.current = [];
        setDraft(clone(latest));
        draftRef.current = clone(latest);
      }
      setAiInstruction("");
      setAiOpen(false);
      setNotice("宿主 AI 已完成二次修改");
    } catch (error) {
      setAiError(error instanceof Error ? error.message : String(error));
    } finally {
      setAiBusy(false);
    }
  };

  const addText = (kind: "heading" | "subheading" | "body") => {
    const base = kind === "heading" ? 72 : kind === "subheading" ? 48 : 32;
    const block = textBlock({
      text: kind === "heading" ? "标题" : kind === "subheading" ? "小标题" : "在这里输入正文",
      x: 80,
      y: 220 + page.blocks.length * 40,
      width: draft.width - 160,
      height: kind === "body" ? 220 : 130,
      fontSize: Math.round((draft.width / 1080) * base),
      fontWeight: kind === "body" ? 500 : 800,
      color: draft.pages[pageIndex]?.background && /^#0|^#1|^#2/.test(draft.pages[pageIndex]!.background) ? "#f5f7fa" : "#11141a",
    });
    mutatePage((p) => ({ ...p, blocks: [...p.blocks, block] }));
    setSelectedId(block.id);
    setPageSelected(false);
    setPanel("text");
  };

  const addImage = () => {
    const block = imageBlock({
      x: 100,
      y: 300,
      width: draft.width - 200,
      height: Math.round(draft.height * 0.32),
      radius: 24,
      prompt: `${draft.title} 配图`,
      alt: "配图",
    });
    mutatePage((p) => ({ ...p, blocks: [...p.blocks, block] }));
    setSelectedId(block.id);
    setPageSelected(false);
    setPanel("image");
  };

  const uploadImage = (file: File | undefined) => {
    if (!file || !selected || selected.type !== "image") return;
    const reader = new FileReader();
    reader.onload = () => updateBlock(selected.id, { src: String(reader.result ?? ""), zoom: 1, focalX: 0.5, focalY: 0.5 });
    reader.readAsDataURL(file);
  };

  const generatePageImage = async () => {
    if (draft.pages.length === 0) return;
    setBusy("image");
    setNotice("正在调用宿主图片模型…");
    const target = selected?.type === "image" ? selected.id : undefined;
    const prompt = selected?.type === "image" ? selected.prompt : undefined;
    await store.saveCarousel(draftRef.current);
    await store.generateCarouselPageImage(pageIndex, prompt, target);
    const latest = store.getState().carousel;
    if (latest && latest.id === draft.id) {
      setDraft(clone(latest));
      draftRef.current = clone(latest);
    }
    if (store.getState().error) setNotice(store.getState().error!);
    else setNotice("配图已生成");
    setBusy(null);
  };

  const addPage = (afterIndex: number) => {
    mutate((current) => {
      const pages = [...current.pages];
      pages.splice(afterIndex + 1, 0, emptyPage(current.pages[afterIndex]?.background ?? "#f5f6f8"));
      return { ...current, pages };
    });
    setPageIndex(afterIndex + 1);
    setSelectedId(null);
  };

  const duplicatePage = (index: number) => {
    mutate((current) => {
      const copy = clone(current.pages[index]!);
      copy.id = blockId("p");
      copy.blocks = copy.blocks.map((b) => ({ ...clone(b), id: blockId(b.type === "text" ? "t" : "i") }));
      const pages = [...current.pages];
      pages.splice(index + 1, 0, copy);
      return { ...current, pages };
    });
    setPageIndex(index + 1);
  };

  const deletePage = (index: number) => {
    if (draft.pages.length <= 1) {
      setNotice("至少保留 1 页");
      return;
    }
    mutate((current) => ({ ...current, pages: current.pages.filter((_, i) => i !== index) }));
    setPageIndex(Math.max(0, Math.min(index, draft.pages.length - 2)));
    setSelectedId(null);
  };

  const movePage = (index: number, delta: number) => {
    const to = index + delta;
    if (to < 0 || to >= draft.pages.length) return;
    mutate((current) => {
      const pages = [...current.pages];
      const [item] = pages.splice(index, 1);
      pages.splice(to, 0, item!);
      return { ...current, pages };
    });
    setPageIndex(to);
  };

  const changeRatio = (ratio: CarouselDoc["ratio"]) => {
    mutate((current) => resizeCarouselDoc(current, ratio));
    setNotice(`已切换为 ${ratio} 画幅，内容已等比适配新画布`);
    window.setTimeout(() => fitScale(), 0);
  };

  const runExport = async (format: "png" | "jpg" | "html" | "pdf" | "zip" | "svg") => {
    setBusy(format);
    setNotice("正在导出…");
    try {
      await exportCarousel(draftRef.current, format);
      setNotice(`已导出 ${format.toUpperCase()}`);
    } catch (error) {
      setNotice(`导出失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(null);
    }
  };

  const exportProjectJson = () => {
    const blob = new Blob([JSON.stringify({ schemaVersion: 1, kind: "carousel", doc: draftRef.current }, null, 2)], { type: "application/json" });
    downloadBlob(`${draft.title.replace(/[\\/:*?"<>|]/g, "_")}-project.json`, blob);
    setNotice("已导出工程 JSON");
  };
  const exportSeriesPlan = () => {
    const title = draftRef.current.title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 40) || "图文";
    downloadBlob(`${title}-series-plan.json`, new Blob([buildSeriesPlan(draftRef.current)], { type: "application/json;charset=utf-8" }));
    setNotice("已导出系列计划 JSON");
  };
  const exportChecklist = () => {
    const title = draftRef.current.title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 40) || "图文";
    const md = buildCarouselChecklist(draftRef.current);
    downloadBlob(`${title}-交付自检.md`, new Blob([md], { type: "text/markdown;charset=utf-8" }));
    setNotice("已导出自检清单");
  };

  const pageStyle: CSSProperties = { width: draft.width, height: draft.height, background: page.background };
  const goPage = (delta: number) => {
    setPageIndex((i) => Math.max(0, Math.min(draft.pages.length - 1, i + delta)));
    setSelectedId(null);
    setPageSelected(false);
    setEditingId(null);
    setAiOpen(false);
  };
  const HANDLE_DEFS: Array<{ dir: ResizeDir; style: CSSProperties; cursor: string }> = [
    { dir: "nw", style: { left: -4, top: -4 }, cursor: "nwse-resize" },
    { dir: "n", style: { left: "50%", top: -4, marginLeft: -4 }, cursor: "ns-resize" },
    { dir: "ne", style: { right: -4, top: -4 }, cursor: "nesw-resize" },
    { dir: "e", style: { right: -4, top: "50%", marginTop: -4 }, cursor: "ew-resize" },
    { dir: "se", style: { right: -4, bottom: -4 }, cursor: "nwse-resize" },
    { dir: "s", style: { left: "50%", bottom: -4, marginLeft: -4 }, cursor: "ns-resize" },
    { dir: "sw", style: { left: -4, bottom: -4 }, cursor: "nesw-resize" },
    { dir: "w", style: { left: -4, top: "50%", marginTop: -4 }, cursor: "ew-resize" },
  ];
  const canPasteStyle = Boolean(selected && styleClipboard.current?.type === selected.type);
  const layerItems = useMemo(() => page.blocks.map((b) => ({ id: b.id, label: b.type === "text" ? `文字 · ${b.text.slice(0, 18) || "空白"}` : `图片 · ${b.alt || b.prompt || "图片"}` })), [page.blocks]);
  const pageJob = state.carouselPageJobs[page.id];
  const pageGenerating = state.carouselBusy === "plan" || state.carouselBusy === "image" || Boolean(pageJob) || Boolean(state.carouselPageBusy[page.id]);

  return (
    <div className={`vt-carousel-root vt-root absolute inset-0 z-[120] flex min-w-0 flex-col overflow-hidden bg-background text-foreground${inspectorOpen ? " vt-inspector-open" : ""}`}>
      <header className="flex h-12 min-w-0 shrink-0 flex-nowrap items-center gap-2 overflow-x-auto border-b border-[var(--vt-line-soft)] bg-[var(--vt-surface)] px-3 whitespace-nowrap [scrollbar-width:none]">
        <Button size="icon" variant="ghost" icon="close" title="关闭画布（自动保存）" aria-label="关闭图文画布" onClick={() => store.closeCarousel()} />
        <div className="vt-editor-title flex min-w-0 shrink flex-col justify-center">
          <TextInput
            value={draft.title}
            onChange={(e) => mutate((c) => ({ ...c, title: e.target.value }), false)}
            aria-label="图文画布标题"
            className="vt-editor-title-input w-full min-w-0"
          />
          <span className="vt-editor-sub mt-0.5 w-full truncate px-1.5 text-[11px] leading-none text-muted-foreground">
            {draft.pages.length} 页 · {draft.ratio} · 自动保存
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button size="icon" variant="ghost" icon="arrowUp" title="上一页" aria-label="上一页" disabled={pageIndex <= 0} onClick={() => goPage(-1)} className="rotate-[-90deg]" />
          <span className="min-w-8 text-center font-mono text-[11px] text-muted-foreground">{pageIndex + 1}/{draft.pages.length}</span>
          <Button size="icon" variant="ghost" icon="arrowDown" title="下一页" aria-label="下一页" disabled={pageIndex >= draft.pages.length - 1} onClick={() => goPage(1)} className="rotate-[-90deg]" />
          <Button size="icon" variant="ghost" icon="plus" title="添加新页面" aria-label="添加新页面" onClick={() => addPage(pageIndex)} />
        </div>
        <span className="mx-0.5 h-5 w-px shrink-0 bg-[var(--vt-line-soft)]" aria-hidden="true" />
        <div className="flex shrink-0 items-center gap-0.5">
          <Button size="icon" variant="ghost" icon="history" title="撤销（⌘/Ctrl+Z）" aria-label="撤销" disabled={!past.current.length} onClick={undo} />
          <Button size="icon" variant="ghost" icon="refresh" title="重做（⌘/Ctrl+Shift+Z）" aria-label="重做" disabled={!future.current.length} onClick={redo} />
        </div>
        <span className="mx-0.5 h-5 w-px shrink-0 bg-[var(--vt-line-soft)]" aria-hidden="true" />
        <SelectInput value={draft.ratio} onChange={(e) => changeRatio(e.target.value as CarouselDoc["ratio"])} aria-label="画幅" className="h-7 w-20 px-2 text-[11.5px]">
          {Object.keys(RATIO_SIZES).map((r) => <option key={r} value={r}>{r}</option>)}
        </SelectInput>
        {draft.referenceImages?.length ? (
          <Button
            size="sm"
            variant={comparing ? "primary" : "secondary"}
            icon="image"
            className="vt-compare-toggle shrink-0"
            aria-pressed={comparing}
            title="与解析原帖的参考图并排对比（只读）"
            onClick={() => setComparing((value) => !value)}
          >
            {comparing ? "关闭对比" : "对比参考"}
          </Button>
        ) : null}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button size="icon" variant="ghost" icon="settings" title="属性面板" aria-label="打开属性面板" className="vt-narrow-only" onClick={() => setInspectorOpen((v) => !v)} />
          <Button variant="primary" icon="download" busy={busy === "png"} onClick={() => void runExport("png")}>导出 PNG</Button>
        </div>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1">
        {/* filmstrip */}
        <aside className="vt-editor-film flex w-36 shrink-0 flex-col border-r border-[var(--vt-line-soft)] bg-[var(--vt-surface)]">
          <div className="flex h-9 shrink-0 items-center gap-2 px-3">
            <span className="text-[12px] font-bold">页面</span>
            <span className="font-mono text-[11px] text-muted-foreground">{draft.pages.length}</span>
            <span className="ml-auto flex items-center gap-0.5">
              <Button size="icon" variant="ghost" icon="plus" title="新增页面" aria-label="新增页面" onClick={() => addPage(pageIndex)} />
              <Button size="icon" variant="ghost" icon="duplicate" title="复制当前页" aria-label="复制当前页" onClick={() => duplicatePage(pageIndex)} />
            </span>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2">
            {draft.pages.map((p, i) => {
              const heading = (p.blocks.find((b) => b.type === "text") as TextBlock | undefined)?.text ?? "";
              const active = i === pageIndex;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => { setPageIndex(i); setSelectedId(null); setPageSelected(false); setEditingId(null); setAiOpen(false); }}
                  className="vt-film-item group flex w-full flex-col gap-1 rounded-lg p-1 text-left transition-colors hover:bg-[var(--vt-wash)]"
                  aria-current={active ? "true" : undefined}
                  title={`${i + 1}. ${heading}`}
                >
                  <div className="relative overflow-hidden rounded-[var(--vt-radius-control)]">
                    <PageMiniPreview doc={draft} page={p} width={104} />
                    {active ? <span className="absolute top-1 left-1 rounded bg-primary px-1 py-0.5 font-mono text-[11px] leading-none font-bold text-primary-foreground">{String(i + 1).padStart(2, "0")}</span> : null}
                  </div>
                  <span className="flex w-full items-center gap-1.5 px-0.5 text-[11px] leading-tight">
                    <span className={`font-mono ${active ? "text-[var(--vt-accent-ink)]" : "text-muted-foreground"}`}>{String(i + 1).padStart(2, "0")}</span>
                    <span className={`min-w-0 flex-1 truncate ${active ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{heading || `第 ${i + 1} 页`}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="shrink-0 border-t border-[var(--vt-line-soft)] px-2 py-1.5">
            <PageActionBar
              actions={[
                { key: "duplicate", label: "复制当前页", icon: "duplicate", onClick: () => duplicatePage(pageIndex) },
                { key: "up", label: "上移当前页", icon: "arrowUp", disabled: pageIndex === 0, onClick: () => movePage(pageIndex, -1) },
                { key: "down", label: "下移当前页", icon: "arrowDown", disabled: pageIndex === draft.pages.length - 1, onClick: () => movePage(pageIndex, 1) },
                { key: "delete", label: "删除当前页", icon: "trash", danger: true, onClick: () => deletePage(pageIndex) },
              ]}
            />
          </div>
        </aside>

        {/* stage + AI panel（限定在舞台列内，避免盖到胶片栏 / 属性栏） */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <div
          ref={stageRef}
          className="relative min-h-0 min-w-0 flex-1 overflow-auto bg-[var(--vt-canvas)] px-4 pt-12 pb-4 sm:px-6 sm:pt-12 sm:pb-6"
          onPointerDown={(event) => { if (event.target === event.currentTarget) { setSelectedId(null); setPageSelected(false); setEditingId(null); setAiOpen(false); } }}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
        >
          {state.carouselBusy === "plan" ? (
            <div className="pointer-events-none absolute left-1/2 top-4 z-30 w-[min(92%,420px)] -translate-x-1/2">
              <FlowProgress label="宿主 AI 正在生成完整图文内容" phase="当前先展示可编辑草稿，生成完成后自动替换" progress={0.45} startedAt={state.carouselPlanStartedAt ?? undefined} onCancel={() => store.cancelBatch()} compact />
            </div>
          ) : null}
          {(pageJob || state.carouselBusy === "image") ? (
            <div className="pointer-events-auto absolute left-1/2 top-4 z-30 w-[min(92%,430px)] -translate-x-1/2" onPointerDown={(event) => event.stopPropagation()}>
              <FlowProgress
                label={`第 ${pageIndex + 1} 页正在用宿主图片模型生成配图`}
                phase={pageJob?.phase ?? Object.values(state.carouselPageJobs).find((j) => j)?.phase ?? "模型生成中…"}
                progress={pageJob?.progress ?? 0.05}
                startedAt={pageJob?.startedAt}
                onCancel={() => store.cancelBatch()}
                compact
              />
            </div>
          ) : null}
          <div className="mx-auto flex w-fit items-start justify-center gap-4">
            {comparing && draft.referenceImages?.length ? (
              <aside
                className="vt-compare-pane relative shrink-0 overflow-hidden rounded-[10px] bg-[var(--vt-inset)]"
                aria-label="参考图对比"
                style={{ width: draft.width * scale, height: draft.height * scale }}
              >
                <span className="pointer-events-none absolute top-2 left-2 z-10 rounded bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">
                  参考图 · 第 {Math.min(pageIndex + 1, draft.referenceImages.length)}/{draft.referenceImages.length} 张 · 只读
                </span>
                {refImageFailed ? (
                  <div className="grid h-full w-full place-items-center px-4 text-center text-[12px] text-muted-foreground">参考图加载失败，可切换页码或稍后重试</div>
                ) : (
                  <img
                    src={draft.referenceImages[Math.min(pageIndex, draft.referenceImages.length - 1)]}
                    alt="原帖参考图"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="h-full w-full object-contain"
                    onError={() => setRefImageFailed(true)}
                  />
                )}
              </aside>
            ) : null}
          <div className="relative shrink-0" style={{ width: draft.width * scale, height: draft.height * scale }}>
            {pageSelected ? (
              <span className="pointer-events-none absolute -top-7 left-0 z-10 rounded-md bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">已选中整页 · 可用 AI 重排</span>
            ) : null}
            <div
              className={`vt-page-frame absolute inset-0 ${pageSelected ? "vt-page-selected" : ""}`}
              data-selected={pageSelected ? "true" : undefined}
            >
            <div
              style={{ ...pageStyle, borderRadius: Math.round(10 / Math.max(0.05, scale)), transform: `scale(${scale})`, transformOrigin: "top left", position: "absolute", left: 0, top: 0, overflow: "hidden", cursor: "default" }}
              data-carousel-page
              onPointerDown={(event) => {
                if ((event.target as HTMLElement).closest?.("[data-block-id]")) return;
                event.stopPropagation();
                setSelectedId(null);
                setPageSelected(true);
                setEditingId(null);
                setAiError("");
                setAiOpen(true);
              }}
            >
              {snapGuides.x !== null ? <span style={{ position: "absolute", left: snapGuides.x, top: 0, bottom: 0, width: 1, background: "var(--primary)", opacity: 0.7, pointerEvents: "none" }} /> : null}
              {snapGuides.y !== null ? <span style={{ position: "absolute", top: snapGuides.y, left: 0, right: 0, height: 1, background: "var(--primary)", opacity: 0.7, pointerEvents: "none" }} /> : null}
              {page.blocks.map((block) => {
                const isSelected = block.id === selectedId;
                return (
                  <div
                    key={block.id}
                    style={{ ...blockCss(block), cursor: editingId === block.id ? "text" : "move", outline: isSelected ? "3px solid var(--primary)" : undefined, outlineOffset: 2 }}
                    onDragOver={(event) => { if (block.type === "image") event.preventDefault(); }}
                    onDrop={(event) => {
                      if (block.type !== "image") return;
                      const file = event.dataTransfer?.files?.[0];
                      if (!file || !file.type.startsWith("image/")) return;
                      event.preventDefault();
                      event.stopPropagation();
                      if (file.size > 8 * 1024 * 1024) {
                        setNotice("图片超过 8MB，请压缩后再替换");
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => updateBlock(block.id, { src: String(reader.result ?? ""), zoom: 1, focalX: 0.5, focalY: 0.5, fit: "cover" });
                      reader.readAsDataURL(file);
                    }}
                    onPointerDown={(event) => {
                      if (editingId === block.id) return;
                      event.stopPropagation();
                      setInspectorOpen(true);
                      startDrag(event, block, "move");
                    }}
                    onDoubleClick={(event) => {
                      event.stopPropagation();
                      if (block.type === "text") {
                        past.current.push(clone(draftRef.current));
                        future.current = [];
                        setEditingId(block.id);
                        setSelectedId(block.id);
                      } else if (block.type === "image" && block.src) {
                        setPreviewImg({ src: block.src, alt: block.alt || block.prompt || "图片预览" });
                      }
                    }}
                    data-block-id={block.id}
                    data-block-type={block.type}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      setSelectedId(block.id);
                      setPageSelected(false);
                      setEditingId(null);
                      setInspectorOpen(true);
                      const maxX = (typeof window === "undefined" ? 1200 : window.innerWidth) - 176;
                      const maxY = (typeof window === "undefined" ? 800 : window.innerHeight) - 190;
                      setCtxMenu({ x: Math.max(8, Math.min(event.clientX, maxX)), y: Math.max(8, Math.min(event.clientY, maxY)), blockId: block.id });
                    }}
                  >
                    {block.type === "image" ? (
                      block.src ? (
                        <SmartImage
                          store={store}
                          src={block.src}
                          fallbackSrc={coverFor(block.alt || block.prompt || draft.title)}
                          alt={block.alt ?? ""}
                          draggable={false}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: block.fit,
                            objectPosition: `${Math.round((block.focalX ?? 0.5) * 100)}% ${Math.round((block.focalY ?? 0.5) * 100)}%`,
                            transform: `scale(${block.zoom ?? 1})`,
                            filter: block.filter,
                            display: "block",
                          }}
                        />
                      ) : (
                        pageGenerating ? (
                          <div className="vt-canvas-gen flex size-full flex-col items-center justify-center gap-4 px-8 text-center text-white">
                            <span className="vt-flow-dot inline-flex size-3 rounded-full bg-[var(--primary)]" aria-hidden="true" />
                            <span className="max-w-[85%] text-[30px] leading-snug font-extrabold">
                              {pageJob ? `正在生成配图 ${Math.round(Math.max(0.02, Math.min(1, pageJob.progress ?? 0.05)) * 100)}%` : state.carouselBusy === "plan" ? "宿主 AI 正在生成图文内容" : "正在提交配图任务"}
                            </span>
                            <span className="max-w-[80%] text-[20px] leading-relaxed text-white/75">
                              {pageJob?.phase ?? (state.carouselBusy === "plan" ? "当前先展示可编辑草稿，生成完成后自动替换" : "已提交宿主图片模型，请稍候…")}
                            </span>
                            <span className="mt-1 h-2 w-[62%] overflow-hidden rounded-full bg-white/15">
                              <i className="vt-flow-bar block h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.round((pageJob?.progress ?? (state.carouselBusy === "plan" ? 0.45 : 0.05)) * 100)}%` }} />
                            </span>
                          </div>
                        ) : (
                          <div className="flex size-full flex-col items-center justify-center gap-4 bg-[var(--vt-well)] px-8 text-center text-muted-foreground">
                            <Icon name="image" className="size-16 opacity-60" />
                            <span className="line-clamp-3 max-w-[85%] text-[28px] leading-snug font-bold text-foreground/70">{block.prompt || "点击右侧「AI 生成配图」或上传图片"}</span>
                            <span className="text-[20px] opacity-70">选中后在右侧「图片」面板生成或上传</span>
                          </div>
                        )
                      )
                    ) : editingId === block.id ? (
                      <textarea
                        data-block-textarea
                        autoFocus
                        value={block.text}
                        onChange={(e) => updateBlock(block.id, { text: e.target.value }, false)}
                        onBlur={() => setEditingId(null)}
                        onKeyDown={(e) => { if (e.key === "Escape") setEditingId(null); }}
                        onPointerDown={(e) => e.stopPropagation()}
                        aria-label="编辑文字"
                        style={{ width: "100%", height: "100%", border: 0, outline: 0, resize: "none", background: "transparent", color: "inherit", font: "inherit", lineHeight: "inherit", letterSpacing: "inherit", textAlign: "inherit", padding: 0 }}
                      />
                    ) : (
                      block.text
                    )}
                    {isSelected && editingId !== block.id ? (
                      <>
                        {HANDLE_DEFS.map((handle) => (
                          <span
                            key={handle.dir}
                            role="presentation"
                            className="vt-block-handle"
                            data-resize-dir={handle.dir}
                            onPointerDown={(event) => startDrag(event, block, "resize", handle.dir)}
                            style={{ ...handle.style, cursor: handle.cursor, pointerEvents: "auto" }}
                          />
                        ))}
                      </>
                    ) : null}
                  </div>
                );
              })}
            </div>
            </div>
            <CarouselQuickToolbar
              block={editingId === selected?.id ? null : selected}
              pageSelected={pageSelected && !selected}
              scale={scale}
              pageWidth={draft.width * scale}
              pageHeight={draft.height * scale}
              onPatch={(patch) => { if (selected) updateBlock(selected.id, patch); }}
              onEditText={() => { if (selected?.type === "text") beginTextEdit(selected.id); }}
              onDuplicate={duplicateSelected}
              onDelete={deleteSelected}
              onAiEdit={() => { setAiError(""); setAiOpen(true); }}
              onPreviewImage={() => { if (selected?.type === "image" && selected.src) setPreviewImg({ src: selected.src, alt: selected.alt || selected.prompt || "图片预览" }); }}
              onAddText={() => addText("subheading")}
              onAddImage={addImage}
              onCopyStyle={copySelectedStyle}
              onPasteStyle={pasteSelectedStyle}
              canPasteStyle={canPasteStyle}
            />
            {selected?.type === "image" && cropId === selected.id ? (
              <>
                <div
                  data-crop-layer
                  role="group"
                  tabIndex={0}
                  aria-label="裁剪对齐区域：拖动或用方向键调整焦点"
                  className="absolute z-20 touch-none overflow-hidden rounded-[var(--vt-radius-control)] border-2 border-primary bg-black/20"
                  style={{ left: selected.x * scale, top: selected.y * scale, width: selected.width * scale, height: selected.height * scale, cursor: "grab" }}
                  onKeyDown={(event) => {
                    const step = event.shiftKey ? 0.1 : 0.02;
                    let fx = selected.focalX ?? 0.5;
                    let fy = selected.focalY ?? 0.5;
                    if (event.key === "ArrowLeft") fx -= step;
                    else if (event.key === "ArrowRight") fx += step;
                    else if (event.key === "ArrowUp") fy -= step;
                    else if (event.key === "ArrowDown") fy += step;
                    else return;
                    event.preventDefault();
                    event.stopPropagation();
                    updateBlock(selected.id, {
                      focalX: Math.max(0, Math.min(1, Math.round(fx * 100) / 100)),
                      focalY: Math.max(0, Math.min(1, Math.round(fy * 100) / 100)),
                    });
                  }}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
                    cropDrag.current = {
                      id: selected.id,
                      startX: event.clientX,
                      startY: event.clientY,
                      fx: selected.focalX ?? 0.5,
                      fy: selected.focalY ?? 0.5,
                      boxW: Math.max(1, selected.width * scale),
                      boxH: Math.max(1, selected.height * scale),
                      moved: false,
                    };
                  }}
                  onPointerMove={(event) => {
                    const dragState = cropDrag.current;
                    if (!dragState) return;
                    const dx = event.clientX - dragState.startX;
                    const dy = event.clientY - dragState.startY;
                    if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) return;
                    if (!dragState.moved) {
                      dragState.moved = true;
                      past.current.push(clone(draftRef.current));
                      future.current = [];
                    }
                    const patch: Partial<ImageBlock> = {
                      focalX: Math.max(0, Math.min(1, Math.round((dragState.fx - dx / dragState.boxW) * 1000) / 1000)),
                      focalY: Math.max(0, Math.min(1, Math.round((dragState.fy - dy / dragState.boxH) * 1000) / 1000)),
                    };
                    if (selected.fit === "cover") patch.zoom = Math.max(1.05, selected.zoom ?? 1);
                    updateBlock(dragState.id, patch, false);
                  }}
                  onPointerUp={() => { cropDrag.current = null; }}
                  onPointerCancel={() => { cropDrag.current = null; }}
                >
                  <span className="pointer-events-none absolute inset-0 grid place-items-center">
                    <span className="rounded bg-black/60 px-2 py-1 text-[11px] font-semibold text-white">拖动图片调整裁剪焦点 · 完成后点「完成裁剪」</span>
                  </span>
                </div>
                <div
                  role="toolbar"
                  aria-label="裁剪对齐"
                  className="vt-pop absolute z-30 flex items-center gap-1 rounded-[var(--vt-radius-control)] bg-card px-1 py-1"
                  style={{ left: Math.max(2, Math.min(selected.x * scale, Math.max(2, draft.width * scale - 220))), top: Math.min(Math.max(2, draft.height * scale - 36), selected.y * scale + selected.height * scale + 8) }}
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <Button size="sm" variant={selected.fit === "cover" ? "primary" : "ghost"} className="h-6 px-2 text-[11px]" aria-pressed={selected.fit === "cover"} onClick={() => updateBlock(selected.id, { fit: "cover" })}>裁剪填满</Button>
                  <Button size="sm" variant={selected.fit === "contain" ? "primary" : "ghost"} className="h-6 px-2 text-[11px]" aria-pressed={selected.fit === "contain"} onClick={() => updateBlock(selected.id, { fit: "contain" })}>完整显示</Button>
                  <Button size="sm" variant="secondary" className="h-6 px-2 text-[11px]" onClick={() => setCropId(null)}>完成裁剪</Button>
                </div>
              </>
            ) : null}
          </div>
          </div>
        </div>

                {aiOpen ? (
        <div className="vt-pop absolute bottom-3 left-1/2 z-[60] max-h-[calc(100%-24px)] w-[min(calc(100%-24px),620px)] -translate-x-1/2 overflow-y-auto rounded-xl bg-card p-4" onPointerDown={(event) => event.stopPropagation()}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[13px] font-bold"><Icon name="spark" className="size-4 text-primary" />让宿主 AI 二次修改</div>
              <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                {selected
                  ? selected.type === "text"
                    ? `正在修改文字块：「${selected.text.slice(0, 30) || "空白"}」`
                    : `正在修改图片块：「${selected.alt || selected.prompt || "图片"}」`
                  : `正在修改整页（第 ${pageIndex + 1} 页）· 点击空白处或按 ⌘/Ctrl+A 选中整页`}
              </p>
            </div>
            <Button size="sm" variant="ghost" icon="close" title="关闭 AI 修改" onClick={() => { setAiOpen(false); setAiError(""); }} aria-label="关闭 AI 修改" />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(selected?.type === "image"
              ? ["换成更贴合的配图", "黑白/复古滤镜", "主体居中并调亮", "重写画面提示词"]
              : selected?.type === "text"
                ? ["更短更有冲击力", "字号放大更醒目", "换成强调色底", "优化对齐与留白", "中文表达更自然"]
                : ["整体配色更高级", "重排本页布局", "精简本页文字", "换一种版式"]
            ).map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={aiBusy}
                onClick={() => setAiInstruction(chip)}
                className={`rounded-full px-2.5 py-1 text-[12px] transition-colors ${aiInstruction === chip ? "bg-[var(--vt-accent-soft)] font-semibold text-[var(--vt-accent-ink)]" : "bg-[var(--vt-inset)] text-muted-foreground hover:bg-[var(--vt-well)] hover:text-foreground"}`}
              >
                {chip}
              </button>
            ))}
          </div>
          <TextArea
            value={aiInstruction}
            onChange={(e) => setAiInstruction(e.target.value)}
            onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void submitAiEdit(); if (e.key === "Escape") setAiOpen(false); }}
            rows={2}
            aria-label="AI 修改说明"
            placeholder={selected ? "告诉宿主 AI 怎么改这一处，例如：标题更短更有冲击力，换成深色描边…" : "告诉宿主 AI 怎么重排这一页，例如：做成杂志感，左侧大图右侧导语…"}
            className="mt-2 min-h-0 resize-none py-2 text-[12.5px] leading-relaxed"
          />
          {aiError ? <p className="mt-1.5 text-[12px] text-red-500 dark:text-red-400">{aiError}</p> : null}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 flex-1 basis-[220px] text-[11px] leading-snug text-muted-foreground">点击元素=局部修改；点击空白处/⌘Ctrl+A=选中整页重排；拖动不会弹窗。</span>
            <div className="flex shrink-0 gap-1.5">
              <Button size="sm" variant="ghost" onClick={() => setAiOpen(false)}>取消</Button>
              <Button size="sm" variant="primary" icon="spark" busy={aiBusy} disabled={!aiInstruction.trim() || aiBusy} onClick={() => void submitAiEdit()}>让宿主 AI 修改</Button>
            </div>
          </div>
        </div>
        ) : null}
        </div>

        {/* inspector */}
        <aside className="vt-editor-inspector flex w-64 shrink-0 flex-col border-l border-[var(--vt-line-soft)] bg-[var(--vt-surface)]">
          <div className="vt-narrow-only w-full shrink-0 items-center justify-between border-b border-[var(--vt-line-soft)] px-3 py-2 text-[12px] font-bold">
            <span>属性面板</span>
            <Button size="icon" variant="ghost" icon="close" title="关闭属性面板" aria-label="关闭属性面板" onClick={() => setInspectorOpen(false)} />
          </div>
          <div role="tablist" aria-label="属性面板" className="vt-tabs mx-2 mt-2 flex min-w-0 shrink-0 gap-0.5 rounded-lg p-1">
            {([["text", "文本"], ["image", "图片"], ["page", "页面"], ["layers", "图层"], ["export", "导出"]] as const).map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={panel === key} onClick={() => setPanel(key)} className={`min-w-0 flex-1 rounded-md px-1 py-1.5 text-[11.5px] font-semibold whitespace-nowrap transition-colors ${panel === key ? "font-bold text-foreground" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>
            ))}
          </div>
          <div className="flex min-w-0 shrink-0 items-center gap-2 px-3.5 pt-2.5 text-[11px] text-muted-foreground">
            <span className="min-w-0 flex-1 truncate">
              {selected
                ? selected.type === "text"
                  ? `选中元素 · 文字「${selected.text.slice(0, 14) || "空白"}」`
                  : `选中元素 · 图片「${selected.alt || selected.prompt || "图片"}」`
                : pageSelected
                  ? "选中元素 · 整页"
                  : "未选择元素 · 点击舞台中的文字或图片"}
            </span>
            {selected ? (
              <span className="shrink-0 rounded-[var(--vt-radius-tile)] bg-[var(--vt-accent-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--vt-accent-ink)]">{selected.type === "text" ? "文字" : "图片"}</span>
            ) : null}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {panel === "text" ? (
              <div className="flex flex-col gap-2.5">
                <div className="grid gap-1.5 [grid-template-columns:repeat(auto-fit,minmax(64px,1fr))]">
                  <Button variant="secondary" onClick={() => addText("heading")}>+ 大标题</Button>
                  <Button variant="secondary" onClick={() => addText("subheading")}>+ 小标题</Button>
                  <Button variant="secondary" onClick={() => addText("body")}>+ 正文</Button>
                </div>
                {selected?.type === "text" ? (
                  <>
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">文字内容<TextArea value={selected.text} onChange={(e) => updateBlock(selected.id, { text: e.target.value })} rows={4} /></label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">字号
                        <TextInput type="number" value={selected.fontSize} onChange={(e) => updateBlock(selected.id, { fontSize: Math.max(12, Number(e.target.value) || 12) })} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">行高
                        <TextInput type="number" step="0.05" value={selected.lineHeight} onChange={(e) => updateBlock(selected.id, { lineHeight: Math.max(0.8, Number(e.target.value) || 1.3) })} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">字重
                        <SelectInput value={String(selected.fontWeight)} onChange={(e) => updateBlock(selected.id, { fontWeight: Number(e.target.value) })}>
                          {[400, 500, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}
                        </SelectInput>
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">字体
                        <SelectInput value={selected.fontFamily} onChange={(e) => updateBlock(selected.id, { fontFamily: e.target.value })}>
                          <option value="system">黑体 / 系统</option>
                          <option value="serif">宋体 / 衬线</option>
                          <option value="hand">楷体 / 手写</option>
                          <option value="mono">等宽</option>
                        </SelectInput>
                      </label>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 text-[12px] text-muted-foreground">文字色 <input type="color" value={selected.color.startsWith("#") ? selected.color : "#11141a"} onChange={(e) => updateBlock(selected.id, { color: e.target.value })} className="h-6 w-8 cursor-pointer rounded-[var(--vt-radius-tile)] border-0 bg-transparent" /></label>
                      <label className="flex items-center gap-1.5 text-[12px] text-muted-foreground">底色 <input type="color" value={selected.background?.startsWith("#") ? selected.background : "#ffffff"} onChange={(e) => updateBlock(selected.id, { background: e.target.value })} className="h-6 w-8 cursor-pointer rounded-[var(--vt-radius-tile)] border-0 bg-transparent" /></label>
                    </div>
                    <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                      文字色快捷
                      <div className="flex flex-wrap gap-1">
                        {Array.from(new Set([...TEXT_COLOR_SWATCHES, ...docColors])).map((colorItem) => (
                          <button key={colorItem} type="button" aria-label={`文字色 ${colorItem}`} aria-pressed={selected.color.toLowerCase() === colorItem} onClick={() => updateBlock(selected.id, { color: colorItem })} className="size-5 rounded-[var(--vt-radius-tile)] border border-[var(--vt-line-soft)]" style={{ background: colorItem }} />
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                      底色快捷
                      <div className="flex flex-wrap gap-1">
                        <button type="button" aria-label="文字无底色" aria-pressed={!selected.background} onClick={() => updateBlock(selected.id, { background: undefined })} className="h-5 rounded-[var(--vt-radius-tile)] border border-[var(--vt-line-soft)] bg-transparent px-1.5 text-[11px] text-muted-foreground">无</button>
                        {Array.from(new Set(["#ffffff", "#f5f6f8", "#11141a", ...docColors])).map((colorItem) => (
                          <button key={colorItem} type="button" aria-label={`文字底色 ${colorItem}`} aria-pressed={selected.background?.toLowerCase() === colorItem} onClick={() => updateBlock(selected.id, { background: colorItem })} className="size-5 rounded-[var(--vt-radius-tile)] border border-[var(--vt-line-soft)]" style={{ background: colorItem }} />
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      {([["left", "alignLeft", "左对齐"], ["center", "alignCenter", "居中对齐"], ["right", "alignRight", "右对齐"]] as const).map(([a, icon, label]) => (
                        <Button key={a} size="sm" variant={selected.align === a ? "primary" : "secondary"} className="flex-1" icon={icon} aria-label={label} aria-pressed={selected.align === a} onClick={() => updateBlock(selected.id, { align: a })}>{a === "left" ? "左" : a === "center" ? "中" : "右"}</Button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">内边距
                        <TextInput type="number" value={selected.padding ?? 0} onChange={(e) => updateBlock(selected.id, { padding: Math.max(0, Number(e.target.value) || 0) })} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">圆角
                        <TextInput type="number" value={selected.radius ?? 0} onChange={(e) => updateBlock(selected.id, { radius: Math.max(0, Number(e.target.value) || 0) })} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">字距（px）
                        <TextInput type="number" step="0.5" value={selected.letterSpacing ?? 0} onChange={(e) => updateBlock(selected.id, { letterSpacing: Number(e.target.value) || 0 })} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">不透明度 {Math.round((selected.opacity ?? 1) * 100)}%
                        <input type="range" min={0} max={100} step={1} value={Math.round((selected.opacity ?? 1) * 100)} onChange={(e) => updateBlock(selected.id, { opacity: Number(e.target.value) / 100 })} aria-label="文字不透明度" />
                      </label>
                    </div>
                                        <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                      对齐到页面
                      <div className="grid grid-cols-3 gap-1">
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("left")}>左</Button>
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("center-x")}>水平居中</Button>
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("right")}>右</Button>
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("top")}>上</Button>
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("center-y")}>垂直居中</Button>
                        <Button size="sm" variant="secondary" onClick={() => alignSelected("bottom")}>下</Button>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <Button variant="secondary" className="flex-1" icon="copy" title="复制样式（Alt+C）" onClick={copySelectedStyle}>复制样式</Button>
                      <Button variant="secondary" className="flex-1" title="粘贴样式（Alt+V）" disabled={!canPasteStyle} onClick={pasteSelectedStyle}>粘贴样式</Button>
                    </div>
                    <div className="flex gap-1.5"><Button className="flex-1" icon="copy" onClick={duplicateSelected}>复制</Button><Button className="flex-1" variant="ghost" onClick={deleteSelected}>删除</Button></div>
                  </>
                ) : (
                  <p className="m-0 text-[12px] text-muted-foreground">选中文字块后可改字号、字重、对齐与颜色。</p>
                )}
              </div>
            ) : panel === "image" ? (
              <div className="flex flex-col gap-2.5">
                <Button variant="secondary" icon="image" onClick={addImage}>+ 添加图片块</Button>
                {selected?.type === "image" ? (
                  <>
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">图片地址（https / data URL）<TextInput value={selected.src} onChange={(e) => updateBlock(selected.id, { src: e.target.value })} placeholder="https://… 或上传" /></label>
                    <label className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-[var(--vt-inset)] px-2.5 py-1.5 text-[12px] font-semibold hover:bg-[var(--vt-wash)]">
                      本地上传图片<input type="file" accept="image/*" className="hidden" onChange={(e) => uploadImage(e.target.files?.[0])} />
                    </label>
                    <div className="flex gap-1.5">
                      <Button variant={cropId === selected.id ? "primary" : "secondary"} className="flex-1" icon="image" aria-pressed={cropId === selected.id} onClick={() => setCropId(cropId === selected.id ? null : selected.id)}>{cropId === selected.id ? "完成裁剪" : "裁剪对齐"}</Button>
                      <Button variant="secondary" className="flex-1" onClick={() => updateBlock(selected.id, { zoom: 1, focalX: 0.5, focalY: 0.5 })}>重置裁剪</Button>
                    </div>
                    {docImages.filter((srcItem) => srcItem !== selected.src).length ? (
                      <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                        替换为本文档已有图片
                        <div className="grid grid-cols-4 gap-1.5">
                          {docImages.filter((srcItem) => srcItem !== selected.src).slice(0, 8).map((srcItem) => (
                            <button key={srcItem} type="button" title="替换图片" aria-label="替换为已有图片" onClick={() => updateBlock(selected.id, { src: srcItem, zoom: 1, focalX: 0.5, focalY: 0.5 })} className="aspect-square overflow-hidden rounded-[var(--vt-radius-tile)] bg-[var(--vt-inset)]">
                              <img src={srcItem} alt="" className="h-full w-full object-cover" />
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {selected.src ? (
                      <Button variant="secondary" icon="image" onClick={() => setPreviewImg({ src: selected.src, alt: selected.alt || selected.prompt || "图片预览" })}>预览大图（也可双击画布图片）</Button>
                    ) : null}
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">填充方式
                        <SelectInput value={selected.fit} onChange={(e) => updateBlock(selected.id, { fit: e.target.value as ImageBlock["fit"] })}>
                          <option value="cover">裁剪填满 cover</option>
                          <option value="contain">完整显示 contain</option>
                        </SelectInput>
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">圆角
                        <TextInput type="number" value={selected.radius ?? 0} onChange={(e) => updateBlock(selected.id, { radius: Math.max(0, Number(e.target.value) || 0) })} />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">缩放（裁剪放大）
                        <TextInput type="number" step="0.1" min={1} max={3} value={selected.zoom ?? 1} onChange={(e) => updateBlock(selected.id, { zoom: Math.min(3, Math.max(1, Number(e.target.value) || 1)) })} />
                      </label>
                      <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                        裁剪焦点
                        <div className="grid grid-cols-3 gap-1">
                          {([
                            [0, 0, "↖"], [0.5, 0, "↑"], [1, 0, "↗"],
                            [0, 0.5, "←"], [0.5, 0.5, "·"], [1, 0.5, "→"],
                            [0, 1, "↙"], [0.5, 1, "↓"], [1, 1, "↘"],
                          ] as const).map(([fx, fy, label]) => (
                            <button
                              key={`${fx}-${fy}`}
                              type="button"
                              aria-label={`裁剪焦点 ${label}`}
                              onClick={() => updateBlock(selected.id, { focalX: fx, focalY: fy })}
                              className={`h-6 rounded bg-[var(--vt-inset)] text-[11px] transition-colors ${(selected.focalX ?? 0.5) === fx && (selected.focalY ?? 0.5) === fy ? "bg-[var(--vt-accent-soft)] font-bold text-[var(--vt-accent-ink)]" : "text-muted-foreground hover:bg-[var(--vt-well)] hover:text-foreground"}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">滤镜
                      <SelectInput value={selected.filter ?? ""} onChange={(e) => updateBlock(selected.id, { filter: e.target.value || undefined })} aria-label="图片滤镜">
                        <option value="">无</option>
                        <option value="grayscale(1)">黑白</option>
                        <option value="sepia(0.55) contrast(1.05)">复古暖色</option>
                        <option value="contrast(1.18) saturate(1.15)">鲜明高对比</option>
                        <option value="brightness(1.08) saturate(0.9) blur(1px)">柔和氛围</option>
                      </SelectInput>
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">不透明度 {Math.round((selected.opacity ?? 1) * 100)}%
                      <input type="range" min={0} max={100} step={1} value={Math.round((selected.opacity ?? 1) * 100)} onChange={(e) => updateBlock(selected.id, { opacity: Number(e.target.value) / 100 })} aria-label="图片不透明度" />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">AI 画面提示词
                      <TextArea value={selected.prompt ?? ""} onChange={(e) => updateBlock(selected.id, { prompt: e.target.value })} rows={3} />
                    </label>
                    <Button variant="primary" icon="spark" busy={busy === "image"} onClick={() => void generatePageImage()}>用宿主图片模型生成配图</Button>
                    <div className="grid grid-cols-3 gap-1">
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("left")}>左</Button>
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("center-x")}>水平居中</Button>
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("right")}>右</Button>
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("top")}>上</Button>
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("center-y")}>垂直居中</Button>
                      <Button size="sm" variant="secondary" onClick={() => alignSelected("bottom")}>下</Button>
                    </div>
                    <div className="flex gap-1.5">
                      <Button variant="secondary" className="flex-1" icon="copy" title="复制样式（Alt+C）" onClick={copySelectedStyle}>复制样式</Button>
                      <Button variant="secondary" className="flex-1" title="粘贴样式（Alt+V）" disabled={!canPasteStyle} onClick={pasteSelectedStyle}>粘贴样式</Button>
                    </div>
                    <div className="flex gap-1.5"><Button className="flex-1" icon="copy" onClick={duplicateSelected}>复制</Button><Button className="flex-1" variant="ghost" onClick={deleteSelected}>删除</Button></div>
                  </>
                ) : (
                  <p className="m-0 text-[12px] text-muted-foreground">选中图片块后可替换、裁剪、调色或生成配图。</p>
                )}
                <Button icon="spark" busy={busy === "image"} onClick={() => void generatePageImage()}>为当前页生成 / 更新配图</Button>
              </div>
            ) : panel === "page" ? (
              <div className="flex flex-col gap-3">
                {state.carouselPageJobs[page.id] ? (
                  <FlowProgress
                    label={`第 ${pageIndex + 1} 页配图生成中`}
                    phase={state.carouselPageJobs[page.id]?.phase}
                    progress={state.carouselPageJobs[page.id]?.progress ?? 0.05}
                    startedAt={state.carouselPageJobs[page.id]?.startedAt}
                    compact
                  />
                ) : null}
                <div className="flex flex-col gap-1 text-[12px] text-muted-foreground">
                  页面背景快捷
                  <div className="flex flex-wrap gap-1">
                    {Array.from(new Set(["#ffffff", "#f5f6f8", "#11141a", "#f1ece3", "#0c1424", "#e9efe6", "#fbf0f2", ...pageBgColors])).map((colorItem) => (
                      <button key={colorItem} type="button" aria-label={`页面背景 ${colorItem}`} aria-pressed={page.background.toLowerCase() === colorItem} onClick={() => mutatePage((p) => ({ ...p, background: colorItem }))} className="size-5 rounded-[var(--vt-radius-tile)] border border-[var(--vt-line-soft)]" style={{ background: colorItem }} />
                    ))}
                  </div>
                </div>
                <label className="flex items-center gap-2 text-[12px] text-muted-foreground">页面背景 <input type="color" value={page.background.startsWith("#") ? page.background : "#f5f6f8"} onChange={(e) => mutatePage((p) => ({ ...p, background: e.target.value }))} className="h-7 w-10 cursor-pointer rounded-[var(--vt-radius-tile)] border-0 bg-transparent" /></label>
                <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">画幅比例<SelectInput value={draft.ratio} onChange={(e) => changeRatio(e.target.value as CarouselDoc["ratio"])}>{Object.keys(RATIO_SIZES).map((r) => <option key={r} value={r}>{r}</option>)}</SelectInput></label>
                <p className="m-0 text-[11px] text-muted-foreground">画布 {draft.width}×{draft.height} · {draft.pages.length} 页</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button variant="secondary" onClick={() => addPage(pageIndex)}>+ 新页</Button>
                  <Button variant="secondary" onClick={() => duplicatePage(pageIndex)}>复制当前页</Button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button variant="secondary" onClick={() => distributeBlocks("x")}>图层水平均分</Button>
                  <Button variant="secondary" onClick={() => distributeBlocks("y")}>图层垂直均分</Button>
                </div>
                <Button
                  variant="primary"
                  icon="spark"
                  busy={busy === "all-images"}
                  onClick={async () => {
                    setBusy("all-images");
                    setNotice("正在按缺失页面批量生成配图…");
                    await store.saveCarousel(draftRef.current);
                    await store.generateAllCarouselImages();
                    const latest = store.getState().carousel;
                    if (latest && latest.id === draft.id) {
                      setDraft(clone(latest));
                      draftRef.current = clone(latest);
                    }
                    setNotice(store.getState().error ?? "批量配图完成");
                    setBusy(null);
                  }}
                >
                  批量生成全部缺图页面
                </Button>
                <Button variant="ghost" onClick={() => deletePage(pageIndex)}>删除当前页</Button>
              </div>
            ) : panel === "layers" ? (
              <div className="flex flex-col gap-1.5">
                {layerItems.length ? layerItems.map((item, i) => {
                  const block = page.blocks.find((b) => b.id === item.id)!;
                  return (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={() => { dragLayer.current = i; }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const from = dragLayer.current;
                        dragLayer.current = null;
                        if (from === null || from === i) return;
                        mutatePage((p) => {
                          const blocks = [...p.blocks];
                          const [moved] = blocks.splice(from, 1);
                          blocks.splice(i, 0, moved!);
                          return { ...p, blocks };
                        });
                      }}
                      onDragEnd={() => { dragLayer.current = null; }}
                      className={`flex cursor-grab items-center gap-1.5 rounded-lg px-2 py-1.5 transition-colors ${item.id === selectedId ? "bg-[var(--vt-accent-soft)]" : "bg-[var(--vt-inset)] hover:bg-[var(--vt-well)]"}`}
                    >
                      <button type="button" className="min-w-0 flex-1 truncate rounded px-0.5 text-left text-[12px] hover:text-[var(--vt-accent-ink)]" onClick={() => { setSelectedId(item.id); setPanel(block.type === "image" ? "image" : "text"); }}>{item.label}</button>
                      <button type="button" className="rounded px-1 text-[11px] text-muted-foreground hover:bg-[var(--vt-wash)] hover:text-foreground" aria-label="上移图层" disabled={i === page.blocks.length - 1} onClick={() => mutatePage((p) => { const blocks = [...p.blocks]; const [b] = blocks.splice(i, 1); blocks.splice(Math.min(blocks.length, i + 1), 0, b!); return { ...p, blocks }; })}>↑</button>
                      <button type="button" className="rounded px-1 text-[11px] text-muted-foreground hover:bg-[var(--vt-wash)] hover:text-foreground" aria-label="下移图层" disabled={i === 0} onClick={() => mutatePage((p) => { const blocks = [...p.blocks]; const [b] = blocks.splice(i, 1); blocks.splice(Math.max(0, i - 1), 0, b!); return { ...p, blocks }; })}>↓</button>
                      <button type="button" className="rounded px-1 text-[11px] text-muted-foreground hover:bg-[var(--vt-wash)] hover:text-red-500 dark:hover:text-red-400" aria-label="删除图层" onClick={() => { setSelectedId(item.id); mutatePage((p) => ({ ...p, blocks: p.blocks.filter((b) => b.id !== item.id) })); }}>×</button>
                    </div>
                  );
                }) : <p className="text-[12px] text-muted-foreground">这一页还没有图层。</p>}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="m-0 text-[11px] text-muted-foreground">图片需为浏览器可读来源：上传、宿主生成或允许跨域 https。</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(["png", "jpg", "svg", "html", "pdf", "zip"] as const).map((fmt) => (
                    <Button key={fmt} variant={fmt === "zip" ? "primary" : "secondary"} busy={busy === fmt} onClick={() => void runExport(fmt)}>
                      导出 {fmt.toUpperCase()}
                    </Button>
                  ))}
                </div>
                <Button variant="secondary" icon="download" onClick={exportProjectJson}>导出工程 JSON</Button>
                <Button variant="secondary" icon="download" onClick={exportSeriesPlan}>系列计划 JSON</Button>
                <Button variant="secondary" icon="download" onClick={exportChecklist}>交付自检 MD</Button>
                <label className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-[var(--vt-inset)] px-2.5 py-1.5 text-[12px] font-semibold hover:bg-[var(--vt-wash)]">
                  导入工程 JSON
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void file.text().then((text) => {
                        try {
                          const parsed = JSON.parse(text) as { doc?: unknown } | unknown;
                          const raw = (parsed && typeof parsed === "object" && "doc" in parsed ? (parsed as { doc?: unknown }).doc : parsed) as Partial<CarouselDoc>;
                          if (!raw || !Array.isArray(raw.pages) || !raw.pages.length) throw new Error("文件里没有 pages");
                          const next: CarouselDoc = {
                            id: raw.id || draft.id,
                            title: String(raw.title || "导入的图文"),
                            ratio: raw.ratio && raw.ratio in RATIO_SIZES ? raw.ratio : draft.ratio,
                            width: Number(raw.width) || draft.width,
                            height: Number(raw.height) || draft.height,
                            templateId: raw.templateId,
                            templateName: raw.templateName,
                            pages: raw.pages as CarouselPage[],
                            updatedAt: Date.now(),
                          };
                          past.current.push(clone(draftRef.current));
                          future.current = [];
                          setDraft(next);
                          draftRef.current = next;
                          void store.saveCarousel(next);
                          setPageIndex(0);
                          setSelectedId(null);
                          setNotice("已导入工程");
                        } catch (error) {
                          setNotice(`导入失败：${error instanceof Error ? error.message : String(error)}`);
                        }
                      });
                    }}
                  />
                </label>
                <Button variant="secondary" icon="copy" onClick={() => void store.copyText(buildHtmlExport(draftRef.current))}>复制 HTML</Button>
                <Button variant="ghost" icon="download" onClick={() => downloadBlob(`${draft.title || "图文"}.html`, new Blob([buildHtmlExport(draftRef.current)], { type: "text/html" }))}>快速下载 HTML</Button>
                <p className="m-0 text-[11px] text-muted-foreground">ZIP 含每页 PNG、工程 JSON 与 HTML。</p>
              </div>
            )}
          </div>
        </aside>
      </div>
      <footer className="flex h-10 min-w-0 shrink-0 items-center gap-2 overflow-hidden border-t border-[var(--vt-line-soft)] bg-[var(--vt-surface)] px-3 text-[11px] leading-none text-muted-foreground">
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className={`size-1.5 shrink-0 rounded-full ${notice ? "bg-primary" : "bg-emerald-500/70"}`} aria-hidden="true" />
          <span className="min-w-0 truncate" title={notice || "修改自动保存在本地"}>{notice || "已自动保存"}</span>
          {selected ? (
            <span className="hidden shrink-0 rounded bg-[var(--vt-inset)] px-1.5 py-0.5 text-[11px] font-semibold text-foreground sm:inline-flex">
              {selected.type === "text" ? "已选文字" : "已选图片"}
            </span>
          ) : pageSelected ? (
            <span className="hidden shrink-0 rounded bg-[var(--vt-inset)] px-1.5 py-0.5 text-[11px] font-semibold text-foreground sm:inline-flex">已选整页</span>
          ) : null}
          <span className="hidden shrink-0 font-mono md:inline">{draft.width}×{draft.height}</span>
        </span>
        <div className="flex shrink-0 items-center gap-0.5 rounded-[var(--vt-radius-control)] bg-[var(--vt-inset)] p-0.5" role="group" aria-label="画布缩放与翻页">
          <Button size="icon" variant="ghost" className="size-6" title="缩小画布（−）" aria-label="缩小画布" onClick={() => setScale((s) => Math.max(0.15, +(s - 0.05).toFixed(2)))}>−</Button>
          <button type="button" className="min-w-10 rounded px-1 py-1 text-center font-mono text-[11px] tabular-nums hover:bg-[var(--vt-wash)]" title="点击切换到 100%" aria-label={`当前缩放 ${Math.round(scale * 100)}%，点击切换到 100%`} onClick={() => setScale(1)}>{Math.round(scale * 100)}%</button>
          <Button size="icon" variant="ghost" className="size-6" title="放大画布（+）" aria-label="放大画布" onClick={() => setScale((s) => Math.min(1, +(s + 0.05).toFixed(2)))}>＋</Button>
          <Button size="icon" variant="ghost" className="size-6" title="适应窗口（0）" aria-label="适应窗口" onClick={fitScale}>⤢</Button>
          <Button size="icon" variant="ghost" className="size-6" icon="alignLeft" title="水平居中视图" aria-label="水平居中视图" onClick={() => { const el = stageRef.current; if (el) el.scrollLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2); }} />
        </div>
        <span className="hidden h-5 w-px shrink-0 bg-[var(--vt-line-soft)] sm:block" aria-hidden="true" />
        <div className="hidden shrink-0 items-center gap-0.5 sm:flex" role="group" aria-label="页面切换">
          <Button size="icon" variant="ghost" className="size-6 rotate-[-90deg]" icon="arrowUp" title="上一页（PgUp）" aria-label="底部快捷上一页" disabled={pageIndex <= 0} onClick={() => goPage(-1)} />
          <span className="min-w-10 text-center font-mono text-[11px] tabular-nums">{pageIndex + 1}/{draft.pages.length}</span>
          <Button size="icon" variant="ghost" className="size-6 rotate-[-90deg]" icon="arrowDown" title="下一页（PgDn）" aria-label="底部快捷下一页" disabled={pageIndex >= draft.pages.length - 1} onClick={() => goPage(1)} />
          <Button size="icon" variant="ghost" className="size-6" icon="plus" title="底部快捷新增页面" aria-label="底部快捷新增页面" onClick={() => addPage(pageIndex)} />
        </div>
        <span className="vt-footer-hint hidden shrink-0 lg:inline">{selected ? "Enter 改字 · +/− 缩放 · Alt+↑↓ 图层" : "双击改字 · 拖角缩放 · Alt+C/V 样式"}</span>
      </footer>
      {ctxMenu ? (() => {
        const block = page.blocks.find((b) => b.id === ctxMenu.blockId);
        if (!block) return null;
        const close = () => setCtxMenu(null);
        const moveLayer = (dir: 1 | -1) => {
          mutatePage((p) => {
            const idx = p.blocks.findIndex((b) => b.id === ctxMenu.blockId);
            const target = idx + dir;
            if (idx < 0 || target < 0 || target >= p.blocks.length) return p;
            const blocks = [...p.blocks];
            const [item] = blocks.splice(idx, 1);
            if (item) blocks.splice(target, 0, item);
            return { ...p, blocks };
          });
          close();
        };
        return (
          <div
            data-vt-ctx-menu
            role="menu"
            aria-label="元素操作"
            className="vt-pop fixed z-[220] flex min-w-[156px] flex-col gap-0.5 rounded-xl bg-card p-1 text-[12px]"
            style={{ left: ctxMenu.x, top: ctxMenu.y }}
            onPointerDown={(event) => event.stopPropagation()}
            onContextMenu={(event) => event.preventDefault()}
          >
            <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold hover:bg-[var(--vt-wash)]" onClick={() => { duplicateSelected(); close(); }}>复制元素</button>
            <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold hover:bg-[var(--vt-wash)]" onClick={() => moveLayer(1)}>上移一层</button>
            <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold hover:bg-[var(--vt-wash)]" onClick={() => moveLayer(-1)}>下移一层</button>
            <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold text-red-600 hover:bg-red-500/10 dark:text-red-400" onClick={() => { deleteSelected(); close(); }}>删除元素</button>
            <span className="px-2.5 pt-0.5 pb-1 text-[11px] text-muted-foreground">Delete 键也可删除</span>
          </div>
        );
      })() : null}
      {previewImg ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="图片预览"
          className="absolute inset-0 z-[200] flex items-center justify-center bg-black/75 p-6"
          onClick={() => setPreviewImg(null)}
        >
          <img src={previewImg.src} alt={previewImg.alt} className="max-h-full max-w-full rounded-[10px] object-contain" onClick={(event) => event.stopPropagation()} />
          <Button size="icon" variant="secondary" icon="close" title="关闭预览" aria-label="关闭图片预览" className="absolute top-4 right-4" onClick={() => setPreviewImg(null)} />
        </div>
      ) : null}
    </div>
  );
}
