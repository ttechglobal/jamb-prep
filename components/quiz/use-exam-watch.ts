"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { quizLeave } from "@/lib/quiz/client";

/**
 * While a mock is on screen: copying is off, and each time the student goes to another tab or app is counted.
 * It only counts and tells them; it never ends the paper. Returns the count so far.
 */
export function useExamWatch(code: string, on: boolean) {
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (!on) return;
    let away = false;
    const show = (n: number) => setLeft((was) => Math.max(was, n));
    quizLeave(code, 0).then((n) => show(n ?? 0), () => {});

    const leave = () => {
      if (away) return;
      away = true;
      setLeft((n) => n + 1);
      // Offline, the count on screen still goes up.
      quizLeave(code, 1).then((n) => show(n ?? 0), () => {});
    };
    const back = () => {
      if (!away || document.visibilityState !== "visible") return;
      away = false;
      toast.warning("You left the mock. It has been counted.", { id: "left-mock", duration: 6000 });
    };
    const visibility = () => (document.visibilityState === "hidden" ? leave() : back());
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("focus", back);
    // On a computer another window can cover the paper without hiding the tab. On a phone, losing focus also
    // happens for a notification or a call banner, so only a hidden page counts there.
    const desktop = window.matchMedia("(pointer: fine)").matches;
    if (desktop) window.addEventListener("blur", leave);

    const block = (e: Event) => e.preventDefault();
    const blocked = ["copy", "cut", "contextmenu", "dragstart"] as const;
    blocked.forEach((name) => document.addEventListener(name, block));
    const style = document.body.style;
    style.userSelect = "none";
    style.setProperty("-webkit-user-select", "none");
    style.setProperty("-webkit-touch-callout", "none");

    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("focus", back);
      window.removeEventListener("blur", leave);
      blocked.forEach((name) => document.removeEventListener(name, block));
      style.userSelect = "";
      style.removeProperty("-webkit-user-select");
      style.removeProperty("-webkit-touch-callout");
    };
  }, [code, on]);

  return left;
}
