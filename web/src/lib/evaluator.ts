import { config } from "../config";

export interface EvaluatorHealth {
  ok: boolean;
  evaluator: string;
  contract: string;
  terms_hash: string;
  max_bytes: number;
}

export interface SubmissionResult {
  submission_id: string;
  status: "accepted" | "rejected" | "duplicate";
  reason?: string;
  tx_hash?: string;
}

async function json<T>(response: Response): Promise<T> {
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`The evaluator answered with HTTP ${response.status}.`);
  }
  if (!response.ok) {
    const message = (body as { error?: string }).error;
    throw new Error(message ?? `The evaluator answered with HTTP ${response.status}.`);
  }
  return body as T;
}

export async function evaluatorHealth(base = config.evaluatorUrl): Promise<EvaluatorHealth> {
  return json<EvaluatorHealth>(await fetch(`${base}/health`));
}

export async function submitDemonstration(
  file: Blob,
  bountyId: bigint,
  contributor: string,
  base = config.evaluatorUrl,
): Promise<SubmissionResult> {
  const form = new FormData();
  form.append("file", file, "submission.json");
  form.append("bounty_id", bountyId.toString());
  form.append("contributor", contributor);
  return json<SubmissionResult>(await fetch(`${base}/submissions`, { method: "POST", body: form }));
}
