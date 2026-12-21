import assert from "node:assert/strict";
import { test } from "node:test";
import { findCourse, findSchool, matchFaq, respond } from "../lib/ask/respond.ts";

const course = (name, over = {}) => ({ id: name.length, course: name, utmeSubjects: "Subjects.", olevel: "Credits.", directEntry: "", remarks: "", updated: null, ...over });

const lookups = (courses = [course("LAW")]) => {
  const asked = [];
  return {
    asked,
    findInstitutions: async (school) => (asked.push(school), { institutions: [{ id: 1, name: "UNIVERSITY OF LAGOS", state: "Lagos" }] }),
    findCourses: async (id, name) => (asked.push(name), { courses }),
  };
};

test("common questions reach their checked answer", () => {
  const cases = {
    "How much is JAMB form?": "fee",
    "when will jamb registration close": "dates",
    "How do I register for JAMB?": "register",
    "what do I need to register": "requirements-to-register",
    "I lost my profile code": "profile-code",
    "Can I write JAMB before WAEC?": "awaiting-result",
    "what is the jamb novel": "novel",
    "how many questions are in jamb": "exam-format",
    "is mathematics compulsory": "compulsory",
    "I forgot my JAMB password": "password",
    "how to change my email": "change-contact",
    "How do I change my course on JAMB?": "change-course",
    "what is the cut off mark for nursing at UI": "cutoff",
  };
  for (const [question, id] of Object.entries(cases)) assert.equal(matchFaq(question)?.id, id, question);
});

test("schools and courses are read out of a question", () => {
  assert.equal(findSchool("law in unilag")?.search, "university of lagos");
  assert.equal(findSchool("nursing at Covenant University")?.search, "covenant university");
  assert.equal(findSchool("which university offers law"), null);
  assert.equal(findCourse("Please what is the subject combination for comp sci at UI", "ui"), "computer science");
  assert.equal(findCourse("microbiology at unilag", "unilag"), "microbiology");
});

test("a course and school are answered from the brochure", async () => {
  const look = lookups();
  const { answer, context } = await respond("Subject combination for Law at UNILAG", {}, look);
  assert.equal(answer.text, "Law at University of Lagos");
  assert.deepEqual(look.asked, ["university of lagos", "law"]);
  assert.deepEqual(context, { school: "unilag", course: "law" });
});

test("a missing school or course is asked for, then remembered", async () => {
  const first = await respond("subject combination for medicine", {}, lookups());
  assert.match(first.answer.text, /Biology, Chemistry and Physics.*Which school/);
  const look = lookups([course("MEDICINE AND SURGERY")]);
  await respond("UNILAG", first.context, look);
  assert.deepEqual(look.asked, ["university of lagos", "medicine"]);

  const school = await respond("unilag", {}, lookups());
  assert.equal(school.answer.text, "Which course?");
  assert.equal((await respond("Law", school.context, lookups())).answer.text, "Law at University of Lagos");
});

test("several matching courses become choices", async () => {
  const look = lookups([course("CIVIL ENGINEERING"), course("CHEMICAL ENGINEERING")]);
  const { answer } = await respond("engineering at unilag", {}, look);
  assert.deepEqual(answer.choices.map((c) => c.label), ["Civil Engineering", "Chemical Engineering"]);
});

test("anything else says so, and never touches the brochure", async () => {
  for (const question of ["hello", "who won the match yesterday evening", "thank you"]) {
    const look = lookups();
    const { answer } = await respond(question, {}, look);
    assert.equal(answer.unknown, true, question);
    assert.equal(look.asked.length, 0);
  }
});

test("a brochure that is down is said plainly", async () => {
  const look = { ...lookups(), findInstitutions: async () => { throw new Error("down"); } };
  assert.match((await respond("law at unilag", {}, look)).answer.text, /not answering/);
});

test("words that are not a course get the friendly no-answer", async () => {
  const lookups = {
    findInstitutions: async () => ({ institutions: [{ id: 1, name: "UNIVERSITY OF LAGOS", state: "Lagos" }] }),
    findCourses: async () => ({ courses: [] }),
  };
  const reply = await respond("what is the cafeteria like at unilag", {}, lookups);
  assert.equal(reply.answer.unknown, true);
  assert.deepEqual(reply.context, { school: "unilag" });
});
