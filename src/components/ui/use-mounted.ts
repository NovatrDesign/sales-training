"use client";
import { useEffect, useState } from "react";

/** True after hydration; use before createPortal to avoid server/client mismatches. */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}
