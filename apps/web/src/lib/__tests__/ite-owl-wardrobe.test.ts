import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeLevelInfo } from "../gamification/exp-engine";
import {
  canUseIteOwlWardrobe,
  getNextOutfitUnlockProgress,
  getUnlockedOutfitsForLevel,
  getUnseenUnlockedOutfits,
  isOutfitUnlockedAtLevel,
  OWL_HATS,
  OWL_OUTFITS,
  readCachedOwlWardrobe,
  sanitizeOwlWardrobeSelection,
  writeCachedOwlWardrobe,
  type OwlWardrobeSelection,
} from "../ite-owl-wardrobe";
import {
  handleIteOwlWardrobeGet,
  handleIteOwlWardrobePut,
  type OwlWardrobeRepo,
  type OwlWardrobeSession,
} from "../ite-owl-wardrobe-handler";
import type { StorageLike } from "../ite-chatbot-drag";

function expForLevel(targetLevel: number): number {
  for (let exp = 0; exp <= 500_000; exp += 50) {
    if (computeLevelInfo(exp).level >= targetLevel) return exp;
  }
  throw new Error(`Could not find EXP for level ${targetLevel}`);
}

function createMemoryRepo(
  expByUser: Record<string, number | null>,
  initialWardrobes: Record<string, OwlWardrobeSelection> = {}
): {
  repo: OwlWardrobeRepo;
  store: Map<string, OwlWardrobeSelection>;
} {
  const store = new Map<string, OwlWardrobeSelection>(
    Object.entries(initialWardrobes)
  );
  const repo: OwlWardrobeRepo = {
    async getStudentExp(userId) {
      return userId in expByUser ? expByUser[userId] : null;
    },
    async findWardrobe(userId) {
      return store.get(userId) ?? null;
    },
    async upsertWardrobe(userId, data) {
      store.set(userId, data);
      return data;
    },
  };
  return { repo, store };
}

describe("Owl Wardrobe catalog & level unlock rules (levels 0, 4, 5, 29, 30, >30)", () => {
  it("has 10 free hats (+ None) and 6 level-unlocked outfits (+ None)", () => {
    assert.equal(OWL_HATS.length, 11);
    assert.equal(OWL_OUTFITS.length, 7);
    assert.ok(OWL_HATS.every((h) => h.rarity === "free"));
  });

  it("enforces exact level thresholds at 0, 4, 5, 29, 30, and above 30", () => {
    // Level 0 & Level 4: only "none" unlocked
    assert.equal(isOutfitUnlockedAtLevel("none", 0), true);
    assert.equal(isOutfitUnlockedAtLevel("campus-hoodie", 0), false);
    assert.equal(isOutfitUnlockedAtLevel("campus-hoodie", 4), false);
    assert.equal(getUnlockedOutfitsForLevel(4).length, 0);

    // Level 5: Campus Hoodie unlocks
    assert.equal(isOutfitUnlockedAtLevel("campus-hoodie", 5), true);
    assert.equal(isOutfitUnlockedAtLevel("study-scholar", 5), false);
    assert.deepEqual(
      getUnlockedOutfitsForLevel(5).map((o) => o.id),
      ["campus-hoodie"]
    );

    // Level 29: up to Golden Guardian (Lv 25), Celestial Sage still locked
    assert.equal(isOutfitUnlockedAtLevel("golden-guardian", 29), true);
    assert.equal(isOutfitUnlockedAtLevel("celestial-sage", 29), false);
    assert.equal(getUnlockedOutfitsForLevel(29).length, 5);

    // Level 30 and above 30: all 6 outfits unlocked
    assert.equal(isOutfitUnlockedAtLevel("celestial-sage", 30), true);
    assert.equal(isOutfitUnlockedAtLevel("celestial-sage", 42), true);
    assert.equal(getUnlockedOutfitsForLevel(30).length, 6);
    assert.equal(getUnlockedOutfitsForLevel(42).length, 6);

    // Unknown / missing level: only free ("none") unlocked
    assert.equal(isOutfitUnlockedAtLevel("none", null), true);
    assert.equal(isOutfitUnlockedAtLevel("campus-hoodie", null), false);
    assert.equal(isOutfitUnlockedAtLevel("campus-hoodie", undefined), false);

    const maxProgress = getNextOutfitUnlockProgress(35);
    assert.equal(maxProgress.nextOutfit, null);
    assert.equal(maxProgress.progressPercent, 100);
  });
});

