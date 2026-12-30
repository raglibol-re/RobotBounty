import { useCallback, useRef, useState } from "react";
import { txUrl } from "../config";

export type TxState =
  | { status: "idle" }
  | { status: "pending"; label: string }
  | { status: "success"; label: string; hash?: string }
  | { status: "error"; message: string };

export function useTx() {
  const [state, setState] = useState<TxState>({ status: "idle" });
  const running = useRef(false);
  const run = useCallback(
    async <T,>(label: string, action: () => Promise<T & { hash?: string }>, done?: (value: T) => string) => {
      if (running.current) return;
      running.current = true;
      setState({ status: "pending", label });
      try {
        const value = await action();
        setState({ status: "success", label: done ? done(value) : label, hash: value.hash });
        return value;
      } catch (error) {
        setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
        return undefined;
      } finally {
        running.current = false;
      }
    },
    [],
  );
  return { state, run, busy: state.status === "pending" };
}

export function TxStatus({ state }: { state: TxState }) {
  if (state.status === "idle") return null;
  if (state.status === "pending")
    return <p className="notice pending" role="status">{state.label}: waiting for signature and confirmation…</p>;
  if (state.status === "error") return <p className="notice error" role="alert">{state.message}</p>;
  return (
    <p className="notice success" role="status">
      {state.label}: confirmed.{" "}
      {state.hash && (
        <a href={txUrl(state.hash)} target="_blank" rel="noreferrer">
          View transaction on stellar.expert
        </a>
      )}
    </p>
  );
}
