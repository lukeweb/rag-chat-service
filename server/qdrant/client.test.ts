// @vitest-environment node
// ^ Server code: runs in plain Node.js, not in the fake browser (jsdom) the UI tests use.

/**
 * Tests for QdrantClient (server/qdrant/client.ts).
 *
 * Unit tests don't talk to a real Qdrant server. Instead the client gets a fake `api` with the same two
 * methods as the official library (`query`, `createPayloadIndex`). The fake records what it was asked
 * and returns a prepared answer, so each test checks:
 *   - the exact request the client sends (collection name and request body), and
 *   - what the client returns for Qdrant's answer.
 */
import { describe, expect, it, vi } from "vitest";
import { QdrantClient } from "./client";
import type { QdrantQueryApi } from "./types";

const COLLECTION = "documents";

/** A valid 384-number query vector, as the embedding model would make it. */
const QUERY_VECTOR = Array.from({ length: 384 }, () => 0.1);

/** What the fake Qdrant answers to every query: two points. */
const QDRANT_ANSWER = {
  points: [
    { id: "a1", version: 1, score: 0.9, payload: { text: "Qdrant is a vector database.", page_start: 1 } },
    { id: "b2", version: 1, score: 0.7 },
  ],
};

/** The hits the client should return for QDRANT_ANSWER. */
const EXPECTED_HITS = [
  { id: "a1", score: 0.9, payload: { text: "Qdrant is a vector database.", page_start: 1 } },
  { id: "b2", score: 0.7, payload: {} },
];

/** Builds a client with a fake api, and returns both so tests can inspect the calls. */
function setup() {
  const api = {
    query: vi.fn().mockResolvedValue(QDRANT_ANSWER),
    createPayloadIndex: vi.fn().mockResolvedValue({ operation_id: 1, status: "completed" }),
  };
  const client = new QdrantClient(api as unknown as QdrantQueryApi, COLLECTION);
  return { api, client };
}

describe("QdrantClient.semanticSearch", () => {
  it("sends one query with the vector, the limit and payload on, and returns the hits", async () => {
    const { api, client } = setup();

    const hits = await client.semanticSearch({ vector: QUERY_VECTOR, limit: 5 });

    expect(api.query).toHaveBeenCalledTimes(1);
    expect(api.query).toHaveBeenCalledWith("documents", {
      query: QUERY_VECTOR,
      filter: undefined,
      limit: 5,
      score_threshold: undefined,
      with_payload: true,
    });
    expect(hits).toEqual(EXPECTED_HITS);
  });

  it("passes the payload filter and the score threshold", async () => {
    const { api, client } = setup();

    await client.semanticSearch({
      vector: QUERY_VECTOR,
      limit: 3,
      scoreThreshold: 0.75,
      filter: { documentId: "74f953eb-0a2a-5d09-9ce5-4f0e9c7ca1f3", pages: { from: 2, to: 4 } },
    });

    expect(api.query).toHaveBeenCalledWith("documents", {
      query: QUERY_VECTOR,
      filter: {
        must: [
          { key: "document_id", match: { value: "74f953eb-0a2a-5d09-9ce5-4f0e9c7ca1f3" } },
          { key: "page_end", range: { gte: 2 } },
          { key: "page_start", range: { lte: 4 } },
        ],
      },
      limit: 3,
      score_threshold: 0.75,
      with_payload: true,
    });
  });

  it("rejects a vector of the wrong size without calling Qdrant", async () => {
    const { api, client } = setup();

    await expect(client.semanticSearch({ vector: [0.1, 0.2], limit: 5 })).rejects.toThrow(/384/);
    expect(api.query).not.toHaveBeenCalled();
  });

  it("passes Qdrant's errors on unchanged", async () => {
    const { api, client } = setup();
    const qdrantError = new Error("Not found: Collection `documents` doesn't exist!");
    api.query.mockRejectedValue(qdrantError);

    await expect(client.semanticSearch({ vector: QUERY_VECTOR, limit: 5 })).rejects.toBe(qdrantError);
  });
});

