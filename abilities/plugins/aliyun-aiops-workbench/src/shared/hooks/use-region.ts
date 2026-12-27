import { useState } from "react";
import { DEFAULT_REGION } from "../../domain/constants";

/** Region input state seeded from the signed-in session region until the user edits it. */
export function useRegion(defaultRegion?: string | null): [string, (value: string) => void] {
  const fallback = defaultRegion?.trim() || DEFAULT_REGION;
  const [typedRegion, setTypedRegion] = useState(fallback);
  const [touched, setTouched] = useState(false);
  const region = touched ? typedRegion : fallback;

  function updateRegion(value: string) {
    setTouched(true);
    setTypedRegion(value);
  }

  return [region, updateRegion];
}
