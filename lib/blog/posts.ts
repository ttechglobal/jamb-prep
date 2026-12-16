/**
 * The blog posts. Rules in ../jambprep-design/blog/SPEC.md: every fee, date and step needs a source,
 * press-only facts are marked, and each post is rechecked when a new UTME cycle opens.
 */
export type Section = {
  heading: string;
  text?: string[];
  steps?: string[];
  items?: string[];
  /** Two columns: what, then when or how much. */
  rows?: [string, string][];
  /** Something to be careful about, shown in a gold box. */
  note?: string;
};

export type Post = {
  slug: string;
  title: string;
  description: string;
  updated: string;
  topic: string;
  cover: "register" | "email" | "sim";
  /** The short answer, shown before anything else. */
  answer: string;
  sections: Section[];
  sources: { label: string; url: string }[];
};

const NOTICE = {
  label: "JAMB: notice on the sale of 2027 UTME application documents",
  url: "https://www.jamb.gov.ng/News",
};
const BULLETIN = {
  label: "JAMB Weekly Bulletin, 14 December 2026",
  url: "https://www.jamb.gov.ng/Bulletins",
};

export const POSTS: Post[] = [
  {
    slug: "how-to-register-for-jamb-utme-2027",
    title: "How to register for JAMB UTME 2027: step by step",
    description: "Profile code, e-PIN, fees, deadlines and what happens at the CBT centre for the 2027 UTME.",
    updated: "16 December 2026",
    topic: "Registration",
    cover: "register",
    answer:
      "Get a profile code with your NIN, buy your e-PIN with it, then finish at a JAMB-accredited CBT centre. Registration closes on 17 January 2027, and e-PIN sales close earlier, on 15 January.",
    sections: [
      {
        heading: "Dates to know",
        rows: [
          ["e-PIN sales", "3 Dec 2026 to 15 Jan 2027"],
          ["Registration", "7 Dec 2026 to 17 Jan 2027"],
          ["Last day to choose the mock", "20 Dec 2026"],
          ["Mock exam (optional)", "Sat 20 Feb 2027"],
          ["UTME", "15 to 25 March 2027"],
        ],
      },
      {
        heading: "Before you start",
        items: [
          "Your National Identification Number (NIN). Check that your name, date of birth, gender and state on it are correct. Mistakes must be fixed at NIMC before you register.",
          "A phone number that no other candidate has used with JAMB. Use your own SIM, and keep it: JAMB sends your codes to it.",
          "Your own email address, and make sure you can sign in to it.",
          "Your O'level results, if you have them.",
          "You should be 16 by 30 September 2027. Younger candidates can apply, but need at least 80% in the UTME, post-UTME, SSCE and a further assessment to qualify for a waiver.",
        ],
      },
      {
        heading: "The steps",
        steps: [
          "Get your profile code. Free: on jamb.gov.ng choose Generate Profile Code for Free, or use the pre-registration app at prereg.jamb.gov.ng. By SMS (₦100): send NIN, a space, then your 11-digit NIN to 55019 or 66019.",
          "Buy your e-PIN with the profile code, from a bank, NIPOST, a mobile money operator or another approved outlet. Decide before you pay whether you want the mock: JAMB gives no refund.",
          "Start your registration at prereg.jamb.gov.ng with your profile code and e-PIN. It is free, so do not pay a cybercafé to do it.",
          "Go to an accredited CBT centre. Choose your institutions, course and exam town, give your O'level details, and have your fingerprints and photograph taken.",
          "Check every entry before you confirm, then print your registration slip.",
        ],
      },
      {
        heading: "Fees",
        rows: [
          ["UTME without mock", "₦7,200"],
          ["UTME with mock", "₦8,700"],
        ],
        text: ["The fee already covers the reading text, the centre and the bank charges. The CBT centre should not ask you for more."],
      },
      {
        heading: "Mistakes to avoid",
        items: [
          "Using a phone number or email that belongs to another candidate, a friend or a cybercafé.",
          "Sharing your profile code, password or e-PIN.",
          "Registering as part of a school or group. JAMB does not allow it.",
          "Waiting until the last week, when your preferred exam town may be full.",
        ],
      },
      {
        heading: "The set novel",
        text: [
          "Every candidate is also tested on Wounds to Wings by Adekoya Samuel Ebunoluwa, whatever course they choose. Start reading it early.",
        ],
      },
    ],
    sources: [NOTICE, BULLETIN],
  },
  {
    slug: "how-to-change-jamb-email-address",
    title: "How to change your JAMB email address",
    description: "What to do if you can no longer open the email on your JAMB profile, and what you need before you pay.",
    updated: "16 December 2026",
    topic: "Email change",
    cover: "email",
    answer:
      "If you have lost access to the email on your profile, pay for the change on your JAMB e-Facility profile, then complete it at a designated JAMB centre. You can change your phone number at the same time. It can be done only once and there is a fee.",
    sections: [
      {
        heading: "Read this first",
        note: "News reports say JAMB reopened email and SIM changes on 21 September 2026. The steps below come from those reports, not from a JAMB page we could read, so confirm them with JAMB before you pay.",
        text: [
          "It is meant for people who have really lost access. If you only prefer another address, keep the one you have.",
        ],
      },
      {
        heading: "What you need",
        items: [
          "A court affidavit supporting the change, scanned so you can upload it.",
          "A way into your JAMB profile: your profile code, registration number or existing login.",
          "A new email address that is yours and that you can open.",
          "Money for JAMB's processing fee, paid through e-Facility.",
        ],
      },
      {
        heading: "The steps",
        steps: [
          "Sign in on JAMB's e-Facility portal, efacility.jamb.gov.ng, with your email address, registration number or profile code.",
          "Choose SIM Swap/eMail Change Payment and pay the fee shown.",
          "Go to a centre that offers the service: a JAMB Professional Test Centre or Professional Registration Centre, an accredited CBT centre or a JAMB state office.",
          "Open the SIM Swap/eMail Change quick link, enter your profile code or registered phone number and fetch your details.",
          "Let the officials verify your identity with your fingerprint.",
          "Choose email only, or both number and email. Enter the new details, upload the affidavit and click Update.",
          "Wait for the confirmation message before you leave.",
          "Check the new address letter by letter before you submit. You may not get a second chance.",
        ],
      },
      {
        heading: "Stay safe",
        text: ["Do not give your password or profile code to anyone online who offers to change it for you."],
      },
    ],
    sources: [
      {
        label: "Leadership: how to change your JAMB SIM card or email address",
        url: "https://leadership.ng/how-to-change-your-jamb-sim-card-or-email-address-step-by-step-guide-for-utme-candidates/",
      },
      {
        label: "DGR News: JAMB lifts ban on SIM swap and email changes",
        url: "https://dgrnews.com.ng/jamb-lifts-ban-on-sim-swap-email-changes-for-candidates/",
      },
      {
        label: "Vreporters: the one-time SIM and email change service, step by step",
        url: "https://www.vreporters.com/2026/09/jamb-opens-one-time-sim-email-change-service-for-candidates-who-lost-access-step-by-step-guide/",
      },
    ],
  },
  {
    slug: "lost-jamb-registration-sim",
    title: "Lost the SIM you registered with for JAMB? What to do",
    description: "Get your number back, retrieve your profile code or e-PIN, or request a change of phone number.",
    updated: "16 December 2026",
    topic: "Phone number",
    cover: "sim",
    answer:
      "First try to get the same number back from your network (a SIM replacement). Then your codes work as before. If you cannot, JAMB lets you request a change of number, once, for a fee.",
    sections: [
      {
        heading: "Try a SIM replacement first",
        text: [
          "Visit your network provider with a valid ID and ask for a replacement of the same number. It keeps your JAMB profile exactly as it is and saves your one-time change.",
        ],
      },
      {
        heading: "Once the number is working again",
        items: [
          "Lost profile code: text RESEND from that number to 55019 or 66019.",
          "Lost e-PIN after paying: text UTMEPIN from that number to 55019 or 66019.",
          "Forgotten profile password: text PASSWORD, a space, then your email address, from that number to 55019 or 66019.",
        ],
      },
      {
        heading: "If you cannot get the number back",
        steps: [
          "Get a court affidavit supporting the change, and scan it.",
          "Sign in on efacility.jamb.gov.ng with your email address, registration number or profile code, choose SIM Swap/eMail Change Payment and pay the fee shown.",
          "Go to a centre that offers the service: a JAMB Professional Test Centre or Professional Registration Centre, an accredited CBT centre or a JAMB state office.",
          "Open the SIM Swap/eMail Change quick link, enter your profile code or old phone number, fetch your details and verify your fingerprint.",
          "Choose number only, or both number and email. Enter a number no other candidate has used, upload the affidavit and click Update.",
          "Wait for the confirmation message before you leave.",
        ],
        note: "JAMB's 2027 notice confirms that the number can be changed after a lost SIM, once, for a fee. The detailed steps come from news reports, so confirm them at the centre before you pay.",
      },
    ],
    sources: [
      NOTICE,
      {
        label: "Leadership: how to change your JAMB SIM card or email address",
        url: "https://leadership.ng/how-to-change-your-jamb-sim-card-or-email-address-step-by-step-guide-for-utme-candidates/",
      },
      {
        label: "Vreporters: the one-time SIM and email change service, step by step",
        url: "https://www.vreporters.com/2026/09/jamb-opens-one-time-sim-email-change-service-for-candidates-who-lost-access-step-by-step-guide/",
      },
    ],
  },
];

export const findPost = (slug: string) => POSTS.find((p) => p.slug === slug);

export function readMinutes(post: Post) {
  const words = [post.answer, ...post.sections.flatMap((s) => [...(s.text ?? []), ...(s.steps ?? []), ...(s.items ?? []), ...(s.rows?.flat() ?? []), s.note ?? ""])]
    .join(" ")
    .split(/\s+/).length;
  return Math.max(1, Math.round(words / 180));
}

export const sectionId = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