describe("QdrantClient.keywordFilteredSearch", () => {
  it("adds the keyword condition on `text` to the payload filter", async () => {
    const { api, client } = setup();

    const hits = await client.keywordFilteredSearch({
      vector: QUERY_VECTOR,
      limit: 5,
      filter: { sectionTitle: "Setup" },
      keywords: { text: "docker compose" },
    });

    expect(api.query).toHaveBeenCalledTimes(1);
    expect(api.query).toHaveBeenCalledWith("documents", {
      query: QUERY_VECTOR,
      filter: {
        must: [
          { key: "section_title", match: { value: "Setup" } },
          { key: "text", match: { text: "docker compose" } },
        ],
      },
      limit: 5,
      score_threshold: undefined,
      with_payload: true,
    });
    expect(hits).toEqual(EXPECTED_HITS);
  });

  it("uses `text_any` when any keyword is enough", async () => {
    const { api, client } = setup();

    await client.keywordFilteredSearch({
      vector: QUERY_VECTOR,
      limit: 5,
      keywords: { text: "qdrant milvus", mode: "any" },
    });

    expect(api.query).toHaveBeenCalledWith("documents", {
      query: QUERY_VECTOR,
      filter: { must: [{ key: "text", match: { text_any: "qdrant milvus" } }] },
      limit: 5,
      score_threshold: undefined,
      with_payload: true,
    });
  });

  it("rejects a vector of the wrong size without calling Qdrant", async () => {
    const { api, client } = setup();

    await expect(
      client.keywordFilteredSearch({ vector: [], limit: 5, keywords: { text: "rag" } }),
    ).rejects.toThrow(/384/);
    expect(api.query).not.toHaveBeenCalled();
  });
});

describe("QdrantClient.hybridSearch", () => {
  const SPARSE = { indices: [3, 17, 256], values: [0.4, 1.1, 0.25] };

  it("prefetches a dense and a sparse search, then fuses them with RRF", async () => {
    const { api, client } = setup();

    const hits = await client.hybridSearch({
      denseVector: QUERY_VECTOR,
      sparseVector: SPARSE,
      sparseVectorName: "bm25",
      limit: 5,
    });

    expect(api.query).toHaveBeenCalledTimes(1);
    expect(api.query).toHaveBeenCalledWith("documents", {
      prefetch: [
        { query: QUERY_VECTOR, using: undefined, filter: undefined, limit: 20 },
        { query: SPARSE, using: "bm25", filter: undefined, limit: 20 },
      ],
      query: { fusion: "rrf" },
      limit: 5,
      with_payload: true,
    });
    expect(hits).toEqual(EXPECTED_HITS);
  });

  it("puts the filter into both searches and uses the given names and prefetch limit", async () => {
    const { api, client } = setup();

    await client.hybridSearch({
      denseVector: QUERY_VECTOR,
      denseVectorName: "dense",
      sparseVector: SPARSE,
      sparseVectorName: "bm25",
      limit: 5,
      prefetchLimit: 50,
      filter: { documentId: "74f953eb-0a2a-5d09-9ce5-4f0e9c7ca1f3" },
    });

    const filter = { must: [{ key: "document_id", match: { value: "74f953eb-0a2a-5d09-9ce5-4f0e9c7ca1f3" } }] };
    expect(api.query).toHaveBeenCalledWith("documents", {
      prefetch: [
        { query: QUERY_VECTOR, using: "dense", filter, limit: 50 },
        { query: SPARSE, using: "bm25", filter, limit: 50 },
      ],
      query: { fusion: "rrf" },
      limit: 5,
      with_payload: true,
    });
  });

  it("rejects an invalid dense or sparse vector without calling Qdrant", async () => {
    const { api, client } = setup();

    await expect(
      client.hybridSearch({ denseVector: [0.1], sparseVector: SPARSE, sparseVectorName: "bm25", limit: 5 }),
    ).rejects.toThrow(/384/);
    await expect(
      client.hybridSearch({
        denseVector: QUERY_VECTOR,
        sparseVector: { indices: [1, 2], values: [0.5] },
        sparseVectorName: "bm25",
        limit: 5,
      }),
    ).rejects.toThrow(/as many values as indices/);
    expect(api.query).not.toHaveBeenCalled();
  });
});

describe("QdrantClient.ensureTextIndex", () => {
  it("creates a multilingual, lowercased full-text index on `text` and waits for it", async () => {
    const { api, client } = setup();

    await client.ensureTextIndex();

    expect(api.createPayloadIndex).toHaveBeenCalledTimes(1);
    expect(api.createPayloadIndex).toHaveBeenCalledWith("documents", {
      field_name: "text",
      field_schema: { type: "text", tokenizer: "multilingual", lowercase: true },
      wait: true,
    });
    expect(api.query).not.toHaveBeenCalled();
  });

  it("passes Qdrant's errors on unchanged", async () => {
    const { api, client } = setup();
    const qdrantError = new Error("Bad request");
    api.createPayloadIndex.mockRejectedValue(qdrantError);

    await expect(client.ensureTextIndex()).rejects.toBe(qdrantError);
  });
});
