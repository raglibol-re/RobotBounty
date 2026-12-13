// Terms are hashed the same way as the D2 evaluator does it in Python:
// json.dumps(document, sort_keys=True, separators=(",", ":"), allow_nan=False) + "\n"
// Python's default ensure_ascii escapes every non-ASCII character as \uXXXX.
import stackTask from "../../../robotics/stack-task.json";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function encodeString(value: string): string {
  return JSON.stringify(value).replace(
    /[\u0080-\uffff]/g,
    (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
  );
}

function encode(value: Json): string {
  if (value === null || typeof value === "boolean") return String(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Terms cannot contain NaN or Infinity.");
    return JSON.stringify(value);
  }
  if (typeof value === "string") return encodeString(value);
  if (Array.isArray(value)) return `[${value.map(encode).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${encodeString(k)}:${encode(value[k])}`).join(",")}}`;
}

export function canonical(document: Json): Uint8Array {
  return new TextEncoder().encode(encode(document) + "\n");
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface CustomTerms {
  task: string;
  license: string;
}

export function customTermsDocument(terms: CustomTerms): Json {
  return { task: terms.task.trim(), license: terms.license.trim() };
}

export const termsHash = (document: Json) => sha256Hex(canonical(document));

export interface KnownTask {
  name: string;
  task: string;
  license: string;
  document: Json;
}

export const STACKING: KnownTask = {
  name: "SO-101 stacking v1",
  task: stackTask.task,
  license: stackTask.license,
  document: stackTask as Json,
};

// Task text is only stored off-chain. The UI can show it for terms it knows.
const known = new Map<string, KnownTask>();
export async function knownTask(hash: string): Promise<KnownTask | undefined> {
  if (known.size === 0) known.set(await termsHash(STACKING.document), STACKING);
  return known.get(hash);
}
