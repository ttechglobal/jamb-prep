"use client";

import { useEffect, useState } from "react";
import { APK_READY } from "@/lib/apk";

/**
 * Whether to offer the Android app on this device: the file is ready and the device is an Android phone or tablet
 * (an APK means nothing on an iPhone or a computer). False on the first render, so the page never flashes it.
 */
export function useApkOffer() {
  const [offer, setOffer] = useState(false);
  useEffect(() => {
    // The device is only known in the browser, so this is read after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOffer(APK_READY && /android/i.test(navigator.userAgent));
  }, []);
  return offer;
}
