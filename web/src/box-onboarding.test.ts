import { describe, expect, it } from "vitest";
import { ApiError } from "./api-client";
import { sessionRoles, type AuthSession } from "./auth";
import {
  BOX_UNAVAILABLE_MESSAGE,
  canCreateBox,
  isBoxUnavailable,
  isBoxUuid,
  resolveBoxSelection,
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
  const coachBox: MemberBox = { id: "11111111-1111-1111-1111-111111111111", name: "Northline", timeZone: "Europe/Lisbon", role: "BOX_OWNER" };
  const athleteBox: MemberBox = { id: "22222222-2222-2222-2222-222222222222", name: "Harbor", timeZone: "UTC", role: "ATHLETE" };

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
