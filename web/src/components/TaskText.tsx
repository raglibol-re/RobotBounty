import { useEffect, useState } from "react";
import { knownTask, type KnownTask } from "../lib/terms";
import { toHex } from "../lib/format";

// The contract stores only the terms hash. Task text is shown for terms this app knows.
export function useTask(termsHash: Uint8Array) {
  const hash = toHex(termsHash);
  const [task, setTask] = useState<KnownTask | null | undefined>();
  useEffect(() => {
    knownTask(hash).then((found) => setTask(found ?? null));
  }, [hash]);
  return { hash, task };
}
