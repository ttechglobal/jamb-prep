// The emails JAMB Prep sends. Every one shares one layout; each returns { subject, html, text }.
// No framework imports, so they can be tested on their own.

export interface Email {
  subject: string;
  html: string;
  text: string;
}

const GREEN = "#15803D";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function button(label: string, href: string) {
  return `<p style="margin:24px 0"><a href="${esc(href)}" style="display:inline-block;background:${GREEN};color:#ffffff;padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:700;font-size:16px">${esc(label)}</a></p>`;
}

/** `footer` is the small grey print: why they got this, and for marketing, the unsubscribe link. */
function layout(heading: string, body: string, footer: string) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;padding:24px 12px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#18181b">
<div style="max-width:520px;margin:auto;background:#ffffff;border-radius:16px;padding:28px">
<p style="margin:0 0 18px;font-size:18px;font-weight:800;color:${GREEN}">JAMB Prep</p>
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">${esc(heading)}</h1>
<div style="font-size:16px;line-height:1.55">${body}</div>
</div>
<p style="max-width:520px;margin:14px auto 0;font-size:12px;line-height:1.5;color:#71717a;text-align:center">${footer}</p>
</body></html>`;
}

const reason = (why: string) => esc(why);

/** Sign-up confirmation, from Supabase's Send Email hook. */
export function confirmSignup(link: string): Email {
  return {
    subject: "Confirm your JAMB Prep account",
    html: layout(
      "Welcome to JAMB Prep",
      `<p>Press the button to confirm your email and finish creating your account.</p>${button("Confirm my email", link)}<p style="color:#52525b;font-size:14px">If the button doesn't work, copy this link into your browser:<br>${esc(link)}</p>`,
      reason("You are getting this because someone signed up to JAMB Prep with this email. If it wasn't you, ignore it."),
    ),
    text: `Welcome to JAMB Prep. Confirm your email to finish creating your account:\n${link}\n\nIf it wasn't you, ignore this email.`,
  };
}

export function resetPassword(link: string): Email {
  return {
    subject: "Reset your JAMB Prep password",
    html: layout(
      "Reset your password",
      `<p>Press the button to choose a new password. Your account and premium stay exactly as they are.</p>${button("Choose a new password", link)}<p style="color:#52525b;font-size:14px">The link works once and runs out soon.</p>`,
      reason("You are getting this because a password reset was asked for on this email. If it wasn't you, ignore it and your password stays the same."),
    ),
    text: `Choose a new password for JAMB Prep:\n${link}\n\nThe link works once and runs out soon. If you didn't ask for this, ignore this email.`,
  };
}

export function resetAmbassadorPassword(link: string): Email {
  return {
    subject: "Reset your JAMB Prep ambassador password",
    html: layout(
      "Reset your password",
      `<p>Press the button to choose a new password for your ambassador account. Your link, code and earnings stay as they are.</p>${button("Choose a new password", link)}<p style="color:#52525b;font-size:14px">The link works once and runs out in an hour.</p>`,
      reason("You are getting this because a password reset was asked for on this ambassador email. If it wasn't you, ignore it and your password stays the same."),
    ),
    text: `Choose a new password for your JAMB Prep ambassador account:\n${link}\n\nThe link works once and runs out in an hour. If you didn't ask for this, ignore this email.`,
  };
}

export function confirmEmailChange(link: string): Email {
  return {
    subject: "Confirm your email for JAMB Prep",
    html: layout(
      "Confirm your email",
      `<p>Press the button to confirm this email address for your JAMB Prep account.</p>${button("Confirm my email", link)}`,
      reason("You are getting this because this email was added to a JAMB Prep account. If it wasn't you, ignore it."),
    ),
    text: `Confirm this email for your JAMB Prep account:\n${link}\n\nIf it wasn't you, ignore this email.`,
  };
}

