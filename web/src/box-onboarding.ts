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
 * True when an unavailable-box failure (`unavailableBoxId`) still matches the currently selected `activeBoxId`.
 */
export function shouldClearUnavailableBox(activeBoxId: string, unavailableBoxId: string): boolean {
  const normalizedUnavailable = normalizeBoxUuid(unavailableBoxId);
  if (!normalizedUnavailable) return false;
  return normalizeBoxUuid(activeBoxId) === normalizedUnavailable;
}

/**
 * True when a membership's role can satisfy API endpoints for the active workspace route.
 * Unlocked home allows switching roles; locked `/athlete` requires `ATHLETE`; locked `/coach` requires `BOX_OWNER` or `COACH`.
 */
export function isBoxCompatibleWithWorkspace(
  box: Pick<MemberBox, "role">,
  initialRole: WorkspaceRole,
  lockRole: boolean,
): boolean {
  if (!lockRole) return true;
  if (initialRole === "ATHLETE") return box.role === "ATHLETE";
  return box.role === "BOX_OWNER" || box.role === "COACH";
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
 * Keeps a valid route-compatible stored box ID, switches to a route-compatible membership when available,
 * and avoids auto-selecting a box whose membership role would 403 on locked `/athlete` or `/coach`.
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
  const compatibleBoxes = boxes.filter(box => isBoxCompatibleWithWorkspace(box, initialRole, lockRole));
  const matchedCompatible = isBoxUuid(trimmed) ? findMemberBox(compatibleBoxes, trimmed) : undefined;
  if (matchedCompatible) {
    return { boxId: matchedCompatible.id, notice: "", error: "" };
  }

  const matchedIncompatible = isBoxUuid(trimmed) ? findMemberBox(boxes, trimmed) : undefined;
  const preferred = compatibleBoxes[0];
  if (preferred) {
    if (matchedIncompatible) {
      return {
        boxId: preferred.id,
        notice: `Switched to your ${initialRole === "ATHLETE" ? "athlete" : "coach"} box (${preferred.name}).`,
        error: "",
      };
    }
    return {
      boxId: preferred.id,
      notice: trimmed
        ? `Switched to your active box (${preferred.name}). The previous saved box ID was unavailable.`
        : "",
      error: "",
    };
  }

  if (boxes.length > 0 && (!trimmed || matchedIncompatible)) {
    return {
      boxId: "",
      notice: initialRole === "ATHLETE"
        ? "None of your active boxes have an athlete membership. Enter an athlete box ID or open the coach workspace."
        : "None of your active boxes have a coach or owner membership. Create a box or open the athlete workspace.",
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
 * Decides which box should be selected immediately after creating a box (`POST /api/boxes` returns `BOX_OWNER`):
 * on locked `/athlete`, retains an athlete-role box instead of selecting the new owner box and points to `/coach`.
 */
export function planBoxCreationSelection({
  createdBoxId,
  initialRole,
  lockRole,
  currentBoxId,
  boxes,
}: {
  createdBoxId: string;
  initialRole: WorkspaceRole;
  lockRole: boolean;
  currentBoxId: string;
  boxes: readonly MemberBox[];
}): { nextBoxId: string; selectCreated: boolean; showCoachWorkspaceLink: boolean } {
  if (lockRole && initialRole === "ATHLETE") {
    const current = findMemberBox(boxes, currentBoxId);
    if (current && current.role === "ATHLETE") {
      return { nextBoxId: current.id, selectCreated: false, showCoachWorkspaceLink: true };
    }
    const existingAthlete = boxes.find(box => box.role === "ATHLETE");
    return { nextBoxId: existingAthlete?.id ?? "", selectCreated: false, showCoachWorkspaceLink: true };
  }
  return { nextBoxId: normalizeBoxUuid(createdBoxId), selectCreated: true, showCoachWorkspaceLink: false };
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

export type ManualBoxInputOutcome =
  | { kind: "empty" }
  | { kind: "partial" }
  | { kind: "deferred" }
  | { kind: "incompatible"; error: string }
  | { kind: "select"; boxId: string };

/**
 * Evaluates manual Box ID input against loaded memberships and locked-route role boundaries,
 * deferring activation on locked routes until discovery settles and rejecting incompatible boxes.
 */
export function resolveManualBoxInput({
  input,
  boxes,
  initialRole,
  lockRole,
  boxesLoaded = true,
}: {
  input: string;
  boxes: readonly MemberBox[];
  initialRole: WorkspaceRole;
  lockRole: boolean;
  boxesLoaded?: boolean;
}): ManualBoxInputOutcome {
  const trimmed = input.trim();
  if (trimmed === "") return { kind: "empty" };
  if (!isBoxUuid(trimmed)) return { kind: "partial" };
  if (lockRole && !boxesLoaded) return { kind: "deferred" };
  const matched = findMemberBox(boxes, trimmed);
  if (matched && !isBoxCompatibleWithWorkspace(matched, initialRole, lockRole)) {
    const roleLabel = matched.role === "BOX_OWNER" ? "box owner" : matched.role === "COACH" ? "coach" : "athlete";
    const error = initialRole === "ATHLETE"
      ? `${matched.name} has a ${roleLabel} membership. Athlete routes require an athlete membership—open the coach workspace to manage it.`
      : `${matched.name} has an athlete membership. Coach routes require a coach or owner membership—open the athlete workspace instead.`;
    return { kind: "incompatible", error };
  }
  return { kind: "select", boxId: matched?.id ?? normalizeBoxUuid(trimmed) };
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
