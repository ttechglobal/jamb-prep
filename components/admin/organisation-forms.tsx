"use client";

import { Check, Copy } from "lucide-react";
import { useActionState, useState } from "react";
import { toast } from "sonner";
import { saveOrganisation } from "@/app/admin/organisations/actions";
import type { FormState } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Organisation } from "@/lib/organisations/admin";

const none: FormState = {};

export function OrganisationForm({ organisation }: { organisation?: Organisation }) {
  const [state, action, pending] = useActionState(saveOrganisation, none);
  const key = organisation?.id ?? "new";
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-3">
      {organisation ? <input type="hidden" name="id" value={organisation.id} /> : null}
      <div className="min-w-56 flex-1 space-y-1.5">
        <Label htmlFor={`name-${key}`}>Name</Label>
        <Input id={`name-${key}`} name="name" defaultValue={organisation?.name} required maxLength={80} className="h-11" />
      </div>
      <div className="w-28 space-y-1.5">
        <Label htmlFor={`places-${key}`}>Places</Label>
        <Input id={`places-${key}`} name="places" type="number" min={0} defaultValue={organisation?.places ?? 50} required className="h-11" />
      </div>
      {organisation ? (
        <label className="flex h-11 items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="active" defaultChecked={organisation.active} className="size-5 accent-primary" />
          Link open
        </label>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        {organisation ? "Save" : "Add"}
      </Button>
      {state.error ? <p role="alert" className="w-full text-sm font-medium text-destructive">{state.error}</p> : null}
      {state.ok ? <p role="status" className="w-full text-sm font-medium text-success">{state.ok}</p> : null}
    </form>
  );
}

/** The link to send, with the address of whichever site the admin is open on. */
export function CopyLink({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/o/${code}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(`Couldn't copy. The link ends with /o/${code}`);
    }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <code className="rounded-lg bg-muted px-2 py-1 text-sm">/o/{code}</code>
      <Button type="button" size="sm" variant="outline" onClick={copy}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copied ? "Copied" : "Copy link"}
      </Button>
    </span>
  );
}
