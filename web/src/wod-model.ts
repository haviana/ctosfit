import type { BoardMovement, BoardSection } from "./board-model";
import type { MovementTarget, SetGroup, VariantDetail } from "./workout-prescription";

export type WodPattern = "FOR_TIME" | "EMOM" | "AMRAP" | "FIND_1RM";
export type QuantityKind = "REPETITIONS" | "DISTANCE" | "CALORIES" | "DURATION";

export function parseRepScheme(text: string): number[] {
  if (!text.trim()) return [];
  if (!/^\s*\d+(?:\s*[-–,]\s*\d+)*\s*$/.test(text)) throw new Error("Enter a rep ladder such as 21-15-9.");
  const counts = text.split(/[-–,]/).map(part => Number(part.trim()));
  if (counts.length > 100 || counts.some(count => !Number.isSafeInteger(count) || count < 1)) {
    throw new Error("Rep ladder values must be positive whole numbers (up to 100 rounds).");
  }
  return counts;
}

function detailFor(movement: BoardMovement): VariantDetail {
  return movement.variantDetails?.RX ?? {
    exerciseId: movement.exerciseId,
    movementName: movement.name,
    setGroups: [{ id: crypto.randomUUID(), sets: 1, targets: movement.variants?.RX ?? [] }],
  };
}

function withRxGroups(movement: BoardMovement, detail: VariantDetail, groups: SetGroup[]): BoardMovement {
  return {
    ...movement,
    variants: { ...movement.variants, RX: groups.flatMap(group => group.targets) },
    variantDetails: { ...movement.variantDetails, RX: { ...detail, setGroups: groups } },
  };
}

export function applyRepSchemeToMovement(movement: BoardMovement, scheme: number[]): BoardMovement {
  if (scheme.length === 0) return movement;
  const detail = detailFor(movement);
  const firstLoad = detail.setGroups.flatMap(group => group.targets).find(target => target.kind === "LOAD");
  const groups = scheme.map((count, index): SetGroup => {
    const previous = detail.setGroups[index];
    const load = previous?.targets.find(target => target.kind === "LOAD") ?? firstLoad;
    return {
      id: previous?.id ?? crypto.randomUUID(),
      sets: 1,
      targets: [{ kind: "REPETITIONS", value: String(count) }, ...(load ? [load] : [])],
      ...(previous?.restSeconds ? { restSeconds: previous.restSeconds } : {}),
    };
  });
  return withRxGroups(movement, detail, groups);
}

export function setRepScheme(section: BoardSection, text: string): BoardSection {
  try {
    const scheme = parseRepScheme(text);
    return { ...section, repSchemeText: text, movements: scheme.length ? section.movements.map(movement => applyRepSchemeToMovement(movement, scheme)) : section.movements };
  } catch {
    return { ...section, repSchemeText: text };
  }
}

export function prepareWodMovement(section: BoardSection, movement: BoardMovement): BoardMovement {
  if (section.format === "FIND_1RM") return setOneRepMaxMovement(movement);
  if (section.format === "FOR_TIME" && section.repSchemeText) {
    try { return applyRepSchemeToMovement(movement, parseRepScheme(section.repSchemeText)); }
    catch { return movement; }
  }
  return movement;
}

export function setWodPattern(section: BoardSection, pattern: WodPattern): BoardSection {
  const base = { ...section, format: pattern, variantFormats: {} };
  switch (pattern) {
    case "FIND_1RM": return {
      ...base, formatDetails: null, intent: "STRENGTH", scoreType: "LOAD", reps: "1",
      movements: section.movements.map(setOneRepMaxMovement),
    };
    case "EMOM": return { ...base, formatDetails: { kind: "EMOM", intervalSeconds: 60 }, intent: "CONDITIONING", scoreType: "NONE" };
    case "AMRAP": return { ...base, formatDetails: { kind: "AMRAP" }, intent: "CONDITIONING", scoreType: "ROUNDS_AND_REPS" };
    case "FOR_TIME": return { ...base, formatDetails: { kind: "FOR_TIME" }, intent: "CONDITIONING", scoreType: "TIME" };
  }
}

function setOneRepMaxMovement(movement: BoardMovement): BoardMovement {
  return setRxLoad(setRxQuantity(movement, "REPETITIONS", "1"), "", "", "KILOGRAMS");
}

export function rxQuantity(movement: BoardMovement): MovementTarget | undefined {
  const targets = movement.variantDetails?.RX?.setGroups[0]?.targets ?? movement.variants?.RX ?? [];
  return targets.find(target => ["REPETITIONS", "DISTANCE", "CALORIES", "DURATION"].includes(target.kind));
}

export function rxLoad(movement: BoardMovement): MovementTarget | undefined {
  const targets = movement.variantDetails?.RX?.setGroups[0]?.targets ?? movement.variants?.RX ?? [];
  return targets.find(target => target.kind === "LOAD");
}

export function setRxQuantity(movement: BoardMovement, kind: QuantityKind, value: string, unit?: string): BoardMovement {
  const detail = detailFor(movement);
  const previous = detail.setGroups[0];
  const retained = previous.targets.filter(target => !["REPETITIONS", "DISTANCE", "CALORIES", "DURATION"].includes(target.kind));
  const quantity: MovementTarget = { kind, value, ...(kind === "DISTANCE" ? { unit: unit ?? "METERS" } : {}) };
  return withRxGroups(movement, detail, [{ ...previous, targets: [quantity, ...retained] }, ...detail.setGroups.slice(1)]);
}

export function setRxLoad(movement: BoardMovement, male: string, female: string, unit: string): BoardMovement {
  const detail = detailFor(movement);
  const groups = detail.setGroups.map(group => {
    const targets = group.targets.filter(target => target.kind !== "LOAD");
    if (male || female) targets.push({ kind: "LOAD", value: male, unit, ...(female ? { femaleValue: female } : {}) });
    return { ...group, targets };
  });
  return withRxGroups(movement, detail, groups);
}

export function defaultQuantityKind(defaultMeasure?: string | null): QuantityKind {
  if (defaultMeasure === "DISTANCE") return "DISTANCE";
  if (defaultMeasure === "CALORIES") return "CALORIES";
  if (defaultMeasure === "TIME") return "DURATION";
  return "REPETITIONS";
}
