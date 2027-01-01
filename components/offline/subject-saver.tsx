"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { useAppState } from "@/lib/app-state";
import { syncBank } from "@/lib/offline/bank";
import { sendRounds } from "@/lib/offline/upload";
import { isPremium } from "@/lib/premium";

/** Long enough for the screen the student opened to finish loading first. */
const WAIT = 5000;

/** Behind the app, whenever there is internet: uploads rounds played offline and saves subjects. Draws nothing. */
export function SubjectSaver() {
  const { account, profile } = useAppState();
  const subjects = account ? (profile?.subjectIds.join() ?? "") : "";
  const premium = isPremium(profile?.premiumUntil);

  useEffect(() => {
    if (!subjects) return;
    const send = () =>
      void sendRounds().then((sent) => {
        if (sent) toast.success(sent === 1 ? "Your offline round is on your account." : "Your offline rounds are on your account.");
      });
    const save = () => {
      send();
      void syncBank(subjects.split(","), premium);
    };
    const timer = setTimeout(save, WAIT);
    window.addEventListener("online", save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", save);
    };
  }, [subjects, premium]);

  return null;
}
