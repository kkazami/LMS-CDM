import { computeLevelInfo } from "./gamification/exp-engine";
import { isSchemaPendingError } from "./schema-pending";
import {
  canUseIteOwlWardrobe,
  DEFAULT_OWL_WARDROBE,
  getOwlOutfitById,
  isOutfitUnlockedAtLevel,
  isValidOwlHatId,
  isValidOwlOutfitId,
  sanitizeOwlWardrobeSelection,
  type OwlOutfitId,
  type OwlWardrobeSelection,
} from "./ite-owl-wardrobe";

export interface OwlWardrobeSession {
  user: {
    id: string;
    role: string;
    institute?: { code?: string | null } | null;
  };
}

export interface OwlWardrobeRepo {
  getStudentExp: (userId: string) => Promise<number | null>;
  findWardrobe: (userId: string) => Promise<OwlWardrobeSelection | null>;
  upsertWardrobe: (
    userId: string,
    data: OwlWardrobeSelection
  ) => Promise<OwlWardrobeSelection>;
}

export interface OwlWardrobeHandlerResult {
  status: number;
  body: Record<string, unknown>;
}

function authorizeIteStudent(session: OwlWardrobeSession | null) {
  if (!session?.user?.id) {
    return {
      ok: false as const,
      result: {
        status: 401,
        body: { error: "Unauthorized. Please sign in." },
      },
    };
  }
  const instituteCode = session.user.institute?.code ?? null;
  if (!canUseIteOwlWardrobe(instituteCode, session.user.role)) {
    return {
      ok: false as const,
      result: {
        status: 403,
        body: { error: "Owl Wardrobe is available to ITE students only." },
      },
    };
  }
  return { ok: true as const, userId: session.user.id };
}

export async function handleIteOwlWardrobeGet(
  session: OwlWardrobeSession | null,
  repo: OwlWardrobeRepo
): Promise<OwlWardrobeHandlerResult> {
  const auth = authorizeIteStudent(session);
  if (!auth.ok) return auth.result;

  const exp = await repo.getStudentExp(auth.userId).catch(() => null);
  const level = typeof exp === "number" ? computeLevelInfo(exp).level : null;

  try {
    const saved = await repo.findWardrobe(auth.userId);
    if (!saved) {
      return {
        status: 200,
        body: {
          wardrobe: null,
          level,
          schemaPending: false,
        },
      };
    }
    const validated = sanitizeOwlWardrobeSelection(saved, level, {
      enforceLevelWhenKnown: true,
    });
    return {
      status: 200,
      body: {
        wardrobe: validated,
        level,
        schemaPending: false,
      },
    };
  } catch (error) {
    if (isSchemaPendingError(error)) {
      return {
        status: 200,
        body: {
          wardrobe: null,
          level,
          schemaPending: true,
        },
      };
    }
    return {
      status: 500,
      body: { error: "Could not load owl wardrobe." },
    };
  }
}

export async function handleIteOwlWardrobePut(
  session: OwlWardrobeSession | null,
  body: unknown,
  repo: OwlWardrobeRepo
): Promise<OwlWardrobeHandlerResult> {
  const auth = authorizeIteStudent(session);
  if (!auth.ok) return auth.result;

  if (!body || typeof body !== "object") {
    return {
      status: 400,
      body: { error: "Invalid request payload." },
    };
  }

  const payload = body as {
    hatId?: unknown;
    outfitId?: unknown;
    seenUnlockIds?: unknown;
  };

  if (!isValidOwlHatId(payload.hatId)) {
    return {
      status: 400,
      body: { error: "Unknown hat selection." },
    };
  }
  if (!isValidOwlOutfitId(payload.outfitId)) {
    return {
      status: 400,
      body: { error: "Unknown outfit selection." },
    };
  }

  // Always compute the student's level on the server from real gamification EXP
  const exp = await repo.getStudentExp(auth.userId).catch(() => null);
  const level = typeof exp === "number" ? computeLevelInfo(exp).level : null;

  if (!isOutfitUnlockedAtLevel(payload.outfitId, level)) {
    const def = getOwlOutfitById(payload.outfitId);
    return {
      status: 403,
      body: {
        error: `Reach Level ${def.requiredLevel} to unlock ${def.name}.`,
        requiredLevel: def.requiredLevel,
      },
    };
  }

  const seenUnlockIds: OwlOutfitId[] = Array.isArray(payload.seenUnlockIds)
    ? Array.from(
        new Set(
          payload.seenUnlockIds.filter(
            (id): id is OwlOutfitId => isValidOwlOutfitId(id) && id !== "none"
          )
        )
      )
    : DEFAULT_OWL_WARDROBE.seenUnlockIds;

  // Always scope write to auth.userId from the verified session (ignore any userId in request body)
  try {
    const saved = await repo.upsertWardrobe(auth.userId, {
      hatId: payload.hatId,
      outfitId: payload.outfitId,
      seenUnlockIds,
    });
    return {
      status: 200,
      body: {
        wardrobe: saved,
        level,
        schemaPending: false,
      },
    };
  } catch (error) {
    if (isSchemaPendingError(error)) {
      return {
        status: 200,
        body: {
          wardrobe: {
            hatId: payload.hatId,
            outfitId: payload.outfitId,
            seenUnlockIds,
          },
          level,
          schemaPending: true,
        },
      };
    }
    return {
      status: 500,
      body: { error: "Could not save owl wardrobe." },
    };
  }
}
