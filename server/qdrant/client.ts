/**
 * QdrantClient: searches the collection of document chunks.
 *
 * Each search method does three things and nothing more:
 *   1. check the input with a helper (so a bad vector fails here, with a clear message);
 *   2. send ONE query to Qdrant;
 *   3. return the hits.
 * It receives data that is ready to use: vectors are already made by the embedding model, and filters
 * use the friendly `ChunkFilter` shape. Converting between shapes happens in `helpers.ts`.
 *
 * What the collection supports today:
 * - `semanticSearch`: by meaning, also across languages.
 * - `keywordFilteredSearch`: by meaning, keeping only chunks that contain given words. Call
 *   `ensureTextIndex()` once first (it creates the full-text index on `text`).
 * - Payload filters (`filter`) work with both. There are no payload indexes yet, so Qdrant checks every
 *   point; that's fine while the collection is small.
 * - `hybridSearch` (meaning + keyword ranking, merged) is written already, but works only after step 2
 *   of the plan adds sparse vectors to the collection. Until then Qdrant answers it with an error.
 *
 * Errors from Qdrant or the network are passed on unchanged; this client doesn't retry or reshape them.
 * The collection itself is created by deployment (`qdrant-init`), never by this app.
 *
 * Not used anywhere yet: the chat endpoint will call it when retrieval is built.
 */
import "server-only";
import { QdrantClient as RestQdrantClient } from "@qdrant/js-client-rest";
import type { Config } from "@/server/config/env";
import {
  HYBRID_PREFETCH_FACTOR,
  TEXT_FIELD,
  TEXT_INDEX_SCHEMA,
  assertDenseVector,
  assertSparseVector,
  buildFilter,
  toSearchHits,
} from "./helpers";
import type {
  HybridSearchRequest,
  KeywordFilteredSearchRequest,
  QdrantQueryApi,
  SearchHit,
  SemanticSearchRequest,
} from "./types";

export class QdrantClient {
  /**
   * @param api The official Qdrant client (or, in tests, a fake with the same two methods).
   * @param collectionName The collection to search (from `QDRANT_COLLECTION`).
   */
  constructor(
    private readonly api: QdrantQueryApi,
    private readonly collectionName: string,
  ) {}

  /** Finds the chunks closest in meaning to `vector`. */
  async semanticSearch(request: SemanticSearchRequest): Promise<SearchHit[]> {
    assertDenseVector(request.vector);

    const response = await this.api.query(this.collectionName, {
      query: request.vector,
      filter: buildFilter(request.filter),
      limit: request.limit,
      score_threshold: request.scoreThreshold,
      // We need the chunk's text and metadata, not the stored vectors.
      with_payload: true,
    });
    return toSearchHits(response);
  }

  /**
   * Like `semanticSearch`, but only among chunks containing the keywords. The keywords decide which
   * chunks may appear; the order still comes from the meaning (vector) alone.
   */
  async keywordFilteredSearch(request: KeywordFilteredSearchRequest): Promise<SearchHit[]> {
    assertDenseVector(request.vector);

    const response = await this.api.query(this.collectionName, {
      query: request.vector,
      filter: buildFilter(request.filter, request.keywords),
      limit: request.limit,
      score_threshold: request.scoreThreshold,
      with_payload: true,
    });
    return toSearchHits(response);
  }

  /**
   * Hybrid search: Qdrant runs two searches first ("prefetch"), one by meaning (dense vector) and one
   * by keywords (sparse vector), then merges both ranked lists with Reciprocal Rank Fusion (RRF):
   * chunks ranked high in either list, and especially in both, come first.
   * Works only once the collection has sparse vectors (step 2).
   */
  async hybridSearch(request: HybridSearchRequest): Promise<SearchHit[]> {
    assertDenseVector(request.denseVector);
    assertSparseVector(request.sparseVector);

    const filter = buildFilter(request.filter);
    const prefetchLimit = request.prefetchLimit ?? request.limit * HYBRID_PREFETCH_FACTOR;

    const response = await this.api.query(this.collectionName, {
      // The filter goes into BOTH searches, so both candidate lists contain only allowed chunks.
      prefetch: [
        { query: request.denseVector, using: request.denseVectorName, filter, limit: prefetchLimit },
        { query: request.sparseVector, using: request.sparseVectorName, filter, limit: prefetchLimit },
      ],
      query: { fusion: "rrf" },
      limit: request.limit,
      with_payload: true,
    });
    return toSearchHits(response);
  }

  /**
   * Creates the full-text index on the chunk text, needed by `keywordFilteredSearch`. Safe to run
   * again when the index already exists. `wait: true` returns only once the index is ready.
   */
  async ensureTextIndex(): Promise<void> {
    await this.api.createPayloadIndex(this.collectionName, {
      field_name: TEXT_FIELD,
      field_schema: TEXT_INDEX_SCHEMA,
      wait: true,
    });
  }
}

/**
 * Builds a QdrantClient connected to the real server.
 * Pass the Qdrant part of the config: `createQdrantClient(getConfig().qdrant)`.
 */
export function createQdrantClient(config: Config["qdrant"]): QdrantClient {
  const api = new RestQdrantClient({ host: config.host, port: config.port });
  return new QdrantClient(api, config.collection);
}
