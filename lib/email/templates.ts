// The emails JAMB Prep sends. Every one shares one branded layout; each returns { subject, html, text }.
// No framework imports, so they can be tested on their own. `site` is the live address with no trailing slash:
// it is where the logo is loaded from and where buttons lead.
//
// Brand (from app/globals.css): forest green #15803D with its darker edge #0F5C2C, deep green #14532D for the header,
// gold #FBBF24 for "Prep" and rewards, flame #EA580C for streaks, page #F5F9F6, text #17231C, border #DAE3DD.
// Email apps ignore most CSS, so this is plain tables with inline styles, and a web-safe fallback for the Fredoka headings.

export interface Email {
  subject: string;
  html: string;
  text: string;
}

const FONT = "'Plus Jakarta Sans','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const DISPLAY = "Fredoka,'Trebuchet MS','Segoe UI',Arial,sans-serif";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The green button with its darker bottom edge, like the buttons in the app. A table cell, so Outlook keeps its shape. */
function button(label: string, href: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px"><tr><td style="background:#15803D;border-radius:14px;border-bottom:4px solid #0F5C2C"><a href="${esc(href)}" style="display:inline-block;padding:15px 30px;font-family:${DISPLAY};font-size:17px;font-weight:600;letter-spacing:.2px;color:#ffffff;text-decoration:none">${esc(label)}</a></td></tr></table>`;
}

/** The fallback line under a button, for apps that block buttons. */
const linkFallback = (href: string) =>
  `<p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:#55655C">Button not working? Copy this address into your browser:<br><a href="${esc(href)}" style="color:#15803D;word-break:break-all">${esc(href)}</a></p>`;

type Tone = "gold" | "flame" | "sky" | "green";
const TONES: Record<Tone, [string, string]> = { gold: ["#FEF3C7", "#713F12"], flame: ["#FFEDD5", "#C2410C"], sky: ["#E0F2FE", "#0369A1"], green: ["#DCFCE7", "#14532D"] };

/** A soft coloured box for the one fact that matters, like a streak or an end date. */
function callout(tone: Tone, html: string) {
  const [bg, ink] = TONES[tone];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0"><tr><td style="background:${bg};border-radius:14px;padding:14px 18px;font-size:16px;line-height:1.5;font-weight:600;color:${ink}">${html}</td></tr></table>`;
}

const p = (html: string) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#17231C">${html}</p>`;
const small = (html: string) => `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#55655C">${html}</p>`;

interface Layout {
  site: string;
  /** The inbox preview line shown beside the subject. */
  preview: string;
  heading: string;
  body: string;
  /** Why they got this email, in small print. */
  why: string;
  /** Marketing only: the unsubscribe link. */
  unsubscribeUrl?: string;
}

function layout({ site, preview, heading, body, why, unsubscribeUrl }: Layout) {
  const unsub = unsubscribeUrl
    ? `<br><a href="${esc(unsubscribeUrl)}" style="color:#55655C;text-decoration:underline">Unsubscribe from practice emails</a>`
    : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:#F5F9F6">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F5F9F6">${esc(preview)}${"&nbsp;&zwnj;".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F5F9F6"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:${FONT}">
<tr><td style="background:#14532D;border-radius:20px 20px 0 0;padding:20px 28px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle"><a href="${esc(site)}"><img src="${esc(site)}/icons/v2/icon-192.png" width="44" height="44" alt="" style="display:block;border:0;border-radius:10px"></a></td>
<td style="vertical-align:middle;padding-left:12px;font-family:${DISPLAY};font-size:22px;font-weight:600;color:#ffffff">JAMB <span style="color:#FBBF24">Prep</span></td>
</tr></table></td></tr>
<tr><td style="height:5px;background:#FBBF24;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="background:#ffffff;border:1px solid #DAE3DD;border-top:0;border-radius:0 0 20px 20px;padding:30px 28px 28px">
<h1 style="margin:0 0 16px;font-family:${DISPLAY};font-size:26px;line-height:1.25;font-weight:600;color:#17231C">${esc(heading)}</h1>
${body}
</td></tr>
<tr><td style="padding:18px 8px 0;text-align:center;font-size:12px;line-height:1.6;color:#55655C">
${why}${unsub}<br><a href="${esc(site)}" style="color:#55655C">JAMB Prep</a> &middot; Practise for JAMB, one short round at a time.
</td></tr>
</table></td></tr></table></body></html>`;
}

/** Sign-up confirmation, from Supabase's Send Email hook. */
export function confirmSignup(link: string, site: string): Email {
  return {
    subject: "Confirm your JAMB Prep account",
    html: layout({
      site,
      preview: "One tap to confirm your email and start practising.",
      heading: "Welcome to JAMB Prep",
      body:
        p("You're one tap away. Confirm your email to finish creating your account and start practising.") +
        button("Confirm my email", link) +
        linkFallback(link),
      why: "You got this because someone signed up to JAMB Prep with this email. If it wasn't you, ignore it and nothing happens.",
    }),
    text: `Welcome to JAMB Prep.\n\nConfirm your email to finish creating your account:\n${link}\n\nIf it wasn't you, ignore this email.\n\nJAMB Prep: ${site}`,
  };
}

