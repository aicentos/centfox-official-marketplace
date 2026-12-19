import { useEffect, useState, type ImgHTMLAttributes, type ReactElement } from "react";
import type { WorkbenchStore } from "../../services/store";

/**
 * 远程图片组件：先直连加载；失败时通过宿主主进程网络代理读取成 data URL；
 * 再失败就切到 fallback 或隐藏，避免卡片显示破图图标。
 */
export function SmartImage({
  src,
  store,
  fallbackSrc,
  onFailed,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & { src?: string; store: WorkbenchStore; fallbackSrc?: string; onFailed?: () => void }): ReactElement | null {
  const [current, setCurrent] = useState<string>(src ?? "");
  const [stage, setStage] = useState<"direct" | "proxied" | "fallback" | "failed">("direct");

  useEffect(() => {
    setCurrent(src ?? "");
    setStage("direct");
  }, [src]);

  if (!current || stage === "failed") return null;

  return (
    <img
      {...props}
      src={current}
      referrerPolicy="no-referrer"
      onError={() => {
        if (stage === "direct" && src) {
          setStage("proxied");
          void store.resolveImage(src).then((dataUrl) => {
            if (dataUrl) setCurrent(dataUrl);
            else if (fallbackSrc) {
              setStage("fallback");
              setCurrent(fallbackSrc);
            } else {
              setStage("failed");
              onFailed?.();
            }
          });
          return;
        }
        if (fallbackSrc && current !== fallbackSrc) {
          setStage("fallback");
          setCurrent(fallbackSrc);
          return;
        }
        setStage("failed");
        onFailed?.();
      }}
    />
  );
}