describe("Owl Wardrobe cache validation & missing-level protection", () => {
  it("validates unknown/locked items on load and NEVER wipes a saved outfit when level is 0 or unknown", () => {
    const map = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, v),
    };

    writeCachedOwlWardrobe(
      "stu-1",
      { hatId: "graduation-cap", outfitId: "golden-guardian", seenUnlockIds: ["campus-hoodie"] },
      storage
    );

    // Level 0 or null (e.g. failed rewards fetch) MUST preserve saved outfit
    assert.equal(readCachedOwlWardrobe("stu-1", 0, storage)?.outfitId, "golden-guardian");
    assert.equal(readCachedOwlWardrobe("stu-1", null, storage)?.outfitId, "golden-guardian");
    assert.equal(readCachedOwlWardrobe("stu-1", undefined, storage)?.outfitId, "golden-guardian");

    // Known positive level below requirement falls back to "none"
    assert.equal(readCachedOwlWardrobe("stu-1", 10, storage)?.outfitId, "none");
    assert.equal(readCachedOwlWardrobe("stu-1", 25, storage)?.outfitId, "golden-guardian");

    // Unknown item IDs always fall back to "none"
    const sanitized = sanitizeOwlWardrobeSelection(
      { hatId: "fake-hat", outfitId: "fake-outfit", seenUnlockIds: ["bad-id", "campus-hoodie"] },
      30,
      { enforceLevelWhenKnown: true }
    );
    assert.equal(sanitized.hatId, "none");
    assert.equal(sanitized.outfitId, "none");
    assert.deepEqual(sanitized.seenUnlockIds, ["campus-hoodie"]);
  });
});

describe("Owl Wardrobe one-time combined unlock notice", () => {
  it("combines multiple newly unlocked outfits into one notice and never repeats after acknowledgement", () => {
    // Student jumped to Level 16 with no seen notices -> 3 outfits in one combined batch
    const unseen = getUnseenUnlockedOutfits(16, []);
    assert.deepEqual(
      unseen.map((o) => o.id),
      ["campus-hoodie", "study-scholar", "code-ranger"]
    );

    // After acknowledging those 3, no notice is shown again at Level 16
    const afterAck = getUnseenUnlockedOutfits(16, unseen.map((o) => o.id));
    assert.deepEqual(afterAck, []);

    // Reaching Level 20 triggers only the newly unlocked Arcane Professor
    const atLv20 = getUnseenUnlockedOutfits(20, unseen.map((o) => o.id));
    assert.deepEqual(
      atLv20.map((o) => o.id),
      ["arcane-professor"]
    );
  });
});

describe("Owl Wardrobe gating (ITE students only)", () => {
  it("allows ITE students and rejects ICS, IBE, and ITE teachers/admins", () => {
    assert.equal(canUseIteOwlWardrobe("ite", "STUDENT"), true);
    assert.equal(canUseIteOwlWardrobe("ics", "STUDENT"), false);
    assert.equal(canUseIteOwlWardrobe("ibe", "STUDENT"), false);
    assert.equal(canUseIteOwlWardrobe("ite", "TEACHER"), false);
    assert.equal(canUseIteOwlWardrobe("ite", "PROFESSOR"), false);
    assert.equal(canUseIteOwlWardrobe("ite", "ADMIN"), false);
  });
});

