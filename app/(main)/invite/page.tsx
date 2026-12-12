import type { Metadata } from "next";
import { InvitePage } from "@/components/rewards/invite-page";

export const metadata: Metadata = { title: "Invite friends, earn rewards" };

export default function Page() {
  return <InvitePage />;
}
