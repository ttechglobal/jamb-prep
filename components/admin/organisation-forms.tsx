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

/** Shrinks a chosen picture in the browser, so only a small copy is ever sent and stored. */
async function shrink(file: File): Promise<string> {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 320 / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", 0.85);
}

export function OrganisationForm({ organisation }: { organisation?: Organisation }) {
  const [state, action, pending] = useActionState(saveOrganisation, none);
  const [logo, setLogo] = useState("");
  const key = organisation?.id ?? "new";
  const test = Boolean(organisation?.test_of);

  async function choose(file: File | undefined) {
    if (!file) return setLogo("");
    try {
      setLogo(await shrink(file));
    } catch {
      setLogo("");
      toast.error("Couldn't read that picture. Try a PNG or JPG.");
    }
  }
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-3">
      {organisation ? <input type="hidden" name="id" value={organisation.id} /> : null}
      {test ? (
        <input type="hidden" name="name" value={organisation!.name} />
      ) : (
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor={`name-${key}`}>Name</Label>
          <Input id={`name-${key}`} name="name" defaultValue={organisation?.name} required maxLength={80} className="h-11" />
        </div>
      )}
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
      {test ? null : (
        <>
          <div className="w-full space-y-1.5">
            <Label htmlFor={`about-${key}`}>About them, shown on their page (optional)</Label>
            <Input id={`about-${key}`} name="about" defaultValue={organisation?.about ?? ""} maxLength={300} className="h-11" />
          </div>
          <div className="flex w-full flex-wrap items-center gap-3">
            {logo || organisation?.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo || organisation!.logo!} alt="Logo" className="size-14 rounded-xl border object-contain" />
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor={`logo-${key}`}>Logo (optional)</Label>
              <Input id={`logo-${key}`} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void choose(e.target.files?.[0])} className="h-11" />
              <input type="hidden" name="logo" value={logo} />
            </div>
            {organisation?.logo ? (
              <label className="flex h-11 items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="remove_logo" className="size-5 accent-primary" />
                Remove logo
              </label>
            ) : null}
          </div>
        </>
      )}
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
