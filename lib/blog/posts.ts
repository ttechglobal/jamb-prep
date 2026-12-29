/**
 * The blog posts. Rules in ../jambprep-design/blog/SPEC.md: every fee, date and step needs a source,
 * and each post is rechecked when a new UTME cycle opens.
 * Text may use **bold** and [label](https://link).
 */
export type Section = {
  heading: string;
  text?: string[];
  /** Numbered steps, each with its own short title. */
  steps?: { title: string; text: string }[];
  /** Things to have ready, shown with ticks. */
  checks?: string[];
  items?: string[];
  /** Two columns: what, then when or how much. */
  rows?: [string, string][];
  /** A tip or warning in a gold box. */
  tip?: string;
};

export type Post = {
  slug: string;
  title: string;
  /** The page title Google shows. */
  seoTitle: string;
  description: string;
  published: string;
  updated: string;
  topic: string;
  cover: "register" | "subjects" | "sim";
  intro: string[];
  sections: Section[];
  /** Questions as people type them into Google. */
  faqs: { q: string; a: string }[];
  sources: { label: string; url: string }[];
};

export const SITE = "https://jambprep.examprepa1.online";

export const POSTS: Post[] = [
  {
    slug: "how-to-register-for-jamb-utme-2027",
    title: "JAMB 2027 Registration: The Complete Step-by-Step Guide",
    seoTitle: "JAMB Registration 2027: Steps, Fees, Profile Code and Deadline",
    description:
      "How to register for JAMB UTME 2027: get your profile code, buy your e-PIN, register at a CBT centre. Fees, dates, requirements and mistakes to avoid.",
    published: "2026-12-16",
    updated: "2026-12-16",
    topic: "Registration",
    cover: "register",
    intro: [
      "JAMB registration for 2027 is open, and it closes on **17 January 2027**. It is not hard. Most of the problems candidates have come from a wrong detail, the wrong subjects or waiting too late.",
      "This guide takes you from your NIN to your printed slip, one step at a time. Read it once before you pay for anything.",
    ],
    sections: [
      {
        heading: "Important dates and fees",
        rows: [
          ["e-PIN sales", "3 Dec 2026 to 15 Jan 2027"],
          ["Registration", "7 Dec 2026 to 17 Jan 2027"],
          ["Last day to choose the mock", "20 Dec 2026"],
          ["Mock exam", "20 Feb 2027"],
          ["UTME", "15 to 25 March 2027"],
          ["Form without mock", "₦7,200"],
          ["Form with mock", "₦8,700"],
        ],
        text: ["The fee covers the reading text, centre charges and bank charges. Candidates for NCE or ND non-technology agriculture programmes pay ₦4,200."],
        tip: "**Want the mock?** Choose it when you pay, and do it by 20 December 2026. JAMB does not refund the fee.",
      },
      {
        heading: "JAMB 2027 registration requirements",
        checks: [
          "**Your NIN.** Check the name, date of birth, gender and state on it. JAMB copies these from NIMC.",
          "**Your own phone number**, one that no other candidate has used with JAMB. Keep it active.",
          "**Your own email address** and its password.",
          "**Your O'level results.** If you are still waiting for them, you can register as awaiting result.",
          "**Your first and second choice** of institution and course.",
          "**Your age.** You should be 16 by 30 September 2027. A younger candidate needs at least 80% in the UTME, post-UTME, SSCE and a further assessment.",
        ],
        tip: "Is a detail on your NIN wrong? Correct it with NIMC **before** you register.",
      },
      {
        heading: "How to register, step by step",
        steps: [
          {
            title: "Get your profile code",
            text: "**Free:** choose Generate Profile Code on [jamb.gov.ng](https://www.jamb.gov.ng), or use the pre-registration service. **By SMS (₦100):** send NIN, a space and your 11-digit NIN to **55019** or **66019**, like this: NIN 12345678901. A 10-character code comes back to that number.",
          },
          {
            title: "Fill your details at home (optional, free)",
            text: "Go to [prereg.jamb.gov.ng](https://prereg.jamb.gov.ng) on your phone, choose UTME and sign in with your NIN and profile code. Check your details, add your O'level results and declare any past admission. Do not pay anyone to do this.",
          },
          {
            title: "Buy your e-PIN",
            text: "Take your profile code to a bank, NIPOST office, mobile money operator or another approved outlet. Payment is cashless.",
          },
          {
            title: "Register at an accredited CBT centre",
            text: "Go with your profile code and e-PIN. Your photograph and ten fingerprints are taken, and you confirm your institutions, course, subjects and exam town. Use only a [JAMB-accredited centre](https://centres.jamb.gov.ng/public.php).",
          },
          {
            title: "Check everything, then print your slip",
            text: "Read every line on the screen before you approve it with your fingerprint. Print your registration slip and keep it safe.",
          },
        ],
      },
      {
        heading: "Choose your four subjects correctly",
        text: [
          "You sit four subjects. **Use of English is compulsory.** The other three depend on your course, and a wrong combination can cost you admission even with a high score.",
          "See our [subject combination guide](/blog/jamb-subject-combination), then check yours on [IBASS](https://ibass.jamb.gov.ng), JAMB's official brochure. Pick your institution and course, and it shows the UTME subjects and the O'level credits you need. Trust IBASS over any list shared on WhatsApp.",
        ],
      },
      {
        heading: "Mistakes to avoid",
        items: [
          "**Registering late.** Centres get crowded and your preferred exam town may fill up.",
          "**Choosing the wrong subjects** because a friend chose them.",
          "**Using someone else's phone number or email**, including a cybercafé's.",
          "**Sharing your profile code, password or e-PIN.**",
          "**Looking for shortcuts.** Nobody can sell you a score or an admission.",
          "**Not studying.** Registration is only the start.",
        ],
      },
      {
        heading: "After you register",
        text: [
          "The UTME is taken on a computer: **180 questions in 2 hours**, marked over 400. English has 60 questions and each other subject has 40.",
          "English also tests the set novel, **Wounds to Wings** by Adekoya Samuel Ebunoluwa. Every candidate reads it, whatever their course.",
          "Practise on a screen before March, so the clock and the computer do not surprise you.",
        ],
      },
    ],
    faqs: [
      { q: "How much is the JAMB form for 2027?", a: "₦7,200 without the mock exam and ₦8,700 with it." },
      { q: "When will JAMB registration close?", a: "Registration closes on 17 January 2027. e-PIN sales close earlier, on 15 January." },
      { q: "Can I register for JAMB with my phone?", a: "You can fill your details on your phone at prereg.jamb.gov.ng. You must still finish at an accredited CBT centre, because your fingerprints and photograph are taken there." },
      { q: "How do I get my profile code again?", a: "Send RESEND from the number you used to 55019 or 66019." },
      { q: "Can I register without my O'level result?", a: "Yes, if you are still waiting for it. Upload it when it is released, before admission." },
      { q: "When is the 2027 UTME?", a: "From 15 to 25 March 2027." },
      { q: "What is a JAMB profile code?", a: "A 10-character code tied to your NIN and phone number. You need it to buy your e-PIN and register." },
      { q: "Can I write JAMB at 15?", a: "You can apply. To get an age waiver you need at least 80% in the UTME, post-UTME, SSCE and a further assessment." },
      { q: "Can I write JAMB before WAEC?", a: "Yes. Register as awaiting result, and upload your result when it is released." },
      { q: "What is the JAMB novel for 2027?", a: "Wounds to Wings by Adekoya Samuel Ebunoluwa." },
    ],
    sources: [
      { label: "JAMB: news and notices for 2027", url: "https://www.jamb.gov.ng/News" },
      { label: "JAMB Weekly Bulletin, 14 December 2026", url: "https://www.jamb.gov.ng/Bulletins" },
      { label: "Legit.ng: how to register for the 2027 UTME", url: "https://www.legit.ng/education/1745347-how-register-2027-utme-jamb-begins-registration/" },
      { label: "The News Chronicle: five mistakes JAMB says to avoid", url: "https://thenews-chronicle.com/2027-utme-jamb-lists-5-mistakes-candidates-must-avoid-before-examination/" },
    ],
  },
  {
    slug: "jamb-subject-combination",
    title: "JAMB Subject Combination 2027: How to Choose the Right One",
    seoTitle: "JAMB Subject Combination 2027 for All Popular Courses",
    description:
      "JAMB subject combination for Medicine, Nursing, Law, Computer Science, Accounting, Engineering, Mass Communication and more, plus how to check yours on IBASS.",
    published: "2026-12-16",
    updated: "2026-12-16",
    topic: "Subjects",
    cover: "subjects",
    intro: [
      "You can score 300 and still miss admission if you sit the **wrong four subjects**. The good news is that it takes about five minutes to get it right.",
      "Here are the combinations for popular courses, and the way to confirm yours for the school you want.",
    ],
    sections: [
      {
        heading: "How JAMB subjects work",
        text: [
          "You sit **four subjects**. **Use of English** is compulsory for everyone. The other three depend on your course.",
          "Your **O'level subjects** are a separate check. You usually need five credits, and they must match your course too.",
        ],
      },
      {
        heading: "Science and health courses",
        text: ["These are the three subjects you add to Use of English:"],
        rows: [
          ["Medicine and Surgery", "Biology, Chemistry, Physics"],
          ["Nursing Science", "Biology, Chemistry, Physics"],
          ["Pharmacy", "Physics, Chemistry, Biology"],
          ["Medical Laboratory Science", "Biology, Chemistry, Physics"],
          ["Computer Science", "Mathematics, Physics, and Chemistry or Biology"],
          ["Civil Engineering", "Mathematics, Physics, Chemistry"],
          ["Electrical Engineering", "Mathematics, Physics, Chemistry"],
          ["Mechanical Engineering", "Mathematics, Physics, Chemistry"],
        ],
      },
      {
        heading: "Arts, management and social science courses",
        rows: [
          ["Law", "Any three Arts or Social Science subjects"],
          ["Accounting", "Mathematics, Economics, and one of Financial Accounting, Geography, Government or Biology"],
          ["Business Administration", "Mathematics, Economics, and one more subject"],
          ["Mass Communication", "Literature, and two Arts or Social Science subjects"],
          ["Political Science", "Government, Economics or Geography, and one of History, Literature or CRS/IRS"],
          ["English Language", "Literature, and two of CRS/IRS, French, History, Government or a Nigerian language"],
        ],
        tip: "These are the combinations the **University of Lagos** lists on JAMB's IBASS, checked on 16 December 2026. Other schools can differ, so confirm yours before you register.",
      },
      {
        heading: "How to check your combination on IBASS",
        steps: [
          { title: "Open IBASS", text: "Go to [ibass.jamb.gov.ng](https://ibass.jamb.gov.ng/brochure-by-institution) and choose Brochure by institution. It is free." },
          { title: "Find your school", text: "Type its name and tap **View Courses**." },
          { title: "Find your course", text: "Search for it and tap **View Details**." },
          { title: "Read two columns", text: "**Subjects** is what you sit in the UTME. **O'level Requirements** is what your WAEC or NECO result must have." },
          { title: "Check your second choice too", text: "Do the same for every school on your list, and make sure your four subjects work for all of them." },
        ],
      },
      {
        heading: "How to choose when you have options",
        checks: [
          "Pick a subject you **studied in senior secondary school**.",
          "Pick the one you **score highest in** when you practise, not the one your friend chose.",
          "Make sure it is accepted by **both** your first and second choice.",
          "Check the school's special notes. Some do not accept certain subjects. Lagos, for example, takes only one of Economics, Commerce or Accounting for Law.",
        ],
        text: ["Before you approve your registration with your fingerprint, read the four subjects on the screen one more time. Then [follow our registration guide](/blog/how-to-register-for-jamb-utme-2027)."],
      },
    ],
    faqs: [
      { q: "What is the JAMB subject combination for Medicine?", a: "Use of English, Biology, Chemistry and Physics." },
      { q: "What is the JAMB subject combination for Nursing?", a: "Use of English, Biology, Chemistry and Physics." },
      { q: "What is the JAMB subject combination for Law?", a: "Use of English and any three Arts or Social Science subjects. Literature in English is needed at O'level, and many candidates sit it in the UTME too." },
      { q: "What is the JAMB subject combination for Computer Science?", a: "Use of English, Mathematics, Physics, and Chemistry or Biology at the University of Lagos. Other schools may accept other subjects." },
      { q: "What is the JAMB subject combination for Accounting?", a: "Use of English, Mathematics, Economics and one more subject, such as Financial Accounting or Government." },
      { q: "Is Mathematics compulsory in JAMB?", a: "No. Only Use of English is compulsory. Mathematics depends on your course." },
    ],
    sources: [
      { label: "JAMB IBASS: brochure by institution (University of Lagos)", url: "https://ibass.jamb.gov.ng/brochure-by-institution" },
    ],
  },
  {
    slug: "how-to-change-jamb-sim-card-or-email-address",
    title: "How to Change Your JAMB Email Address, Phone Number or Password",
    seoTitle: "How to Change JAMB Email, Phone Number and Password (2027)",
    description:
      "How to change your JAMB email address or phone number after a lost SIM, and reset your JAMB password by SMS. Requirements, steps and answers.",
    published: "2026-12-16",
    updated: "2026-12-16",
    topic: "Phone and email",
    cover: "sim",
    intro: [
      "Your phone number and email are the keys to your JAMB profile. Your profile code, e-PIN and messages all come through them, so losing one can lock you out.",
      "The good news: JAMB lets you change your number, your email address or both. You pay online, then finish at a JAMB centre. **You can only do it once**, so take your time.",
    ],
    sections: [
      {
        heading: "Lost your SIM? Try this first",
        text: ["Ask your network provider for a **SIM replacement** of the same number. If you get it back, you do not need to change anything, and you keep your one chance. Then use these, sending from that number to **55019** or **66019**:"],
        rows: [
          ["Lost profile code", "RESEND"],
          ["Lost e-PIN", "UTMEPIN"],
          ["Forgot password", "PASSWORD, space, your email"],
        ],
      },
      {
        heading: "How to change your JAMB password by SMS",
        text: [
          "A password needs no visit and no affidavit. From the number on your profile, text **PASSWORD**, a space and your email address to **55019** or **66019**.",
          "For example: PASSWORD yourname@gmail.com",
        ],
      },
      {
        heading: "Who can change their number or email",
        checks: [
          "You lost the SIM you used for JAMB, or it was stolen or damaged, and you cannot get the number back.",
          "You can no longer open the email address on your profile.",
          "You have another genuine reason to update one or both.",
        ],
      },
      {
        heading: "What you need",
        checks: [
          "Your **profile code, registration number** or existing login.",
          "The **new phone number or email address**. It must be yours, and no other candidate should have used it.",
          "A **court affidavit**, scanned so it can be uploaded.",
          "Money for JAMB's **processing fee**, paid through e-Facility.",
        ],
      },
      {
        heading: "How to change it, step by step",
        steps: [
          { title: "Sign in to e-Facility", text: "Go to [efacility.jamb.gov.ng](https://efacility.jamb.gov.ng) and sign in with your email address, registration number or profile code." },
          { title: "Pay for the service", text: "On your dashboard, choose **SIM Swap/eMail Change Payment** and pay the fee shown." },
          { title: "Visit a JAMB centre", text: "Go to a Professional Test Centre, Professional Registration Centre, accredited CBT centre or JAMB state office that offers the service." },
          { title: "Fetch your details", text: "At the centre, open the **SIM Swap/eMail Change** quick link, enter your profile code or old phone number and click Fetch Details." },
          { title: "Verify your fingerprint", text: "Officials confirm it is really you before anything changes. You have to be there in person." },
          { title: "Enter the new details", text: "Choose number, email or both. Type them carefully and upload your affidavit." },
          { title: "Submit and confirm", text: "Click **Update**, and wait for the confirmation message before you leave." },
        ],
        tip: "Read the new number and email aloud, one character at a time, before you click Update. There is no second chance.",
      },
      {
        heading: "Protect your account",
        items: [
          "Never give your password or profile code to anyone online who offers to do the change for you.",
          "Save your new number and email password somewhere safe.",
          "Do it early. Do not wait until exam slips are being printed.",
        ],
      },
    ],
    faqs: [
      { q: "Can I change my JAMB email by SMS?", a: "No. SMS can reset your password, but an email change is paid for on e-Facility and completed at a JAMB centre." },
      { q: "How do I change my name on JAMB?", a: "JAMB takes your name from your NIN record. Correct it with NIMC before you register." },
      { q: "Can I change my JAMB phone number?", a: "Yes, once, for a fee. Pay on e-Facility and complete it at a JAMB centre." },
      { q: "Can I change my SIM and email at the same time?", a: "Yes. You can change the number, the email address or both in the same visit." },
      { q: "How much does it cost?", a: "The fee is shown on e-Facility when you choose SIM Swap/eMail Change Payment." },
      { q: "Can I do it from home?", a: "No. You can pay online, but your fingerprint must be checked at a centre." },
      { q: "Do I need an affidavit?", a: "Yes. Get a court affidavit and scan it before you go." },
      { q: "How do I retrieve my JAMB profile code?", a: "Send RESEND to 55019 or 66019 from the number you used to get it." },
    ],
    sources: [
      { label: "JAMB: notice on the 2027 UTME (change of phone number)", url: "https://www.jamb.gov.ng/News" },
      {
        label: "Leadership: how to change your JAMB SIM card or email address",
        url: "https://leadership.ng/how-to-change-your-jamb-sim-card-or-email-address-step-by-step-guide-for-utme-candidates/",
      },
    ],
  },
];

export const findPost = (slug: string) => POSTS.find((p) => p.slug === slug);

export const longDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(Date.parse(iso));

export function readMinutes(post: Post) {
  const words = JSON.stringify([post.intro, post.sections, post.faqs]).split(/\s+/).length;
  return Math.max(1, Math.round(words / 190));
}

export const sectionId = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
