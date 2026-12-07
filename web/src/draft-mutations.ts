export type DraftMutationCall = <T>(path: string, init?: RequestInit) => Promise<T>;

export type DraftMutationResult<T> = { skipped: true } | { skipped: false; value: T };

/** Coordinates draft edits, renames, and publications so slow requests cannot race. */
export function createDraftMutationRunner({
  call,
  onBusy,
}: {
  call: DraftMutationCall;
  onBusy: (busy: boolean) => void;
}) {
  let inFlight = false;

  return {
    isBusy: () => inFlight,
    async run<T>(task: (call: DraftMutationCall) => Promise<T>): Promise<DraftMutationResult<T>> {
      if (inFlight) return { skipped: true };
      inFlight = true;
      onBusy(true);
      try {
        return { skipped: false, value: await task(call) };
      } finally {
        inFlight = false;
        onBusy(false);
      }
    },
  };
}
