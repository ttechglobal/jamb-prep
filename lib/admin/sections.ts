/** The admin menu and the tabs inside each item. A tab is a page with its own address. */
export type WaitingKey = "today" | "students" | "questions" | "money";

export interface Tab {
  href: string;
  label: string;
  /** Its number of waiting jobs, from admin_waiting. */
  count?: "resets" | "reports" | "pay";
}

export const TABS = {
  students: [
    { href: "/admin/users", label: "Everyone" },
    { href: "/admin/users/message", label: "To message" },
    { href: "/admin/password-resets", label: "Password help", count: "resets" },
    { href: "/admin/users/top", label: "Top students" },
  ],
  growth: [
    { href: "/admin/growth", label: "Where they come from" },
    { href: "/admin/ambassadors", label: "Ambassadors" },
    { href: "/admin/rewards", label: "Friends invited" },
  ],
  usage: [
    { href: "/admin/usage", label: "Parts of the app" },
    { href: "/admin/usage/shorts", label: "Shorts" },
    { href: "/admin/app", label: "Phone app" },
    { href: "/admin/usage/reading", label: "Reading" },
  ],
  questions: [
    { href: "/admin/study", label: "To check", count: "reports" },
    { href: "/admin/study/topics", label: "What to write next" },
    { href: "/admin/questions", label: "Coverage" },
    { href: "/admin/questions/topics", label: "Topic frequency" },
    { href: "/admin/questions/import", label: "Import" },
  ],
  money: [
    { href: "/admin/money", label: "To pay", count: "pay" },
    { href: "/admin/money/in", label: "Payments in" },
    { href: "/admin/money/out", label: "Paid out" },
  ],
  messages: [
    { href: "/admin/notifications", label: "Send now" },
    { href: "/admin/notifications/automatic", label: "Automatic" },
    { href: "/admin/emails", label: "Emails" },
    { href: "/admin/community", label: "Community plan" },
  ],
} satisfies Record<string, Tab[]>;

export type Section = keyof typeof TABS;
