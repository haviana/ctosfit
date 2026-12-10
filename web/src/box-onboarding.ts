import { ApiError } from "./api-client";

export const SELECTED_BOX_STORAGE_KEY = "ctosfit.selectedBox";

export const BOX_UNAVAILABLE_MESSAGE =
  "That box isn't available to your account. Create a box, or enter the box ID your owner gave you.";

export type WorkspaceRole = "BOX_OWNER" | "COACH" | "ATHLETE";

export type MemberBox = {
  id: string;
  name: string;
  timeZone: string;
  role: WorkspaceRole;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isBoxUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

/** Normalizes a candidate UUID input by trimming whitespace and lowercasing hex digits. */
export function normalizeBoxUuid(value: string): string {
  return value.trim().toLowerCase();
}

/** Finds a box membership matching `boxId` case-insensitively, or `undefined` when blank or absent. */
export function findMemberBox(boxes: readonly MemberBox[], boxId: string): MemberBox | undefined {
  const normalized = normalizeBoxUuid(boxId);
  if (!normalized) return undefined;
  return boxes.find(box => box.id.toLowerCase() === normalized);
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
  initialRole: WorkspaceRole;
  lockRole: boolean;
}): { boxId: string; notice: string; error: string } {
  const trimmed = storedBoxId.trim();
  const matched = isBoxUuid(trimmed) ? findMemberBox(boxes, trimmed) : undefined;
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

/**
 * Resolves the effective workspace role: unlocked home workspace follows user selection, locked `/athlete`
 * stays `ATHLETE`, and locked `/coach` promotes to `BOX_OWNER` when the selected box or session holds it.
 */
export function resolveWorkspaceRole({
  initialRole,
  lockRole,
  selectedRole,
  selectedMembership,
  sessionRoles,
}: {
  initialRole: WorkspaceRole;
  lockRole: boolean;
  selectedRole: WorkspaceRole;
  selectedMembership?: MemberBox;
  sessionRoles: readonly string[];
}): WorkspaceRole {
  if (!lockRole) return selectedRole;
  if (initialRole === "ATHLETE") return "ATHLETE";
  if (selectedMembership) {
    return selectedMembership.role === "BOX_OWNER" ? "BOX_OWNER" : "COACH";
  }
  return sessionRoles.includes("BOX_OWNER") ? "BOX_OWNER" : "COACH";
}

export type BoxDiscoveryOutcome =
  | { kind: "preserve" }
  | { kind: "apply"; boxId: string; boxIdInput: string; notice: string; error: string };

/**
 * Reconciles asynchronous `/api/boxes/mine` discovery with any edits made while discovery was in flight,
 * preserving manual typing or selections rather than overwriting them on completion or failure.
 */
export function reconcileBoxDiscovery({
  manualEditDuringLoad,
  storedBoxId,
  result,
  initialRole,
  lockRole,
}: {
  manualEditDuringLoad: boolean;
  storedBoxId: string;
  result: { ok: true; boxes: readonly MemberBox[] } | { ok: false; error: string };
  initialRole: WorkspaceRole;
  lockRole: boolean;
}): BoxDiscoveryOutcome {
  if (manualEditDuringLoad) return { kind: "preserve" };
  if (result.ok) {
    const resolved = resolveBoxSelection({ storedBoxId, boxes: result.boxes, initialRole, lockRole });
    return { kind: "apply", boxId: resolved.boxId, boxIdInput: resolved.boxId, notice: resolved.notice, error: resolved.error };
  }
  const trimmed = storedBoxId.trim();
  if (isBoxUuid(trimmed)) {
    const normalized = normalizeBoxUuid(trimmed);
    return { kind: "apply", boxId: normalized, boxIdInput: normalized, notice: "", error: result.error };
  }
  return { kind: "apply", boxId: "", boxIdInput: "", notice: "", error: result.error };
}

/**
 * Resolves a failed workspace load by inspecting the box-profile probe only while the request remains current,
 * preventing late 403/404 responses for a previous box from clearing a newly selected box.
 */
export async function resolveWorkspaceLoadFailure({
  isCurrent,
  boxProfileRequest,
  onBoxUnavailable,
  onError,
  errorMessage,
}: {
  isCurrent: () => boolean;
  boxProfileRequest: Promise<{ ok: true; value: unknown } | { ok: false; unavailable?: boolean }>;
  onBoxUnavailable: () => void;
  onError: (message: string) => void;
  errorMessage: string;
}): Promise<void> {
  if (!isCurrent()) return;
  const boxResult = await boxProfileRequest;
  if (!isCurrent()) return;
  if (!boxResult.ok && boxResult.unavailable) onBoxUnavailable();
  else onError(errorMessage);
}
