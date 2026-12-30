import { useEffect, useState } from "react";
import { listBounties, type BountyEntry } from "./stellar";
import { STACKING, termsHash } from "./terms";
import { useDeadline } from "./useDeadline";

let pending: Promise<BountyEntry[]> | undefined;

function load() {
  pending ??= listBounties().finally(() => { pending = undefined; });
  return pending;
}

export function useBounties() {
  const [entries, setEntries] = useState<BountyEntry[]>();
  const [error, setError] = useState<string>();
  const [stackHash, setStackHash] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    load().then((result) => {
      if (current) setEntries(result);
    }).catch((failure: unknown) => {
      if (current) setError(failure instanceof Error ? failure.message : String(failure));
    });
    return () => { current = false; };
  }, [attempt]);
  useEffect(() => {
    let current = true;
    termsHash(STACKING.document).then((hash) => { if (current) setStackHash(hash); });
    return () => { current = false; };
  }, []);

  const now = Date.now();
  const nextDeadline = entries?.reduce<number | undefined>((next, entry) => {
    const deadline = Number(entry.bounty?.deadline) * 1000;
    return deadline > now && (next === undefined || deadline < next) ? deadline : next;
  }, undefined);
  useDeadline(nextDeadline);

  function retry() {
    setError(undefined);
    setEntries(undefined);
    setAttempt((value) => value + 1);
  }

  return { entries, error, retry, stackHash };
}
