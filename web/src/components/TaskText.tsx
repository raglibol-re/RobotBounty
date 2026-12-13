import { useEffect, useState } from "react";
import { knownTask, type KnownTask } from "../lib/terms";
import { short, toHex } from "../lib/format";

// The contract stores only the terms hash. Task text is shown for terms this app knows.
export function useTask(termsHash: Uint8Array) {
  const hash = toHex(termsHash);
  const [task, setTask] = useState<KnownTask | null | undefined>();
  useEffect(() => {
    knownTask(hash).then((found) => setTask(found ?? null));
  }, [hash]);
  return { hash, task };
}

export function TaskText({ termsHash, full = false }: { termsHash: Uint8Array; full?: boolean }) {
  const { hash, task } = useTask(termsHash);
  if (task === undefined) return <span>…</span>;
  if (task === null)
    return (
      <span>
        Custom terms <code title={hash}>{full ? hash : short(hash, 8)}</code>
      </span>
    );
  return (
    <span>
      {task.task} <span className="muted">({task.name}, {task.license})</span>
    </span>
  );
}
