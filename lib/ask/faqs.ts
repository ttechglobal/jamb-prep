/**
 * Common questions, answered by us. Every fee, date and step here comes from a blog post in
 * lib/blog/posts.ts, which names its sources. Change both together, and recheck each UTME cycle.
 */
import type { Answer, Source } from "./types";

export type Faq = {
  id: string;
  /** Each group must be met by one of its words or phrases. More groups met means a closer match. */
  match: string[][];
  answer: Answer;
};

const SITE = "https://jambprep.examprepa1.online/blog";
const guide = (slug: string, title: string): Source => ({ title, url: `${SITE}/${slug}` });
const REGISTER = guide("how-to-register-for-jamb-utme-2027", "Our registration guide");
const SUBJECTS = guide("jamb-subject-combination", "Our subject guide");
const CONTACT = guide("how-to-change-jamb-sim-card-or-email-address", "Our phone and email guide");
const JAMB: Source = { title: "jamb.gov.ng", url: "https://www.jamb.gov.ng" };
const CHECKED = "Checked on 16 December 2026.";

export const FAQS: Faq[] = [
  {
    id: "fee",
    match: [["how much", "fee", "cost", "price", "amount"], ["form", "jamb", "utme", "registration", "register", "mock"]],
    answer: {
      text: "The 2027 JAMB form is ₦7,200 without the mock exam and ₦8,700 with it.",
      sections: [{ title: "Good to know", items: ["The fee covers the reading text, centre charges and bank charges.", "NCE or ND non-technology agriculture candidates pay ₦4,200."] }],
      note: CHECKED,
      sources: [REGISTER, JAMB],
    },
  },
  {
    id: "dates",
    match: [["when", "date", "deadline", "close", "closing"], ["jamb", "utme", "registration", "register", "exam", "mock", "epin", "e pin", "form"]],
    answer: {
      text: "Key dates for the 2027 UTME",
      sections: [
        {
          title: "Dates",
          items: [
            "e-PIN sales: 3 December 2026 to 15 January 2027",
            "Registration: 7 December 2026 to 17 January 2027",
            "Last day to choose the mock: 20 December 2026",
            "Mock exam: 20 February 2027",
            "UTME: 15 to 25 March 2027",
          ],
        },
      ],
      note: CHECKED,
      sources: [REGISTER, JAMB],
    },
  },
  {
    id: "register",
    match: [["register", "registration"], ["how", "step", "steps", "process"]],
    answer: {
      text: "How to register for the 2027 UTME",
      sections: [
        {
          title: "Steps",
          items: [
            "Get your profile code: free on jamb.gov.ng, or send NIN, a space and your NIN to 55019 or 66019 (₦100).",
            "Optional and free: fill your details at prereg.jamb.gov.ng.",
            "Buy your e-PIN at a bank, NIPOST office, mobile money operator or approved outlet.",
            "Register at an accredited CBT centre. Your photograph and fingerprints are taken there.",
            "Check every line, approve it, then print your slip.",
          ],
        },
      ],
      note: "Registration closes on 17 January 2027. e-PIN sales close on 15 January.",
      sources: [REGISTER, JAMB],
    },
  },
  {
    id: "requirements-to-register",
    match: [["register", "registration"], ["need", "requirement", "requirements", "bring"]],
    answer: {
      text: "What you need to register",
      sections: [
        {
          title: "Have these ready",
          items: [
            "Your NIN, with the correct name, date of birth, gender and state",
            "Your own phone number, not used by another candidate",
            "Your own email address and its password",
            "Your O'level results, or register as awaiting result",
            "Your first and second choice of school and course",
          ],
        },
      ],
      note: "A wrong detail on your NIN must be corrected with NIMC before you register.",
      sources: [REGISTER],
    },
  },
  {
    id: "profile-code",
    match: [["profile code"]],
    answer: {
      text: "A profile code is a 10-character code tied to your NIN and phone number. You need it to buy your e-PIN and register.",
      sections: [
        {
          title: "Getting it",
          items: [
            "Free: choose Generate Profile Code on jamb.gov.ng.",
            "By SMS (₦100): send NIN, a space and your 11-digit NIN to 55019 or 66019.",
            "Lost it: send RESEND from the same number to 55019 or 66019.",
          ],
        },
      ],
      note: "Never share your profile code.",
      sources: [REGISTER, CONTACT],
    },
  },
  {
    id: "age",
    match: [["age", "years old", "underage", "under age", "at 14", "at 15", "i am 14", "i am 15", "im 15"]],
    answer: {
      text: "You should be 16 by 30 September 2027. A younger candidate can apply, but needs at least 80% in the UTME, post-UTME, SSCE and a further assessment.",
      note: CHECKED,
      sources: [REGISTER, JAMB],
    },
  },
  {
    id: "awaiting-result",
    match: [["waec", "neco", "olevel", "o level", "result"], ["before", "without", "awaiting", "not out", "never"]],
    answer: {
      text: "Yes. Register as awaiting result, then upload your result when it is released, before admission.",
      sources: [REGISTER],
    },
  },
  {
    id: "novel",
    match: [["novel", "reading text", "literature text", "set book"]],
    answer: {
      text: "The 2027 UTME novel is Wounds to Wings by Adekoya Samuel Ebunoluwa. Every candidate reads it, whatever their course.",
      note: "It is tested inside Use of English. You can read chapter summaries under Read in JAMB Prep.",
      sources: [REGISTER],
    },
  },
  {
    id: "exam-format",
    match: [["how many", "duration", "how long", "format", "marked"], ["question", "questions", "subject", "subjects", "exam", "utme", "jamb", "time", "hours"]],
    answer: {
      text: "The UTME is 180 questions in 2 hours, on a computer, marked over 400.",
      sections: [{ title: "Questions", items: ["Use of English: 60", "Each of your other three subjects: 40"] }],
      sources: [REGISTER],
    },
  },
  {
    id: "compulsory",
    match: [["compulsory", "must i", "is it necessary"], ["math", "maths", "mathematics", "english", "subject"]],
    answer: {
      text: "Only Use of English is compulsory. Your other three subjects, including Mathematics, depend on your course.",
      sources: [SUBJECTS],
    },
  },
  {
    id: "password",
    match: [["password"]],
    answer: {
      text: "Reset your JAMB password by SMS. No visit or affidavit is needed.",
      sections: [{ title: "Do this", items: ["From the number on your profile, send PASSWORD, a space and your email address to 55019 or 66019."] }],
      sources: [CONTACT],
    },
  },
  {
    id: "change-contact",
    match: [["change", "lost", "replace", "swap", "update"], ["email", "e mail", "phone number", "number", "sim"]],
    answer: {
      text: "Lost your SIM? Get a replacement of the same number first. If you cannot, you can change your number or email once, for a fee.",
      sections: [
        {
          title: "Steps",
          items: [
            "Get a court affidavit and scan it.",
            "Pay for SIM Swap/eMail Change at efacility.jamb.gov.ng.",
            "Go in person to a JAMB centre that offers the service.",
            "Verify your fingerprint, enter the new details and wait for the confirmation.",
          ],
        },
      ],
      note: "You can only do this once, so type carefully.",
      sources: [CONTACT],
    },
  },
  {
    id: "change-name",
    match: [["change", "correct", "wrong"], ["name", "date of birth", "gender"]],
    answer: {
      text: "JAMB takes your name, date of birth, gender and state from your NIN record. Correct them with NIMC before you register.",
      sources: [REGISTER],
    },
  },
  {
    id: "change-course",
    match: [["change", "correct", "correction", "wrong"], ["course", "institution", "school", "subject", "subjects", "exam town"]],
    answer: {
      text: "Course, school and subject changes are made through JAMB's correction service, not by SMS.",
      sections: [{ title: "Where", items: ["Check the dates and fee on efacility.jamb.gov.ng or ask at an accredited CBT centre."] }],
      note: "We have not yet checked this year's correction dates and fee, so confirm them with JAMB.",
      sources: [{ title: "JAMB e-Facility", url: "https://efacility.jamb.gov.ng" }, JAMB],
    },
  },
  {
    id: "cutoff",
    match: [["cut off", "cutoff", "score needed", "what score", "jamb score"]],
    answer: {
      text: "We do not have checked cut-off scores for schools yet, so we will not guess one.",
      sections: [
        {
          title: "There are three different scores",
          items: [
            "JAMB's national minimum, for admission in general",
            "The school's own minimum, to sit its post-UTME",
            "The course's cut-off, usually the highest, decided after post-UTME",
          ],
        },
      ],
      note: "Check the school's official website for the year you are applying, and aim well above last year's figure.",
      sources: [JAMB],
    },
  },
];