describe("API route /api/ite/owl-wardrobe security & validation", () => {
  const iteStudentA: OwlWardrobeSession = {
    user: { id: "student-a", role: "STUDENT", institute: { code: "ite" } },
  };
  const icsStudent: OwlWardrobeSession = {
    user: { id: "ics-1", role: "STUDENT", institute: { code: "ics" } },
  };
  const iteTeacher: OwlWardrobeSession = {
    user: { id: "prof-1", role: "PROFESSOR", institute: { code: "ite" } },
  };

  it("rejects unauthenticated requests with 401", async () => {
    const { repo } = createMemoryRepo({});
    const getRes = await handleIteOwlWardrobeGet(null, repo);
    assert.equal(getRes.status, 401);

    const putRes = await handleIteOwlWardrobePut(
      null,
      { hatId: "beanie", outfitId: "none" },
      repo
    );
    assert.equal(putRes.status, 401);
  });

  it("rejects ICS students and ITE teachers with 403", async () => {
    const { repo } = createMemoryRepo({});
    assert.equal((await handleIteOwlWardrobeGet(icsStudent, repo)).status, 403);
    assert.equal((await handleIteOwlWardrobeGet(iteTeacher, repo)).status, 403);
    assert.equal(
      (await handleIteOwlWardrobePut(icsStudent, { hatId: "beanie", outfitId: "none" }, repo)).status,
      403
    );
    assert.equal(
      (await handleIteOwlWardrobePut(iteTeacher, { hatId: "beanie", outfitId: "none" }, repo)).status,
      403
    );
  });

  it("rejects unknown hat or outfit IDs with 400", async () => {
    const { repo } = createMemoryRepo({ "student-a": expForLevel(10) });
    const badHat = await handleIteOwlWardrobePut(
      iteStudentA,
      { hatId: "wizard-hat", outfitId: "none" },
      repo
    );
    assert.equal(badHat.status, 400);

    const badOutfit = await handleIteOwlWardrobePut(
      iteStudentA,
      { hatId: "beanie", outfitId: "space-suit" },
      repo
    );
    assert.equal(badOutfit.status, 400);
  });

  it("computes level on the server from EXP and rejects locked outfits with 403", async () => {
    const { repo } = createMemoryRepo({ "student-a": expForLevel(4) });
    const lockedRes = await handleIteOwlWardrobePut(
      iteStudentA,
      { hatId: "beanie", outfitId: "campus-hoodie" },
      repo
    );
    assert.equal(lockedRes.status, 403);

    // Free hat + none outfit succeeds at Level 4
    const freeRes = await handleIteOwlWardrobePut(
      iteStudentA,
      { hatId: "beanie", outfitId: "none" },
      repo
    );
    assert.equal(freeRes.status, 200);

    // Level 30 student can save Celestial Sage
    const { repo: highRepo } = createMemoryRepo({ "student-a": expForLevel(30) });
    const mythicRes = await handleIteOwlWardrobePut(
      iteStudentA,
      { hatId: "graduation-cap", outfitId: "celestial-sage", seenUnlockIds: ["celestial-sage"] },
      highRepo
    );
    assert.equal(mythicRes.status, 200);
    const body = mythicRes.body as { wardrobe: OwlWardrobeSelection };
    assert.equal(body.wardrobe.outfitId, "celestial-sage");
  });

  it("ignores any userId in the request body so one student cannot overwrite another's look", async () => {
    const studentBLook: OwlWardrobeSelection = {
      hatId: "flower-crown",
      outfitId: "campus-hoodie",
      seenUnlockIds: ["campus-hoodie"],
    };
    const { repo, store } = createMemoryRepo(
      { "student-a": expForLevel(10), "student-b": expForLevel(10) },
      { "student-b": studentBLook }
    );

    const res = await handleIteOwlWardrobePut(
      iteStudentA,
      {
        userId: "student-b", // malicious attempt to overwrite student-b
        hatId: "hard-hat",
        outfitId: "study-scholar",
      },
      repo
    );
    assert.equal(res.status, 200);

    // Student B's look is completely untouched; write went strictly to session user student-a
    assert.deepEqual(store.get("student-b"), studentBLook);
    assert.equal(store.get("student-a")?.hatId, "hard-hat");
    assert.equal(store.get("student-a")?.outfitId, "study-scholar");
  });

  it("degrades gracefully with schemaPending when the table has not been migrated yet", async () => {
    const pendingRepo: OwlWardrobeRepo = {
      async getStudentExp() {
        return expForLevel(10);
      },
      async findWardrobe() {
        const err = new Error("Table does not exist") as Error & { code?: string };
        err.code = "P2021";
        throw err;
      },
      async upsertWardrobe() {
        const err = new Error("Table does not exist") as Error & { code?: string };
        err.code = "P2021";
        throw err;
      },
    };

    const getRes = await handleIteOwlWardrobeGet(iteStudentA, pendingRepo);
    assert.equal(getRes.status, 200);
    const getBody = getRes.body as { schemaPending: boolean; wardrobe: null };
    assert.equal(getBody.schemaPending, true);
    assert.equal(getBody.wardrobe, null);

    const putRes = await handleIteOwlWardrobePut(
      iteStudentA,
      { hatId: "beanie", outfitId: "campus-hoodie" },
      pendingRepo
    );
    assert.equal(putRes.status, 200);
    const putBody = putRes.body as { schemaPending: boolean };
    assert.equal(putBody.schemaPending, true);
  });
});