export function resetPassword(link: string, site: string): Email {
  return {
    subject: "Reset your JAMB Prep password",
    html: layout({
      site,
      preview: "Choose a new password. Your account and progress are safe.",
      heading: "Reset your password",
      body:
        p("We got a request to reset the password on your JAMB Prep account. Press the button to choose a new one.") +
        button("Choose a new password", link) +
        callout("green", "Your account, progress and Premium stay exactly as they are.") +
        small("The link works once and runs out soon. If it has expired, ask for a new one on the sign-in page.") +
        linkFallback(link),
      why: "You got this because a password reset was asked for on this email. If it wasn't you, ignore it and your password stays the same.",
    }),
    text: `Reset your JAMB Prep password.\n\nChoose a new password:\n${link}\n\nYour account, progress and Premium stay as they are. The link works once and runs out soon. If you didn't ask for this, ignore this email.\n\nJAMB Prep: ${site}`,
  };
}

export function resetAmbassadorPassword(link: string, site: string): Email {
  return {
    subject: "Reset your JAMB Prep ambassador password",
    html: layout({
      site,
      preview: "Choose a new password for your ambassador account.",
      heading: "Reset your password",
      body:
        p("We got a request to reset the password on your ambassador account. Press the button to choose a new one.") +
        button("Choose a new password", link) +
        callout("green", "Your link, code and earnings stay exactly as they are.") +
        small("The link works once and runs out in an hour.") +
        linkFallback(link),
      why: "You got this because a password reset was asked for on this ambassador email. If it wasn't you, ignore it and your password stays the same.",
    }),
    text: `Reset your JAMB Prep ambassador password.\n\nChoose a new password:\n${link}\n\nYour link, code and earnings stay as they are. The link works once and runs out in an hour. If you didn't ask for this, ignore this email.\n\nJAMB Prep: ${site}`,
  };
}

export function confirmEmailChange(link: string, site: string): Email {
  return {
    subject: "Confirm your email for JAMB Prep",
    html: layout({
      site,
      preview: "Confirm this email address for your JAMB Prep account.",
      heading: "Confirm your email",
      body: p("Press the button to confirm this email address for your JAMB Prep account.") + button("Confirm my email", link) + linkFallback(link),
      why: "You got this because this email was added to a JAMB Prep account. If it wasn't you, ignore it.",
    }),
    text: `Confirm this email for your JAMB Prep account:\n${link}\n\nIf it wasn't you, ignore this email.\n\nJAMB Prep: ${site}`,
  };
}

export function welcomeStudent(name: string | null, site: string, freeUntil?: string): Email {
  const practise = `${site}/practice`;
  const free = freeUntil ? `Premium is free for you until ${freeUntil}. Try everything.` : "";
  return {
    subject: "You're in. Start with five questions",
    html: layout({
      site,
      preview: "Your account is ready. One short round is the best way to begin.",
      heading: name ? `Welcome, ${name}` : "Welcome to JAMB Prep",
      body:
        p("Your account is ready. The best way to begin is one short round: five questions, with the answer and a clear explanation after each.") +
        button("Practise now", practise) +
        (free ? callout("green", esc(free)) : "") +
        callout("gold", "Little and often wins. A streak of short rounds beats one long night before the exam.") +
        small("Pick your subjects, set a target score and see your progress in the app any time."),
      why: "You got this because you created a JAMB Prep account.",
    }),
    text: `${name ? `Welcome, ${name}` : "Welcome to JAMB Prep"}.\n\nYour account is ready. Start with one short round of five questions:\n${practise}\n\n${free ? `${free}\n\n` : ""}Little and often wins: a streak of short rounds beats one long night before the exam.\n\nJAMB Prep: ${site}`,
  };
}

export function welcomeAmbassador(name: string, code: string, site: string): Email {
  const share = `${site}/r/${code}`;
  return {
    subject: "Welcome, ambassador. Your link is ready",
    html: layout({
      site,
      preview: "Share your link and earn 20% of what each student you bring in pays.",
      heading: `Welcome, ${name}`,
      body:
        p("You're now a JAMB Prep ambassador. You earn <strong>20%</strong> of what each student you bring in pays.") +
        callout("gold", `Your link<br><span style="font-size:15px;font-weight:700;word-break:break-all">${esc(share)}</span><br><span style="font-size:14px;font-weight:600">Your code: ${esc(code)}</span>`) +
        p("Send the link on WhatsApp, or give friends the code to type when they sign up.") +
        button("Open my dashboard", `${site}/ambassador`),
      why: "You got this because you created a JAMB Prep ambassador account.",
    }),
    text: `Welcome, ${name}.\n\nYou earn 20% of what each student you bring in pays.\nYour link: ${share}\nYour code: ${code}\nDashboard: ${site}/ambassador\n\nJAMB Prep: ${site}`,
  };
}

