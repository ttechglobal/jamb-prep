import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { InstallPage } from "@/components/install/install-page";

export const metadata: Metadata = {
  title: "Install JAMB Prep",
  description: "Put JAMB Prep on your phone's home screen and practise in one tap. The mobile app is coming soon.",
};

export default function Page() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-14 w-full max-w-5xl items-center px-4">
        <Logo />
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-16 pt-4">
        <InstallPage />
      </main>
    </div>
  );
}
