// @vitest-environment node
// ^ Server code: runs in plain Node.js, not in the fake browser (jsdom) the UI tests use.

/**
 * Tests for the Qdrant helpers (server/qdrant/helpers.ts): input checks, building Qdrant's filter format
 * from our `ChunkFilter`, and reading search results. No Qdrant server is involved.
 */
import { describe, expect, it } from "vitest";
import { assertDenseVector, assertSparseVector, buildFilter, toSearchHits } from "./helpers";

/** A valid 384-number vector (the size the collection uses). */
const vectorOf = (length: number, value = 0.1) => Array.from({ length }, () => value);

describe("buildFilter", () => {
  it("returns undefined when there is nothing to filter, so the query gets no filter", () => {
    expect(buildFilter()).toBeUndefined();
    expect(buildFilter({})).toBeUndefined();
    expect(buildFilter({ pages: {} })).toBeUndefined();
  });

  it("turns every id/title/index field into an exact-match condition, all required (must)", () => {
    expect(
      buildFilter({ documentId: "74f953eb-0a2a-5d09-9ce5-4f0e9c7ca1f3", chunkId: "c-7", sectionTitle: "Intro", chunkIndex: 0 }),
    ).toEqual({
      must: [
        { key: "document_id", match: { value: "74f953eb-0a2a-5d09-9ce5-4f0e9c7ca1f3" } },
        { key: "chunk_id", match: { value: "c-7" } },
        { key: "section_title", match: { value: "Intro" } },
        { key: "chunk_index", match: { value: 0 } },
      ],
    });
  });

  it("keeps chunks whose pages overlap the range: ends on/after `from`, starts on/before `to`", () => {
    expect(buildFilter({ pages: { from: 3, to: 5 } })).toEqual({
      must: [
        { key: "page_end", range: { gte: 3 } },
        { key: "page_start", range: { lte: 5 } },
      ],
    });
  });

  it("supports a page range with only one end", () => {
    expect(buildFilter({ pages: { from: 10 } })).toEqual({
      must: [{ key: "page_end", range: { gte: 10 } }],
    });
    expect(buildFilter({ pages: { to: 2 } })).toEqual({
      must: [{ key: "page_start", range: { lte: 2 } }],
    });
  });

  it("adds keywords as a full-text match on `text`: all words by default", () => {
    expect(buildFilter(undefined, { text: "vector database" })).toEqual({
      must: [{ key: "text", match: { text: "vector database" } }],
    });
    expect(buildFilter(undefined, { text: "vector database", mode: "all" })).toEqual({
      must: [{ key: "text", match: { text: "vector database" } }],
    });
  });

  it("matches any of the keywords with mode 'any'", () => {
    expect(buildFilter(undefined, { text: "qdrant milvus", mode: "any" })).toEqual({
      must: [{ key: "text", match: { text_any: "qdrant milvus" } }],
    });
  });

  it("combines payload filters and keywords in one must list", () => {
    expect(buildFilter({ documentId: "74f953eb-0a2a-5d09-9ce5-4f0e9c7ca1f3" }, { text: "rag" })).toEqual({
      must: [
        { key: "document_id", match: { value: "74f953eb-0a2a-5d09-9ce5-4f0e9c7ca1f3" } },
        { key: "text", match: { text: "rag" } },
      ],
    });
  });
});

describe("assertDenseVector", () => {
  it("accepts exactly 384 finite numbers", () => {
    expect(() => assertDenseVector(vectorOf(384))).not.toThrow();
  });

  it.each([
    ["too short", 383],
    ["too long", 385],
    ["empty", 0],
  ])("rejects a vector that is %s", (_case, length) => {
    expect(() => assertDenseVector(vectorOf(length))).toThrow(/384/);
  });

  it("rejects NaN and Infinity", () => {
    const withNaN = vectorOf(384);
    withNaN[10] = Number.NaN;
    const withInfinity = vectorOf(384);
    withInfinity[0] = Number.POSITIVE_INFINITY;

    expect(() => assertDenseVector(withNaN)).toThrow(/finite/);
    expect(() => assertDenseVector(withInfinity)).toThrow(/finite/);
  });
});

describe("assertSparseVector", () => {
  it("accepts matching indices and values, also when empty", () => {
    expect(() => assertSparseVector({ indices: [0, 42, 1000], values: [0.5, 1.2, 0.1] })).not.toThrow();
    expect(() => assertSparseVector({ indices: [], values: [] })).not.toThrow();
  });

  it("rejects lists of different lengths", () => {
    expect(() => assertSparseVector({ indices: [1, 2], values: [0.5] })).toThrow(/as many values as indices/);
  });

  it.each([
    ["negative", -1],
    ["not whole", 1.5],
  ])("rejects an index that is %s", (_case, index) => {
    expect(() => assertSparseVector({ indices: [index], values: [0.5] })).toThrow(/indices/);
  });

  it("rejects values that aren't finite", () => {
    expect(() => assertSparseVector({ indices: [1], values: [Number.NaN] })).toThrow(/finite/);
  });
});

describe("toSearchHits", () => {
  it("keeps id, score and payload of each point, in Qdrant's order", () => {
    const hits = toSearchHits({
      points: [
        {
          id: "3f2b1c9e-0000-5000-8000-000000000001",
          version: 4,
          score: 0.91,
          payload: { title: "Guide", text: "Qdrant stores vectors.", page_start: 1, page_end: 2 },
        },
        { id: 7, version: 1, score: 0.42, payload: { text: "Second" } },
      ],
    });

    expect(hits).toEqual([
      {
        id: "3f2b1c9e-0000-5000-8000-000000000001",
        score: 0.91,
        payload: { title: "Guide", text: "Qdrant stores vectors.", page_start: 1, page_end: 2 },
      },
      { id: 7, score: 0.42, payload: { text: "Second" } },
    ]);
  });

  it("uses an empty payload when Qdrant sends none", () => {
    expect(toSearchHits({ points: [{ id: 1, version: 0, score: 0.5 }] })).toEqual([
      { id: 1, score: 0.5, payload: {} },
    ]);
    expect(toSearchHits({ points: [{ id: 2, version: 0, score: 0.3, payload: null }] })).toEqual([
      { id: 2, score: 0.3, payload: {} },
    ]);
  });

  it("returns an empty list when nothing matched", () => {
    expect(toSearchHits({ points: [] })).toEqual([]);
  });
});
