import { isFreeTopicIndex } from "@/lib/free-access";
import type { ReadCatalogue, ReadLessonSummary, ReadSubject, ReadTopic } from "./types";

/** Where a lesson sits in the catalogue: its subject and topic, and the lesson that follows it in the same topic. */
export function locateLesson(catalogue: ReadCatalogue, lessonId: string): { subject: ReadSubject; topic: ReadTopic; next: ReadLessonSummary | null } | null {
  for (const subject of catalogue.subjects) {
    for (const topic of subject.topics) {
      const i = topic.lessons.findIndex((l) => l.id === lessonId);
      if (i >= 0) return { subject, topic, next: topic.lessons[i + 1] ?? null };
    }
  }
  return null;
}

/** The first lesson in a subject the student has not read, in catalogue order, or null when they have read them all. */
export function nextUnread(subject: ReadSubject, done: Set<string>, premium = true): { topic: ReadTopic; lesson: ReadLessonSummary } | null {
  for (const [i, topic] of subject.topics.entries()) {
    if (!premium && !isFreeTopicIndex(i)) break;
    const lesson = topic.lessons.find((l) => !done.has(l.id));
    if (lesson) return { topic, lesson };
  }
  return null;
}

/** Whether a lesson is on Premium: it sits in a subject's fourth topic or later, and this student is on a free account. */
export function isLessonLocked(catalogue: ReadCatalogue, lessonId: string, premium: boolean): boolean {
  if (premium) return false;
  const where = locateLesson(catalogue, lessonId);
  return where ? !isFreeTopicIndex(where.subject.topics.indexOf(where.topic)) : false;
}
