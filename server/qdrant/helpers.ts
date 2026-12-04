/**
 * Small helpers for the Qdrant client: checking input, building Qdrant's filter format, and reading
 * results. They are plain functions with no network access, so each is easy to test on its own.
 *
 * The client (`client.ts`) stays simple: check → build the request with these helpers → send one query
 * → return the hits.
 */
import "server-only";
import type { Schemas } from "@qdrant/js-client-rest";
import {
  DENSE_VECTOR_SIZE,
  type ChunkFilter,
  type ChunkPayload,
  type DenseVector,
  type KeywordMatch,
  type SearchHit,
  type SparseVector,
} from "./types";

/** The payload field that holds the chunk's full text. */
export const TEXT_FIELD = "text";

/**
 * The full-text index on `text`, needed for keyword filtering.
 * - `multilingual`: splits words correctly in many languages (the documents and the model are multilingual).
 * - `lowercase`: "Qdrant" and "qdrant" match each other.
 */
export const TEXT_INDEX_SCHEMA = {
  type: "text",
  tokenizer: "multilingual",
  lowercase: true,
} satisfies Schemas["TextIndexParams"];

/**
 * In a hybrid search, each of the two searches collects `limit * 4` candidates before they are merged.
 * A chunk that ranks, say, 7th in one list and 2nd in the other can then still win, even with `limit: 5`.
 */
export const HYBRID_PREFETCH_FACTOR = 4;

/** Throws if `vector` can't be a query for this collection (wrong length or not real numbers). */
export function assertDenseVector(vector: DenseVector): void {
  if (vector.length !== DENSE_VECTOR_SIZE) {
    throw new Error(
      `Dense vector must have ${DENSE_VECTOR_SIZE} numbers (multilingual-e5-small), got ${vector.length}.`,
    );
  }
  if (!vector.every(Number.isFinite)) {
    throw new Error("Dense vector must contain only finite numbers (no NaN or Infinity).");
  }
}

/** Throws if `vector` isn't a valid sparse vector (lists of different lengths, bad indices or values). */
export function assertSparseVector(vector: SparseVector): void {
  if (vector.indices.length !== vector.values.length) {
    throw new Error(
      `Sparse vector needs as many values as indices, got ${vector.indices.length} indices and ${vector.values.length} values.`,
    );
  }
  if (!vector.indices.every((index) => Number.isInteger(index) && index >= 0)) {
    throw new Error("Sparse vector indices must be whole numbers, 0 or more.");
  }
  if (!vector.values.every(Number.isFinite)) {
    throw new Error("Sparse vector values must be finite numbers (no NaN or Infinity).");
  }
}

/** A condition "payload field `key` equals `value`". */
function matchValue(key: string, value: string | number): Schemas["FieldCondition"] {
  return { key, match: { value } };
}

/**
 * Turns our friendly `ChunkFilter` (and optional keywords) into Qdrant's filter format.
 * Every condition goes in `must`, so a chunk must match all of them.
 * Returns `undefined` when there's nothing to filter, so the query has no `filter` at all.
 */
export function buildFilter(
  filter: ChunkFilter = {},
  keywords?: KeywordMatch,
): Schemas["Filter"] | undefined {
  const must: Schemas["FieldCondition"][] = [];

  // `document_id` exists only once the ingester stores it (see ChunkPayload); until then this matches nothing.
  if (filter.documentId !== undefined) must.push(matchValue("document_id", filter.documentId));
  if (filter.chunkId !== undefined) must.push(matchValue("chunk_id", filter.chunkId));
  if (filter.sectionTitle !== undefined) must.push(matchValue("section_title", filter.sectionTitle));
  if (filter.chunkIndex !== undefined) must.push(matchValue("chunk_index", filter.chunkIndex));

  // Two page ranges overlap when the chunk ends on or after `from` AND starts on or before `to`.
  if (filter.pages?.from !== undefined) must.push({ key: "page_end", range: { gte: filter.pages.from } });
  if (filter.pages?.to !== undefined) must.push({ key: "page_start", range: { lte: filter.pages.to } });

  if (keywords !== undefined) {
    // `text`: all words must appear; `text_any`: at least one. Both use the full-text index.
    const match = keywords.mode === "any" ? { text_any: keywords.text } : { text: keywords.text };
    must.push({ key: TEXT_FIELD, match });
  }

  return must.length > 0 ? { must } : undefined;
}

/** Picks what we need from Qdrant's answer: id, score and payload (an empty object when missing). */
export function toSearchHits(response: Schemas["QueryResponse"]): SearchHit[] {
  return response.points.map((point) => ({
    id: point.id,
    score: point.score,
    payload: (point.payload ?? {}) as ChunkPayload,
  }));
}
