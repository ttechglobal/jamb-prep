import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanText, findCourses, findInstitutions, schoolSearchTerm } from "../lib/ask/brochure.ts";

test("short school names become the names the brochure knows", () => {
  assert.equal(schoolSearchTerm(" UNILAG "), "university of lagos");
  assert.equal(schoolSearchTerm("Covenant University"), "covenant university");
});

test("cleanText removes HTML and repairs broken quotes", () => {
  assert.equal(cleanText("<!--[if x]-->a<!--[endif]--><p>Lagos&nbsp; says â€œnoâ€\u009d</p><p>b</p>"), "a Lagos says “no”\nb");
  assert.equal(cleanText(null), "");
});

test("the school itself comes before colleges affiliated to it", async () => {
  const fetcher = async () =>
    Response.json({
      data: {
        current_page: 1,
        last_page: 1,
        data: [
          { id: 1, title: "A SEMINARY (AFFILIATED TO UNIVERSITY OF IBADAN)" },
          { id: 2, title: "UNIVERSITY OF IBADAN, OYO STATE" },
        ],
      },
    });
  const { institutions } = await findInstitutions("ui", { fetcher });
  assert.equal(institutions[0].id, 2);
});

test("courses are returned with each requirement under the right name", async () => {
  const fetcher = async () =>
    Response.json({
      data: {
        current_page: 1,
        last_page: 1,
        data: [
          {
            id: 1,
            title: "LAW",
            subjects: "English Language and three Arts subjects.",
            utme_requirements: "Five O/Level credit passes.",
            updated_at: "2023-07-25T15:11:01.000000Z",
          },
        ],
      },
    });
  const { courses } = await findCourses(494, "law", { fetcher });
  assert.equal(courses[0].utmeSubjects, "English Language and three Arts subjects.");
  assert.equal(courses[0].olevel, "Five O/Level credit passes.");
  assert.equal(courses[0].updated, "2023-07-25");
});

test("a failed or changed reply is an error, never an empty result", async () => {
  await assert.rejects(findCourses(1, "law", { fetcher: async () => new Response("no", { status: 500 }) }));
  await assert.rejects(findCourses(1, "law", { fetcher: async () => Response.json({ status: true }) }));
});
