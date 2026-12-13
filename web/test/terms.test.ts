import { describe, expect, it } from "vitest";
import { STACKING, canonical, customTermsDocument, knownTask, termsHash } from "../src/lib/terms";

// Reference values computed with the Python canonical() from robotics/stacking.py.
const STACKING_HASH = "65bedceb9bc7e19919cc5bac367db63eb4cfe04c2bdc77acd1e5d43d48b9b0da";

describe("terms hash", () => {
  it("matches the evaluator's TERMS_HASH for the stacking task", async () => {
    expect(await termsHash(STACKING.document)).toBe(STACKING_HASH);
    expect((await knownTask(STACKING_HASH))?.name).toBe("SO-101 stacking v1");
  });

  it("escapes like Python's json.dumps", async () => {
    const document = { task: 'Grüße "x"\n', license: "CC0" };
    expect(new TextDecoder().decode(canonical(document))).toBe(
      '{"license":"CC0","task":"Gr\\u00fc\\u00dfe \\"x\\"\\n"}\n',
    );
    expect(await termsHash(document)).toBe("87ea0f884edcc6f892393a29e716bf897133fc7205b80d80be995629003c3899");
  });

  it("sorts keys and trims custom terms", () => {
    const bytes = canonical(customTermsDocument({ task: "  Fold a towel ", license: "CC-BY-4.0" }));
    expect(new TextDecoder().decode(bytes)).toBe('{"license":"CC-BY-4.0","task":"Fold a towel"}\n');
  });

  it("does not know arbitrary hashes", async () => {
    expect(await knownTask("00".repeat(32))).toBeUndefined();
  });
});
