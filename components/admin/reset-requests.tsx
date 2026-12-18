"use client";

import { Check, Copy, KeyRound, Loader2, MessageCircle } from "lucide-react";
import { useState } from "react";
import { createResetLink, finishResetRequest } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";

export interface ResetRequest {
  id: string;
  /** What the student signs in with, as they know it: their phone number or their email. */
  who: string;
  contact: string;
  /** The contact number as dialled internationally, for a WhatsApp link. */
  whatsapp: string;
  at: string;
}

export function ResetRequests({ requests }: { requests: ResetRequest[] }) {
  if (!requests.length) return <p className="mt-3 text-sm text-muted-foreground">No one is waiting for help.</p>;
  return (
    <ul className="mt-3 divide-y">
      {requests.map((r) => (
        <Row key={r.id} request={r} />
      ))}
    </ul>
  );
}

function Row({ request }: { request: ResetRequest }) {
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);

  const message = link
    ? `Hello, this is JAMB Prep. Here is your link to choose a new password. It works once and runs out soon, so open it now: ${link}`
    : "";

  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-semibold">{request.who}</p>
        <p className="text-xs text-muted-foreground">{request.at}</p>
      </div>
      <p className="text-sm">
        Reach them on{" "}
        <a href={`https://wa.me/${request.whatsapp}`} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
          {request.contact}
        </a>
        . Check it is really them before you send the link.
      </p>

      {link ? (
        <div className="space-y-2 rounded-xl bg-secondary p-3">
          <p className="break-all text-xs">{link}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="lg"
              onClick={async () => {
                await navigator.clipboard.writeText(message);
                setCopied(true);
              }}
            >
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copied" : "Copy message"}
            </Button>
            <a
              href={`https://wa.me/${request.whatsapp}?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-xl border-2 px-4 font-display font-semibold hover:bg-muted"
            >
              <MessageCircle className="size-4" aria-hidden />
              Open WhatsApp
            </a>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          size="lg"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            setError(null);
            const result = await createResetLink(request.id);
            setPending(false);
            if (result.link) setLink(result.link);
            else setError(result.error ?? "Couldn't make a link.");
          }}
        >
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
          Create reset link
        </Button>
      )}
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}

      <form action={finishResetRequest}>
        <input type="hidden" name="id" value={request.id} />
        <button type="submit" className="text-sm font-medium text-muted-foreground hover:underline">
          Mark as done
        </button>
      </form>
    </li>
  );
}
