import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MAX_SUBMISSION_BYTES, checkSize, submissionId } from "../src/lib/submission";

describe("submission id", () => {
  it("is the SHA-256 of the exact file bytes", async () => {
    const bytes = new TextEncoder().encode('{"actions":[]}\n');
    expect(await submissionId(bytes)).toBe(createHash("sha256").update(bytes).digest("hex"));
  });

  it("matches the id of a file on disk", async () => {
    const bytes = new Uint8Array(readFileSync(new URL("../package.json", import.meta.url)));
    expect(await submissionId(bytes)).toBe(createHash("sha256").update(bytes).digest("hex"));
  });

  it("rejects empty and oversized files before upload", () => {
    expect(checkSize(0)).toMatch(/empty/);
    expect(checkSize(MAX_SUBMISSION_BYTES)).toBeNull();
    expect(checkSize(MAX_SUBMISSION_BYTES + 1)).toMatch(/at most 1 MB/);
  });
});
