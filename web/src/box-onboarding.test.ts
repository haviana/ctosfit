import { describe, expect, it } from "vitest";
import { ApiError } from "./api-client";
import { sessionRoles, type AuthSession } from "./auth";
import {
  BOX_UNAVAILABLE_MESSAGE,
  canCreateBox,
  findMemberBox,
  isBoxCompatibleWithWorkspace,
  isBoxUnavailable,
  isBoxUuid,
  normalizeBoxUuid,
  planBoxCreationSelection,
  reconcileBoxDiscovery,
  resolveBoxSelection,
  resolveWorkspaceLoadFailure,
  resolveWorkspaceRole,
  shouldClearUnavailableBox,
  type MemberBox,
} from "./box-onboarding";

function tokenWithRoles(roles: unknown) {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${encode({ alg: "none" })}.${encode({ roles })}.signature`;
}

describe("canCreateBox", () => {
  it.each([
    [["BOX_OWNER"], true],
    [["COACH"], true],
    [["ATHLETE"], false],
    [[], false],
  ] as const)("%j -> %s", (roles, expected) => {
    expect(canCreateBox(roles)).toBe(expected);
  });
});

describe("isBoxUnavailable", () => {
  it.each([400, 403, 404])("treats a %s from the box probe as an unusable stored box", status => {
    expect(isBoxUnavailable(new ApiError("nope", status))).toBe(true);
  });

  it.each([401, 500, 503])("keeps the stored box for a %s", status => {
    expect(isBoxUnavailable(new ApiError("nope", status))).toBe(false);
  });

  it("keeps the stored box for network and unknown failures", () => {
    expect(isBoxUnavailable(new TypeError("Failed to fetch"))).toBe(false);
    expect(isBoxUnavailable(undefined)).toBe(false);
  });
});

describe("isBoxUuid", () => {
  it("accepts canonical UUIDs with surrounding whitespace and rejects partial input", () => {
    expect(isBoxUuid(" 11111111-2222-3333-4444-555555555555 ")).toBe(true);
    expect(isBoxUuid("11111111-2222-3333-4444")).toBe(false);
    expect(isBoxUuid("not-a-box")).toBe(false);
    expect(isBoxUuid("")).toBe(false);
  });
});

describe("resolveBoxSelection", () => {
  const coachBox: MemberBox = { id: "a1b2c3d4-1111-4111-8111-abcdef123456", name: "Northline", timeZone: "Europe/Lisbon", role: "BOX_OWNER" };
  const athleteBox: MemberBox = { id: "b2c3d4e5-2222-4222-8222-fedcba654321", name: "Harbor", timeZone: "UTC", role: "ATHLETE" };

  it("keeps a matching valid stored box ID without showing an error", () => {
    expect(resolveBoxSelection({
      storedBoxId: coachBox.id.toUpperCase(),
      boxes: [athleteBox, coachBox],
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({ boxId: coachBox.id, notice: "", error: "" });
  });

  it("auto-selects a matching role box when nothing is stored", () => {
    expect(resolveBoxSelection({
      storedBoxId: "",
      boxes: [athleteBox, coachBox],
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({ boxId: coachBox.id, notice: "", error: "" });

    expect(resolveBoxSelection({
      storedBoxId: "",
      boxes: [coachBox, athleteBox],
      initialRole: "ATHLETE",
      lockRole: true,
    })).toEqual({ boxId: athleteBox.id, notice: "", error: "" });
  });

  it("replaces a stale or malformed stored box ID with an active membership and notifies the user", () => {
    expect(resolveBoxSelection({
      storedBoxId: "99999999-9999-9999-9999-999999999999",
      boxes: [coachBox],
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({
      boxId: coachBox.id,
      notice: "Switched to your active box (Northline). The previous saved box ID was unavailable.",
      error: "",
    });
  });

  it("clears a stale stored box ID with an onboarding error when no boxes exist yet", () => {
    expect(resolveBoxSelection({
      storedBoxId: "99999999-9999-9999-9999-999999999999",
      boxes: [],
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({ boxId: "", notice: "", error: BOX_UNAVAILABLE_MESSAGE });

    expect(resolveBoxSelection({
      storedBoxId: "bad-partial-id",
      boxes: [],
      initialRole: "COACH",
      lockRole: false,
    })).toEqual({ boxId: "", notice: "", error: BOX_UNAVAILABLE_MESSAGE });
  });

  it("stays quiet when the user has neither a stored box ID nor any boxes yet", () => {
    expect(resolveBoxSelection({
      storedBoxId: "",
      boxes: [],
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({ boxId: "", notice: "", error: "" });
  });

  it("switches to a route-compatible membership when the stored box belongs to the other workspace role", () => {
    expect(resolveBoxSelection({
      storedBoxId: coachBox.id,
      boxes: [coachBox, athleteBox],
      initialRole: "ATHLETE",
      lockRole: true,
    })).toEqual({
      boxId: athleteBox.id,
      notice: "Switched to your athlete box (Harbor).",
      error: "",
    });

    expect(resolveBoxSelection({
      storedBoxId: athleteBox.id,
      boxes: [athleteBox, coachBox],
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({
      boxId: coachBox.id,
      notice: "Switched to your coach box (Northline).",
      error: "",
    });
  });

  it("does not select an incompatible box when no route-compatible membership exists", () => {
    const athleteNotice =
      "None of your active boxes have an athlete membership. Enter an athlete box ID or open the coach workspace.";
    expect(resolveBoxSelection({
      storedBoxId: "",
      boxes: [coachBox],
      initialRole: "ATHLETE",
      lockRole: true,
    })).toEqual({ boxId: "", notice: athleteNotice, error: "" });

    expect(resolveBoxSelection({
      storedBoxId: coachBox.id,
      boxes: [coachBox],
      initialRole: "ATHLETE",
      lockRole: true,
    })).toEqual({ boxId: "", notice: athleteNotice, error: "" });

    expect(resolveBoxSelection({
      storedBoxId: "99999999-9999-9999-9999-999999999999",
      boxes: [coachBox],
      initialRole: "ATHLETE",
      lockRole: true,
    })).toEqual({ boxId: "", notice: "", error: BOX_UNAVAILABLE_MESSAGE });

    expect(resolveBoxSelection({
      storedBoxId: "",
      boxes: [athleteBox],
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({
      boxId: "",
      notice: "None of your active boxes have a coach or owner membership. Create a box or open the athlete workspace.",
      error: "",
    });
  });

  it("keeps any valid stored box regardless of role on the unlocked home workspace", () => {
    expect(resolveBoxSelection({
      storedBoxId: athleteBox.id,
      boxes: [coachBox, athleteBox],
      initialRole: "COACH",
      lockRole: false,
    })).toEqual({ boxId: athleteBox.id, notice: "", error: "" });
  });
});

describe("sessionRoles", () => {
  const base = { expiresAt: Date.now() + 60_000 };

  it("prefers the loaded user", () => {
    const session: AuthSession = {
      ...base, accessToken: tokenWithRoles(["ATHLETE"]),
      user: { id: "u", email: "a@b.c", name: "A", roles: ["COACH"] },
    };
    expect(sessionRoles(session)).toEqual(["COACH"]);
  });

  it("falls back to the token roles claim and drops unknown roles", () => {
    expect(sessionRoles({ ...base, accessToken: tokenWithRoles(["BOX_OWNER", "ROOT"]), user: null })).toEqual(["BOX_OWNER"]);
  });

  it.each([["not-a-jwt"], [tokenWithRoles("COACH")], ["a.%%%.c"]])("returns no roles for %s", accessToken => {
    expect(sessionRoles({ ...base, accessToken, user: null })).toEqual([]);
  });
});

describe("normalizeBoxUuid and findMemberBox", () => {
  const boxes: MemberBox[] = [
    { id: "a1b2c3d4-1111-4111-8111-abcdef123456", name: "Northline", timeZone: "Europe/Lisbon", role: "BOX_OWNER" },
    { id: "b2c3d4e5-2222-4222-8222-fedcba654321", name: "Harbor", timeZone: "UTC", role: "COACH" },
  ];

  it("normalizes surrounding whitespace and hex casing", () => {
    expect(normalizeBoxUuid("  A1B2C3D4-1111-4111-8111-ABCDEF123456  ")).toBe("a1b2c3d4-1111-4111-8111-abcdef123456");
    expect(normalizeBoxUuid("")).toBe("");
  });

  it("matches memberships case-insensitively across uppercase, lowercase, and whitespace", () => {
    expect(findMemberBox(boxes, " A1B2C3D4-1111-4111-8111-ABCDEF123456 ")).toEqual(boxes[0]);
    expect(findMemberBox(boxes, "b2c3d4e5-2222-4222-8222-fedcba654321")).toEqual(boxes[1]);
    expect(findMemberBox(boxes, "cccccccc-3333-4333-8333-1234567890ab")).toBeUndefined();
    expect(findMemberBox(boxes, "   ")).toBeUndefined();
  });
});

describe("resolveWorkspaceRole", () => {
  const ownerMembership: MemberBox = { id: "a1b2c3d4-1111-4111-8111-abcdef123456", name: "Northline", timeZone: "Europe/Lisbon", role: "BOX_OWNER" };
  const coachMembership: MemberBox = { id: "b2c3d4e5-2222-4222-8222-fedcba654321", name: "Harbor", timeZone: "UTC", role: "COACH" };

  it("keeps locked athlete workspace in ATHLETE mode even after box creation or owner session", () => {
    expect(resolveWorkspaceRole({
      initialRole: "ATHLETE",
      lockRole: true,
      selectedRole: "BOX_OWNER",
      selectedMembership: ownerMembership,
      sessionRoles: ["BOX_OWNER", "COACH", "ATHLETE"],
    })).toBe("ATHLETE");
  });

  it("derives BOX_OWNER or COACH from membership or session on locked coach workspace", () => {
    expect(resolveWorkspaceRole({
      initialRole: "COACH",
      lockRole: true,
      selectedRole: "COACH",
      selectedMembership: ownerMembership,
      sessionRoles: ["ATHLETE"],
    })).toBe("BOX_OWNER");

    expect(resolveWorkspaceRole({
      initialRole: "COACH",
      lockRole: true,
      selectedRole: "BOX_OWNER",
      selectedMembership: coachMembership,
      sessionRoles: ["BOX_OWNER"],
    })).toBe("COACH");

    expect(resolveWorkspaceRole({
      initialRole: "COACH",
      lockRole: true,
      selectedRole: "COACH",
      selectedMembership: undefined,
      sessionRoles: ["BOX_OWNER"],
    })).toBe("BOX_OWNER");

    expect(resolveWorkspaceRole({
      initialRole: "COACH",
      lockRole: true,
      selectedRole: "COACH",
      selectedMembership: undefined,
      sessionRoles: ["COACH"],
    })).toBe("COACH");
  });

  it("follows selectedRole on the unlocked workspace", () => {
    expect(resolveWorkspaceRole({
      initialRole: "COACH",
      lockRole: false,
      selectedRole: "ATHLETE",
      selectedMembership: ownerMembership,
      sessionRoles: ["BOX_OWNER"],
    })).toBe("ATHLETE");
  });
});

describe("reconcileBoxDiscovery", () => {
  const coachBox: MemberBox = { id: "a1b2c3d4-1111-4111-8111-abcdef123456", name: "Northline", timeZone: "Europe/Lisbon", role: "BOX_OWNER" };

  it("preserves partial or manual edits when discovery completes with boxes or fails", () => {
    expect(reconcileBoxDiscovery({
      manualEditDuringLoad: true,
      storedBoxId: coachBox.id,
      result: { ok: true, boxes: [coachBox] },
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({ kind: "preserve" });

    expect(reconcileBoxDiscovery({
      manualEditDuringLoad: true,
      storedBoxId: "",
      result: { ok: false, error: "503" },
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({ kind: "preserve" });
  });

  it("applies resolved selection on success and normalizes/clears stored value on failure when untouched", () => {
    expect(reconcileBoxDiscovery({
      manualEditDuringLoad: false,
      storedBoxId: "",
      result: { ok: true, boxes: [coachBox] },
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({
      kind: "apply",
      boxId: coachBox.id,
      boxIdInput: coachBox.id,
      notice: "",
      error: "",
    });

    expect(reconcileBoxDiscovery({
      manualEditDuringLoad: false,
      storedBoxId: `  ${coachBox.id.toUpperCase()}  `,
      result: { ok: false, error: "Discovery failed" },
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({
      kind: "apply",
      boxId: coachBox.id,
      boxIdInput: coachBox.id,
      notice: "",
      error: "Discovery failed",
    });

    expect(reconcileBoxDiscovery({
      manualEditDuringLoad: false,
      storedBoxId: "not-a-uuid",
      result: { ok: false, error: "Discovery failed" },
      initialRole: "COACH",
      lockRole: true,
    })).toEqual({
      kind: "apply",
      boxId: "",
      boxIdInput: "",
      notice: "",
      error: "Discovery failed",
    });
  });
});

describe("resolveWorkspaceLoadFailure", () => {
  it("ignores late 403/404 box-profile failures when the workspace switched before settlement", async () => {
    let current = true;
    let resolveProbe!: (value: { ok: false; unavailable: boolean }) => void;
    const boxProfileRequest = new Promise<{ ok: false; unavailable: boolean }>(resolve => {
      resolveProbe = resolve;
    });
    const unavailableCalls: number[] = [];
    const errorCalls: string[] = [];

    const pending = resolveWorkspaceLoadFailure({
      isCurrent: () => current,
      boxProfileRequest,
      onBoxUnavailable: () => unavailableCalls.push(1),
      onError: message => errorCalls.push(message),
      errorMessage: "403 Forbidden",
    });

    current = false;
    resolveProbe({ ok: false, unavailable: true });
    await pending;

    expect(unavailableCalls).toEqual([]);
    expect(errorCalls).toEqual([]);
  });

  it("clears the box when the failure is current and unavailable, or surfaces the error for transient failures", async () => {
    const unavailableCalls: number[] = [];
    const errorCalls: string[] = [];

    await resolveWorkspaceLoadFailure({
      isCurrent: () => true,
      boxProfileRequest: Promise.resolve({ ok: false, unavailable: true }),
      onBoxUnavailable: () => unavailableCalls.push(1),
      onError: message => errorCalls.push(message),
      errorMessage: "Forbidden",
    });
    expect(unavailableCalls).toEqual([1]);
    expect(errorCalls).toEqual([]);

    await resolveWorkspaceLoadFailure({
      isCurrent: () => true,
      boxProfileRequest: Promise.resolve({ ok: false, unavailable: false }),
      onBoxUnavailable: () => unavailableCalls.push(2),
      onError: message => errorCalls.push(message),
      errorMessage: "Server error",
    });
    expect(unavailableCalls).toEqual([1]);
    expect(errorCalls).toEqual(["Server error"]);
  });

  it("preserves newly created box B if box A's deferred 403 settles before React commits B's render", async () => {
    const boxA = "c3d4e5f6-3333-4333-8333-123456abcdef";
    const boxB = "a1b2c3d4-1111-4111-8111-abcdef123456";
    let activeBoxId = boxA;
    let storedBoxId: string | null = boxA;
    let resolveProbe!: (value: { ok: false; unavailable: boolean }) => void;
    const boxProfileRequest = new Promise<{ ok: false; unavailable: boolean }>(resolve => {
      resolveProbe = resolve;
    });
    const unavailableErrors: string[] = [];

    // Workspace(boxA) is still mounted (isCurrent === true) while boxB creation resolves synchronously.
    const pendingFailure = resolveWorkspaceLoadFailure({
      isCurrent: () => true,
      boxProfileRequest,
      onBoxUnavailable: () => {
        if (!shouldClearUnavailableBox(activeBoxId, boxA)) return;
        activeBoxId = "";
        storedBoxId = null;
        unavailableErrors.push(BOX_UNAVAILABLE_MESSAGE);
      },
      onError: () => undefined,
      errorMessage: "403 Forbidden",
    });

    // Synchronous ref + sessionStorage update on boxB creation before React re-renders.
    activeBoxId = boxB;
    storedBoxId = boxB;

    resolveProbe({ ok: false, unavailable: true });
    await pendingFailure;

    expect(activeBoxId).toBe(boxB);
    expect(storedBoxId).toBe(boxB);
    expect(unavailableErrors).toEqual([]);
  });
});

describe("shouldClearUnavailableBox and isBoxCompatibleWithWorkspace", () => {
  it("matches the unavailable box against the synchronously tracked active box ID case-insensitively", () => {
    expect(shouldClearUnavailableBox("A1B2C3D4-1111-4111-8111-ABCDEF123456", "a1b2c3d4-1111-4111-8111-abcdef123456")).toBe(true);
    expect(shouldClearUnavailableBox("b2c3d4e5-2222-4222-8222-fedcba654321", "a1b2c3d4-1111-4111-8111-abcdef123456")).toBe(false);
    expect(shouldClearUnavailableBox("", "")).toBe(false);
  });

  it("enforces role compatibility only on locked routes", () => {
    expect(isBoxCompatibleWithWorkspace({ role: "ATHLETE" }, "ATHLETE", true)).toBe(true);
    expect(isBoxCompatibleWithWorkspace({ role: "BOX_OWNER" }, "ATHLETE", true)).toBe(false);
    expect(isBoxCompatibleWithWorkspace({ role: "COACH" }, "COACH", true)).toBe(true);
    expect(isBoxCompatibleWithWorkspace({ role: "BOX_OWNER" }, "COACH", true)).toBe(true);
    expect(isBoxCompatibleWithWorkspace({ role: "ATHLETE" }, "COACH", true)).toBe(false);
    expect(isBoxCompatibleWithWorkspace({ role: "BOX_OWNER" }, "ATHLETE", false)).toBe(true);
  });
});

describe("planBoxCreationSelection", () => {
  const coachBox: MemberBox = { id: "a1b2c3d4-1111-4111-8111-abcdef123456", name: "Northline", timeZone: "Europe/Lisbon", role: "BOX_OWNER" };
  const athleteBox: MemberBox = { id: "b2c3d4e5-2222-4222-8222-fedcba654321", name: "Harbor", timeZone: "UTC", role: "ATHLETE" };
  const createdId = "D4E5F6A7-4444-4444-8444-123456ABCDEF";

  it("retains the athlete box and points to /coach when creating on locked /athlete", () => {
    expect(planBoxCreationSelection({
      createdBoxId: createdId,
      initialRole: "ATHLETE",
      lockRole: true,
      currentBoxId: athleteBox.id,
      boxes: [coachBox, athleteBox],
    })).toEqual({
      nextBoxId: athleteBox.id,
      selectCreated: false,
      showCoachWorkspaceLink: true,
    });

    expect(planBoxCreationSelection({
      createdBoxId: createdId,
      initialRole: "ATHLETE",
      lockRole: true,
      currentBoxId: "",
      boxes: [coachBox, athleteBox],
    })).toEqual({
      nextBoxId: athleteBox.id,
      selectCreated: false,
      showCoachWorkspaceLink: true,
    });

    expect(planBoxCreationSelection({
      createdBoxId: createdId,
      initialRole: "ATHLETE",
      lockRole: true,
      currentBoxId: "",
      boxes: [coachBox],
    })).toEqual({
      nextBoxId: "",
      selectCreated: false,
      showCoachWorkspaceLink: true,
    });
  });

  it("selects the created owner box on locked /coach and unlocked home", () => {
    expect(planBoxCreationSelection({
      createdBoxId: createdId,
      initialRole: "COACH",
      lockRole: true,
      currentBoxId: "",
      boxes: [],
    })).toEqual({
      nextBoxId: "d4e5f6a7-4444-4444-8444-123456abcdef",
      selectCreated: true,
      showCoachWorkspaceLink: false,
    });

    expect(planBoxCreationSelection({
      createdBoxId: createdId,
      initialRole: "ATHLETE",
      lockRole: false,
      currentBoxId: "",
      boxes: [],
    })).toEqual({
      nextBoxId: "d4e5f6a7-4444-4444-8444-123456abcdef",
      selectCreated: true,
      showCoachWorkspaceLink: false,
    });
  });
});
