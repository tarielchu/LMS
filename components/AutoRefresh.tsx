"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Reads the page's data again every few seconds while the tab is in front.
export default function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