export function premiumOn(name: string | null, until: string, site: string): Email {
  return {
    subject: "You're Premium. Thank you",
    html: layout({
      site,
      preview: `Your payment is confirmed. Premium runs until ${until}.`,
      heading: name ? `You're Premium, ${name}` : "You're Premium",
      body:
        p("Thank you. We've confirmed your payment, and everything is unlocked: every mock exam and subject.") +
        callout("gold", `Premium runs until ${esc(until)}`) +
        button("Keep practising", `${site}/practice`) +
        small("Paying again before it ends adds the new months on top."),
      why: "You got this because your JAMB Prep payment was confirmed.",
    }),
    text: `${name ? `You're Premium, ${name}` : "You're Premium"}.\n\nWe've confirmed your payment. Premium runs until ${until}, with every mock exam and subject unlocked.\n${site}/practice\n\nJAMB Prep: ${site}`,
  };
}

export type PracticeVars = { name: string | null; streak: number; target: number | null; daysAway: number | null; site: string; unsubscribeUrl: string };

/** The "time to practise" email. One wording is picked from the student's situation. */
export function practiceNudge(v: PracticeVars): Email {
  const practise = `${v.site}/practice`;
  const hi = v.name ? `Hi ${esc(v.name)},` : "Hi,";
  const plainHi = v.name ? `Hi ${v.name},` : "Hi,";
  let subject: string;
  let heading: string;
  let line: string;
  let chip: string | null = null;
  let plainChip = "";
  if (v.streak >= 2) {
    subject = `Keep your ${v.streak}-day streak alive`;
    heading = "Don't break the chain";
    line = "One short round today keeps your streak going. Five questions is enough.";
    chip = callout("flame", `${v.streak}-day streak. Practise today to make it ${v.streak + 1}.`);
    plainChip = `${v.streak}-day streak: practise today to make it ${v.streak + 1}.\n\n`;
  } else if (v.daysAway !== null && v.daysAway >= 5) {
    subject = "Your JAMB practice is waiting";
    heading = "We saved your place";
    line = "A few days away is fine. One short round gets you straight back into it.";
  } else if (v.target) {
    subject = `Closer to ${v.target} today`;
    heading = "Today moves you closer";
    line = "Daily practice is how students reach their target. Do one short round now.";
    chip = callout("gold", `Your target: ${v.target}`);
    plainChip = `Your target: ${v.target}\n\n`;
  } else {
    subject = "Time for today's JAMB practice";
    heading = "Time to practise";
    line = "Five questions, with an explanation after each. Ten minutes at most.";
  }
  return {
    subject,
    html: layout({
      site: v.site,
      preview: line,
      heading,
      body: p(hi) + p(esc(line)) + (chip ?? "") + button("Practise now", practise),
      why: "You got this because you have a JAMB Prep account.",
      unsubscribeUrl: v.unsubscribeUrl,
    }),
    text: `${plainHi}\n\n${line}\n\n${plainChip}${practise}\n\nUnsubscribe from practice emails: ${v.unsubscribeUrl}`,
  };
}

/** Every email with sample details, for the admin preview page. */
export function samples(site: string): { name: string; email: Email }[] {
  const link = `${site}/reset-password#sample`;
  const nudge = { name: "Ada", streak: 0, target: null, daysAway: null, site, unsubscribeUrl: `${site}/unsubscribe?u=sample&t=sample` };
  return [
    { name: "Sign-up confirmation", email: confirmSignup(link, site) },
    { name: "Student password reset", email: resetPassword(link, site) },
    { name: "Ambassador password reset", email: resetAmbassadorPassword(link, site) },
    { name: "Email change", email: confirmEmailChange(link, site) },
    { name: "Welcome (student)", email: welcomeStudent("Ada", site) },
    { name: "Welcome (ambassador)", email: welcomeAmbassador("Ada", "AB12CD", site) },
    { name: "Premium confirmed", email: premiumOn("Ada", "18 June 2027", site) },
    { name: "Practice: streak", email: practiceNudge({ ...nudge, streak: 4 }) },
    { name: "Practice: target", email: practiceNudge({ ...nudge, target: 280 }) },
    { name: "Practice: coming back", email: practiceNudge({ ...nudge, daysAway: 9 }) },
    { name: "Practice: plain", email: practiceNudge(nudge) },
  ];
}