export function welcomeStudent(name: string | null, practiseUrl: string): Email {
  const hi = name ? `Hi ${esc(name)},` : "Hi,";
  return {
    subject: "You're in. Here's how to start",
    html: layout(
      "Welcome to JAMB Prep",
      `<p>${hi}</p><p>Your account is ready. The best way to start is one short round: five questions, with the answer and an explanation after each.</p>${button("Practise now", practiseUrl)}<p>Come back a little each day. A streak of short rounds beats one long night before the exam.</p>`,
      reason("You are getting this because you created a JAMB Prep account."),
    ),
    text: `${name ? `Hi ${name},` : "Hi,"}\n\nYour account is ready. Start with one short round of five questions: ${practiseUrl}\n\nCome back a little each day.`,
  };
}

export function welcomeAmbassador(name: string, shareLink: string, code: string, dashboardUrl: string): Email {
  return {
    subject: "Welcome, ambassador. Your link is ready",
    html: layout(
      "You're a JAMB Prep ambassador",
      `<p>Hi ${esc(name)},</p><p>You earn 20% of what each student you bring in pays. Your personal link:</p><p style="word-break:break-all;background:#f4f4f5;padding:12px;border-radius:10px;font-weight:600">${esc(shareLink)}</p><p>Or share your code: <strong>${esc(code)}</strong></p>${button("Open my dashboard", dashboardUrl)}`,
      reason("You are getting this because you created a JAMB Prep ambassador account."),
    ),
    text: `Hi ${name},\n\nYou earn 20% of what each student you bring in pays.\nYour link: ${shareLink}\nYour code: ${code}\nDashboard: ${dashboardUrl}`,
  };
}

export function premiumOn(name: string | null, until: string, practiseUrl: string): Email {
  return {
    subject: "You're Premium. Thank you",
    html: layout(
      "Premium is on",
      `<p>${name ? `Hi ${esc(name)},` : "Hi,"}</p><p>We've confirmed your payment. Your Premium runs until <strong>${esc(until)}</strong>, with every mock exam and subject unlocked.</p>${button("Keep practising", practiseUrl)}`,
      reason("You are getting this because your JAMB Prep payment was confirmed."),
    ),
    text: `${name ? `Hi ${name},` : "Hi,"}\n\nWe've confirmed your payment. Premium runs until ${until}.\n${practiseUrl}`,
  };
}

export type PracticeVars = { name: string | null; streak: number; target: number | null; daysAway: number | null; practiseUrl: string; unsubscribeUrl: string };

/** The "time to practise" email. One wording is picked from what the student's situation is. */
export function practiceNudge(v: PracticeVars): Email {
  const hi = v.name ? `Hi ${esc(v.name)},` : "Hi,";
  const plainHi = v.name ? `Hi ${v.name},` : "Hi,";
  let subject: string;
  let heading: string;
  let line: string;
  if (v.streak >= 2) {
    subject = `Keep your ${v.streak}-day streak alive`;
    heading = `${v.streak} days in a row. Don't stop now`;
    line = "One short round today keeps your streak going. Five questions is enough.";
  } else if (v.daysAway !== null && v.daysAway >= 5) {
    subject = "Your JAMB practice is waiting";
    heading = "We saved your place";
    line = "A few days away is fine. One short round gets you back into it.";
  } else if (v.target) {
    subject = `Closer to ${v.target} today`;
    heading = `Your target is ${v.target}`;
    line = "Daily practice is how students reach it. Do one short round now.";
  } else {
    subject = "Time for today's JAMB practice";
    heading = "Time to practise";
    line = "Five questions, with an explanation after each. Ten minutes at most.";
  }
  return {
    subject,
    html: layout(
      heading,
      `<p>${hi}</p><p>${esc(line)}</p>${button("Practise now", v.practiseUrl)}`,
      `You are getting this because you have a JAMB Prep account. <a href="${esc(v.unsubscribeUrl)}" style="color:#71717a">Unsubscribe from practice emails</a>.`,
    ),
    text: `${plainHi}\n\n${line}\n\n${v.practiseUrl}\n\nUnsubscribe from practice emails: ${v.unsubscribeUrl}`,
  };
}
