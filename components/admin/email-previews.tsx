"use client";

import { Loader2, Send } from "lucide-react";
import { useState } from "react";
import { sendTestEmail } from "@/app/admin/actions";
import { AdminCard } from "@/components/admin/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface Preview {
  name: string;
  subject: string;
  html: string;
}

export function EmailPreviews({ previews }: { previews: Preview[] }) {
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ name: string; error?: string; ok?: string } | null>(null);

  return (
    <div className="space-y-4">
      <div className="game-card max-w-md space-y-1.5 p-4">
        <Label htmlFor="test-to">Send tests to</Label>
        <Input id="test-to" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={to} onChange={(e) => setTo(e.target.value)} className="h-11 text-base" />
        <p className="text-xs text-muted-foreground">Type your own address, then press Send test on any email below. Test emails are marked [Test] and only go to this address.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {previews.map(({ name, subject, html }) => (
          <AdminCard key={name} title={name} sub={`Subject: ${subject}`}>
            <iframe title={name} srcDoc={html} sandbox="" className="mt-3 h-[34rem] w-full rounded-xl border bg-white" />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={busy !== null}
                onClick={async () => {
                  setBusy(name);
                  setResult(null);
                  const r = await sendTestEmail(name, to);
                  setBusy(null);
                  setResult({ name, ...r });
                }}
              >
                {busy === name ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
                Send test
              </Button>
              {result?.name === name ? (
                <p role={result.error ? "alert" : "status"} className={result.error ? "text-sm text-destructive" : "text-sm font-medium text-success"}>
                  {result.error ?? result.ok}
                </p>
              ) : null}
            </div>
          </AdminCard>
        ))}
      </div>
    </div>
  );
}
