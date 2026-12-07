"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cleanQuizCode } from "@/lib/quiz/client";

/** The box where a student types the code for a quiz or mock. */
export function JoinQuizForm({ base = "/quiz" }: { base?: "/quiz" | "/community" }) {
  const router = useRouter();
  const [code, setCode] = useState("");

  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length >= 4) router.push(`${base}/${code}`);
      }}
    >
      <Input
        aria-label="Quiz code"
        placeholder="Enter code"
        autoCapitalize="characters"
        autoComplete="off"
        value={code}
        onChange={(e) => setCode(cleanQuizCode(e.target.value))}
        className="h-11 font-display text-lg tracking-widest"
      />
      <Button type="submit" size="lg" disabled={code.length < 4}>
        Join
      </Button>
    </form>
  );
}
