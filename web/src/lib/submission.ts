import { sha256Hex } from "./terms";

// Matches MAX_BYTES in robotics/stacking.py, well below Vercel's 4.5 MB request limit.
export const MAX_SUBMISSION_BYTES = 1_000_000;

export function checkSize(size: number): string | null {
  if (size === 0) return "The file is empty.";
  if (size > MAX_SUBMISSION_BYTES)
    return `The file is ${(size / 1e6).toFixed(2)} MB. The evaluator accepts at most 1 MB per submission.`;
  return null;
}

export const submissionId = (bytes: Uint8Array) => sha256Hex(bytes);
