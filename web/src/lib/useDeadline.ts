import { useEffect, useState } from "react";

export function useDeadline(deadlineMs: number | undefined) {
  const [version, refresh] = useState(0);

  useEffect(() => {
    if (deadlineMs === undefined) return;
    const remaining = deadlineMs - Date.now();
    if (remaining <= 0) return;
    const timeout = window.setTimeout(
      () => refresh((previous) => previous + 1),
      Math.min(Math.max(remaining, 0), 2_147_483_647),
    );
    return () => window.clearTimeout(timeout);
  }, [deadlineMs, version]);
}
