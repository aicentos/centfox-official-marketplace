import { useEffect, useState, useSyncExternalStore, type ReactElement } from "react";
import type { WorkbenchStore } from "../../../services/store";
import { WorkbenchTopbar } from "./workbench-topbar";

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

/** 工作区视图宿主页头左侧：圆角 Logo + 爆款选题标题。 */
export function WorkspaceHeaderBrand({ store }: { store: WorkbenchStore }): ReactElement {
  const state = useStoreState(store);
  const width = useViewportWidth();
  return <WorkbenchTopbar store={store} state={state} containerWidth={width} slot="left" />;
}

/** 工作区视图宿主页头右侧：导航按钮与历史/模型/教程弹层。 */
export function WorkspaceHeaderActions({ store }: { store: WorkbenchStore }): ReactElement {
  const state = useStoreState(store);
  const width = useViewportWidth();
  return <WorkbenchTopbar store={store} state={state} containerWidth={width} slot="right" />;
}
