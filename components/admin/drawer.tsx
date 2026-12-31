"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** A panel that slides in from the right over the whole page, wherever it was opened from. Escape or a tap outside closes it. */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // A box inside that took the focus itself, such as a search, keeps it.
    if (!panelRef.current?.contains(document.activeElement)) closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Only ever opened by a tap, so the document is there. In the body, nothing on the page can sit on top of it.
  return createPortal(
    <div className="fixed inset-0 z-50">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-foreground/40" />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={title} className="absolute inset-y-0 right-0 flex w-full max-w-lg flex-col bg-background shadow-xl">
        <div className="flex h-14 shrink-0 items-center justify-between border-b-2 pl-5 pr-2">
          <h2 className="truncate font-display text-lg font-semibold">{title}</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="inline-flex size-11 items-center justify-center rounded-xl hover:bg-muted">
            <X className="size-6" aria-hidden />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
