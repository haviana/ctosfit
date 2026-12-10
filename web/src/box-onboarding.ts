import { ApiError } from "./api-client";

export const SELECTED_BOX_STORAGE_KEY = "ctosfit.selectedBox";

export const BOX_UNAVAILABLE_MESSAGE =
  "That box isn't available to your account. Create a box, or enter the box ID your owner gave you.";

export type MemberBox = {
  id: string;
  name: string;
  timeZone: string;
  role: "BOX_OWNER" | "COACH" | "ATHLETE";
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isBoxUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

/** Owners and coaches can start a box; athletes join an existing box with an ID supplied by an owner. */
export function canCreateBox(roles: readonly string[]): boolean {
  return roles.includes("BOX_OWNER") || roles.includes("COACH");
}

/**
 * True when the selected-box probe (`GET /api/boxes/current`) shows the stored box ID cannot be used: the ID is
 * malformed (400), the account has no active membership in it (403) or it no longer exists (404). The probe has no
 * role requirement, so a 403 here is a membership problem and never a wrong-workspace problem.
 */
export function isBoxUnavailable(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 400 || error.status === 403 || error.status === 404);
}

/**
 * Resolves the active box after loading the user's memberships from `GET /api/boxes/mine`.
 * Keeps a valid stored box ID, falls back cleanly to an active membership when the stored ID is empty or stale,
 * and clears unavailable stored IDs when the user has no active boxes yet.
 */
export function resolveBoxSelection({
  storedBoxId,
  boxes,
  initialRole,
  lockRole,
}: {
  storedBoxId: string;
  boxes: readonly MemberBox[];
  initialRole: "BOX_OWNER" | "COACH" | "ATHLETE";
  lockRole: boolean;
}): { boxId: string; notice: string; error: string } {
  const trimmed = storedBoxId.trim();
  const matched = isBoxUuid(trimmed)
    ? boxes.find(box => box.id.toLowerCase() === trimmed.toLowerCase())
    : undefined;
  if (matched) {
    return { boxId: matched.id, notice: "", error: "" };
  }

  const preferred = lockRole
    ? (initialRole === "ATHLETE"
        ? boxes.find(box => box.role === "ATHLETE")
        : boxes.find(box => box.role === "BOX_OWNER" || box.role === "COACH")) ?? boxes[0]
    : boxes[0];

  if (preferred) {
    return {
      boxId: preferred.id,
      notice: trimmed
        ? `Switched to your active box (${preferred.name}). The previous saved box ID was unavailable.`
        : "",
      error: "",
    };
  }

  return {
    boxId: "",
    notice: "",
    error: trimmed ? BOX_UNAVAILABLE_MESSAGE : "",
  };
}
