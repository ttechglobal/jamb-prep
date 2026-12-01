"use client";

import { Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { ApkDialog } from "@/components/apk/apk-dialog";
import { InstallButton } from "@/components/pwa/install-button";
import { Button } from "@/components/ui/button";
import { useApkOffer } from "@/hooks/use-apk";
import { savedReferral } from "@/lib/referral/client";

/**
 * The install button on the landing page. On an Android phone, once the app file is ready, it opens the download pop-up.
 * A visitor who came from an ambassador's link (or did earlier) is never shown it: they only see sign-up. In every
 * other case it is the same browser "Install app" button as before.
 */
export function LandingInstall({ referred, className }: { referred: boolean; className?: string }) {
  const offer = useApkOffer();
  const [open, setOpen] = useState(false);
  const [earlier, setEarlier] = useState(false);

  useEffect(() => {
    // A saved code means an ambassador's link brought this device here before.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- saved codes only exist in the browser
    setEarlier(savedReferral() !== null);
  }, []);

  if (offer && !referred && !earlier) {
    return (
      <>
        <Button variant="ghost" size="lg" className={className} onClick={() => setOpen(true)}>
          <Smartphone aria-hidden />
          Install app
        </Button>
        <ApkDialog open={open} onClose={() => setOpen(false)} />
      </>
    );
  }
  return <InstallButton className={className} />;
}
