import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import * as templates from "../lib/email/templates.ts";
import { unsubscribeToken, validUnsubscribe, validWebhook } from "../lib/email/tokens.ts";

test("an unsubscribe link only works for the student it was made for", () => {
  const t = unsubscribeToken("user-1", "secret");
  assert.ok(validUnsubscribe("user-1", t, "secret"));
  assert.ok(!validUnsubscribe("user-2", t, "secret"));
  assert.ok(!validUnsubscribe("user-1", t, "other-secret"));
  assert.ok(!validUnsubscribe("user-1", "", "secret"));
});

test("webhook signatures: accepts a good one, refuses tampering and old requests", () => {
  const raw = Buffer.from("a-test-key-0123456789");
  const secret = `v1,whsec_${raw.toString("base64")}`;
  const body = '{"user":{"email":"a@b.co"}}';
  const now = Date.now();
  const timestamp = String(Math.floor(now / 1000));
  const sign = (b) => createHmac("sha256", raw).update(`msg_1.${timestamp}.${b}`).digest("base64");
  const headers = { id: "msg_1", timestamp, signature: `v1,${sign(body)}` };
  assert.ok(validWebhook(body, headers, secret, now));
  assert.ok(!validWebhook(body + " ", headers, secret, now));
  assert.ok(!validWebhook(body, { ...headers, signature: "v1,AAAA" }, secret, now));
  assert.ok(!validWebhook(body, headers, secret, now + 10 * 60 * 1000));
  assert.ok(!validWebhook(body, { ...headers, signature: null }, secret, now));
});

test("a name can't inject HTML into an email", () => {
  const mail = templates.welcomeStudent('<script>alert(1)</script>', "https://x.test");
  assert.ok(!mail.html.includes("<script>"));
});

test("practice emails pick wording from the student's situation and always carry an unsubscribe link", () => {
  const base = { name: "Ada", streak: 0, target: null, daysAway: null, site: "https://x.test", unsubscribeUrl: "https://x.test/unsubscribe?u=1&t=2" };
  assert.match(templates.practiceNudge({ ...base, streak: 4 }).subject, /4-day streak/);
  assert.match(templates.practiceNudge({ ...base, daysAway: 9 }).subject, /waiting/);
  assert.match(templates.practiceNudge({ ...base, target: 280 }).subject, /280/);
  assert.match(templates.practiceNudge(base).subject, /practice/i);
  for (const v of [base, { ...base, streak: 3 }]) {
    const mail = templates.practiceNudge(v);
    assert.ok(mail.html.includes(base.unsubscribeUrl.replace("&", "&amp;")) && mail.text.includes(base.unsubscribeUrl));
  }
});

test("the ambassador reset email speaks to ambassadors, not students", () => {
  const mail = templates.resetAmbassadorPassword("https://x.test/ambassador/reset?token=abc", "https://x.test");
  assert.match(mail.subject, /ambassador/i);
  assert.ok(!/premium/i.test(mail.html));
  assert.ok(mail.text.includes("token=abc"));
});

test("every email has the logo, the brand, a plain-text twin, and nothing unfilled", () => {
  for (const { name, email } of templates.samples("https://x.test")) {
    assert.ok(email.html.includes("https://x.test/icons/v2/icon-192.png"), `${name}: logo`);
    assert.ok(email.html.includes("#15803D"), `${name}: brand green`);
    assert.ok(email.text.length > 40 && email.subject.length > 5, `${name}: text and subject`);
    assert.ok(!/undefined|null|NaN/.test(email.html + email.text), `${name}: unfilled value`);
  }
});

test("only the practice emails carry an unsubscribe link", () => {
  const all = templates.samples("https://x.test");
  for (const { name, email } of all) assert.equal(/unsubscribe/i.test(email.html), name.startsWith("Practice"), name);
});
