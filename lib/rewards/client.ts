import { supabase } from "@/lib/supabase/client";

/** Rules in ../jambprep-design/rewards/SPEC.md. 1,000 points = N500. */
export const REDEEM_POINTS = 1000;
export const REDEEM_NAIRA = 500;
export const POINTS = { practised: 10, subscribed: 200, joined: 50 } as const;

export type FriendStatus = "joined" | "practised" | "subscribed";
export type Network = "mtn" | "airtel" | "glo" | "9mobile";
export type RedeemKind = "airtime" | "data";

export interface Rewards {
  code: string;
  points: number;
  joined_bonus: boolean;
  invited_by_friend: boolean;
  friends: { name: string; status: FriendStatus; points: number; at: string }[];
  requests: { id: string; kind: RedeemKind; network: Network; phone: string; naira: number; status: "pending" | "paid" | "rejected"; at: string }[];
}

export async function getRewards(): Promise<Rewards> {
  const { data, error } = await supabase().rpc("my_rewards");
  if (error || !data) throw error ?? new Error("rewards");
  return data as Rewards;
}

const REDEEM_ERRORS: Record<string, string> = {
  not_enough_points: "You do not have enough points yet.",
  invalid_phone: "Check the phone number. It should be a Nigerian number, like 0803 123 4567.",
  too_many_pending: "You already have 3 requests waiting. Wait for one to be paid first.",
  invalid_request: "Something is missing. Check your choices and try again.",
};

/** Returns an error message for the student, or null when the request went through. */
export async function redeemPoints(kind: RedeemKind, network: Network, phone: string, units: number): Promise<string | null> {
  const { error } = await supabase().rpc("redeem_points", { p_kind: kind, p_network: network, p_phone: phone, p_units: units });
  if (!error) return null;
  return REDEEM_ERRORS[error.message] ?? "Couldn't send your request. Check your connection and try again.";
}

export const inviteLink = (origin: string, code: string) => `${origin}/r/${code}`;

/** What a friend reads. It says what they get, not only that it is free. */
export const inviteMessage = (origin: string, code: string) =>
  [
    "I'm preparing for JAMB with JAMB Prep. Join me and you can:",
    "",
    "• Practise real past questions, with explanations",
    "• Take mock exams like the real CBT",
    "• See your progress, topic by topic",
    "• Follow a study plan",
    "• Read topics step by step, in simple words",
    "• Climb the leaderboard",
    "",
    `It is free to start. Use my code ${code}: ${inviteLink(origin, code)}`,
  ].join("\n");

export const whatsappLink = (origin: string, code: string) => `https://wa.me/?text=${encodeURIComponent(inviteMessage(origin, code))}`;

export const points = (n: number) => n.toLocaleString("en-NG");
export const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;
