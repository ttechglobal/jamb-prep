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
export function nextUnread(subject: ReadSubject, done: Set<string>): { topic: ReadTopic; lesson: ReadLessonSummary } | null {
  for (const topic of subject.topics) {
    const lesson = topic.lessons.find((l) => !done.has(l.id));
    if (lesson) return { topic, lesson };
  }
  return null;
}
