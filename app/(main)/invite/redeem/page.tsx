import type { Metadata } from "next";
import { RedeemPage } from "@/components/rewards/redeem-page";

export const metadata: Metadata = { title: "Redeem points" };

export default function Page() {
  return <RedeemPage />;
}
