import type { AssistantAction } from "@lms/types";

/** Web route for an assistant action. `null` means "handled in-app" (e.g. open the picker). */
export function actionHref(action: AssistantAction, institute: string): string | null {
  const base = `/${institute}`;
  switch (action.kind) {
    case "assignment": return `${base}/courses/${encodeURIComponent(action.courseId)}/classwork/${encodeURIComponent(action.itemId)}`;
    case "submissions": return `${base}/courses/${encodeURIComponent(action.courseId)}/classwork/${encodeURIComponent(action.itemId)}/submissions`;
    case "course": return `${base}/courses/${encodeURIComponent(action.courseId)}`;
    case "grades": return `${base}/grades`;
    case "calendar": return `${base}/tasks`;
    case "announcements": return `${base}/announcements`;
    case "codelab": return `${base}/activities/codelab`;
    case "help": return `${base}/help`;
    case "companions": return null;
  }
}
