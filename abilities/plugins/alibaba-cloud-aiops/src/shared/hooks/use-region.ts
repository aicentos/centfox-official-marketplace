import { useState } from "react";
import { DEFAULT_REGION } from "../../domain/constants";
import type { AliyunConnection } from "../aliyun-runtime";

/** Region input state that follows the configured profile until the user edits it. */
export function useRegion(connection: AliyunConnection | null): [string, (value: string) => void] {
  const [typedRegion, setTypedRegion] = useState(DEFAULT_REGION);
  const [touched, setTouched] = useState(false);
  const region = touched ? typedRegion : connection?.region?.trim() || DEFAULT_REGION;

  function updateRegion(value: string) {
    setTouched(true);
    setTypedRegion(value);
  }

  return [region, updateRegion];
}
