import type { AssistantAction } from '@lms/types';

/** Native route for an assistant action; `null` means handled in-app (open the companion picker). */
export function actionRoute(action: AssistantAction, teacher: boolean): string | null {
  const role = teacher ? 'teacher' : 'student';
  switch (action.kind) {
    case 'assignment':
      return teacher
        ? `/teacher/courses/${encodeURIComponent(action.courseId)}?initialTab=CLASSWORK`
        : `/student/courses/${encodeURIComponent(action.courseId)}/assignment/${encodeURIComponent(action.itemId)}`;
    case 'submissions':
      return `/${role}/courses/${encodeURIComponent(action.courseId)}${teacher ? '?initialTab=CLASSWORK' : ''}`;
    case 'course': return `/${role}/courses/${encodeURIComponent(action.courseId)}`;
    case 'grades': return teacher ? '/teacher/(tabs)/courses' : '/student/(tabs)/grades';
    case 'calendar': return teacher ? '/teacher/(tabs)/dashboard' : '/student/calendar';
    case 'announcements': return teacher ? '/teacher/(tabs)/alerts' : '/student/announcements';
    case 'codelab': return `/${role}/codelab`;
    case 'help': return `/${role}/feature?feature=help`;
    case 'companions': return null;
  }
}
