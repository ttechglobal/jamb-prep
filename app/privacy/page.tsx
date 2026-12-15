import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What JAMB Prep collects, who can see it, and how to have it corrected or deleted.",
};

const WHATSAPP = "https://wa.me/2348163037314";

/** Says what the app really does. Change it in the same release as anything that collects or shows more. */
const SECTIONS: { title: string; intro?: string; items?: string[] }[] = [
  {
    title: "What we collect",
    items: [
      "Your account: a phone number or email address, and a password. The password is stored scrambled, so we cannot read it.",
      "Your profile: the name you give, your subjects and your target scores.",
      "Your practice: answers, scores, XP, streaks, study times, games and what you have read.",
      "How the app is used: which parts are opened, under a random number kept in your browser or phone.",
      "If you turn on reminders: the address your browser or phone gives us to send them to.",
      "If you pay, invite friends or redeem points: what was paid, and the phone number and network for airtime or data.",
      "If a school installs our offline app: the school's name, phone number, state and area, and how its computers are used.",
    ],
  },
  {
    title: "Why we use it",
    items: [
      "To run your account, mark your answers and save your progress.",
      "To give you Premium, rewards and reminders you asked for.",
      "To find what is not working and make the app better.",
      "To keep the app safe from misuse.",
    ],
  },
  {
    title: "Who can see it",
    intro: "We do not sell your information and we do not show adverts.",
    items: [
      "Other students: the leaderboard shows your first name, the first letter of your last name and your XP.",
      "A study partner you accept: your streak and whether you have practised.",
      "A friend or ambassador whose code you used: your first name, and whether you have practised or paid.",
      "A sponsoring organisation you joined: your full name, whether you have a sponsored place, when you joined and were last active, your streak, number of practice sessions and questions, scores by subject and mock results. Never your phone number, email or password.",
      "Us: the small team that runs JAMB Prep, to help you and look after the app.",
    ],
  },
  {
    title: "Services we rely on",
    intro: "These companies handle information for us, only to run the app. Our database is in Germany, and these services may process information outside Nigeria.",
    items: [
      "Supabase: accounts and the database.",
      "Vercel: the website, and visit counts that do not use cookies.",
      "Google Firebase and your browser's notification service: sending reminders.",
      "WhatsApp: when you choose to message us.",
    ],
  },
  {
    title: "What is kept on your device",
    intro: "The app stores a few things in your browser or phone so it works: your sign-in, a random visitor number, codes from invite links, and saved copies of pages for slow networks. Clearing your browser's data removes them.",
  },
  {
    title: "How long we keep it",
    intro: "We keep your account and practice while the account exists. When you ask us to delete it, we delete it within 30 days. Usage counts may remain, no longer linked to you.",
  },
  {
    title: "If you are under 18",
    intro: "Ask your parent or guardian before you create an account or join a sponsor, and only continue if they agree. A parent or guardian can ask us to see, correct or delete a child's information.",
  },
  {
    title: "Your choices",
    intro: "Under the Nigeria Data Protection Act 2023 you can ask to see your information, correct it, delete it, object to how it is used, or withdraw your agreement, including leaving a sponsoring organisation. Turn reminders off at any time in your settings or your phone. You can also complain to the Nigeria Data Protection Commission.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4 py-6">
      <Logo className="self-start" />
      <main className="flex-1 py-8">
        <h1 className="text-3xl font-semibold">Privacy</h1>
        <p className="mt-1 text-sm text-muted-foreground">JAMB Prep by Exam Prep A1. Last updated 15 December 2026.</p>
        {SECTIONS.map((section) => (
          <section key={section.title} className="mt-7">
            <h2 className="text-xl font-semibold">{section.title}</h2>
            {section.intro ? <p className="mt-2 leading-relaxed">{section.intro}</p> : null}
            {section.items ? (
              <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
        <section className="mt-7">
          <h2 className="text-xl font-semibold">Contact us</h2>
          <p className="mt-2 leading-relaxed">
            Message{" "}
            <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">
              JAMB Prep on WhatsApp (0816 303 7314)
            </a>
            . We may ask you to show the account is yours before we change or delete anything. If this page changes in an
            important way, we will say so in the app.
          </p>
        </section>
      </main>
    </div>
  );
}
