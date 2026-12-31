"use client";

import { useState } from "react";
import { Drawer } from "@/components/admin/drawer";
import { UserPanelBody } from "@/components/admin/user-panel";

const nothing = () => {};

/** A student's name that opens everything about them, wherever it appears. */
export function Person({ id, name }: { id: string; name: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-left font-semibold text-primary underline-offset-2 hover:underline">
        {name ?? "No name"}
      </button>
      {open ? (
        <Drawer title={name ?? "Student"} onClose={() => setOpen(false)}>
          <UserPanelBody id={id} onPremiumChange={nothing} />
        </Drawer>
      ) : null}
    </>
  );
}
