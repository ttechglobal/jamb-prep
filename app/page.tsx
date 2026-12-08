import { LandingPage } from "@/components/landing/landing-page";
import { SignedInHome } from "@/components/landing/signed-in-home";

export default function Page() {
  return (
    <>
      <SignedInHome />
      <LandingPage />
    </>
  );
}
