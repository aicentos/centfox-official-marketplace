import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { WorkbenchStore } from "../../../services/store";
import { WorkbenchTopbar } from "./workbench-topbar";

export interface WorkspaceHostHeader {
  hideTitle?: boolean;
  left?: ReactNode;
  right?: ReactNode;
}

function useStoreState(store: WorkbenchStore) {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

function useViewportWidth(): number {
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 1280 : window.innerWidth));
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return width;
}

/** 宿主页头左插槽（排在宿主侧栏伸缩按钮之后）：Logo + 爆款选题标题。 */
export function WorkspaceHeaderBrand({ store }: { store: WorkbenchStore }): ReactNode {
  const state = useStoreState(store);
  const width = useViewportWidth();
  return <WorkbenchTopbar store={store} state={state} containerWidth={width} slot="left" />;
}

/** 宿主页头右插槽（排在窗口控件之前）：首页/收藏/历史/模型/教程/模板库。 */
export function WorkspaceHeaderActions({ store }: { store: WorkbenchStore }): ReactNode {
  const state = useStoreState(store);
  const width = useViewportWidth();
  return <WorkbenchTopbar store={store} state={state} containerWidth={width} slot="right" />;
}

/**
 * 在工作区视图挂载期间把品牌 + 操作栏注册进宿主页头（与内置画廊同一套用法：
 * 在组件 effect 里注册、卸载时归还）。左插槽跟在宿主侧栏伸缩按钮之后，
 * 侧栏收起/展开时由宿主自动腾出或填补槽位；不再额外叠一条插件顶栏。
 */
export function WorkspaceHeaderBridge({
  store,
  setHeader,
}: {
  store: WorkbenchStore;
  setHeader: (header: WorkspaceHostHeader | null) => void;
}): null {
  useEffect(() => {
    setHeader({
      hideTitle: true,
      left: <WorkspaceHeaderBrand store={store} />,
      right: <WorkspaceHeaderActions store={store} />,
    });
    return () => setHeader(null);
  }, [store, setHeader]);
  return null;
}
