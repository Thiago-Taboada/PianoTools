import type { Lesson, LessonGroup, LessonProgress } from '../types';

/** Hecha: el guiado completado, o en un reto (solo prueba) tener un resultado. */
export function isLessonDone(lesson: Lesson, progress: LessonProgress | undefined): boolean {
  return lesson.testOnly ? progress?.best !== undefined : progress?.guided === true;
}

/** La primera lección sin hacer, en el orden de los grupos; `null` si no queda ninguna. */
export function nextLesson(
  groups: LessonGroup[],
  progress: Record<string, LessonProgress | undefined>,
): Lesson | null {
  for (const group of groups) {
    const lesson = group.lessons.find((item) => !isLessonDone(item, progress[item.id]));
    if (lesson) {
      return lesson;
    }
  }
  return null;
}
