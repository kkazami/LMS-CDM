import type { CompanionRole } from "@lms/companions";
import { getSessionFromRequest } from "@/lib/api-auth";
import { mutationOriginAllowed } from "@/lib/request-security";
import { AccessError } from "@/lib/super-user-v1/actor";
import { companionRole } from "./access";

export const noStore = { "Cache-Control": "private, no-store" } as const;

/** Session + ICS student/instructor check shared by every companion and assistant route. */
export async function companionActor(request: Request) {
  if (!mutationOriginAllowed(request)) throw new AccessError(403, "This request is not allowed.");
  const session = await getSessionFromRequest(request);
  if (!session) throw new AccessError(401, "Please sign in again.");
  const role: CompanionRole | null = companionRole(session.user);
  if (!role) throw new AccessError(403, "Companions are available to ICS students and instructors.");
  return { user: session.user, role };
}
