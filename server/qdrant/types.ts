/**
 * Data structures for searching the Qdrant collection of document chunks.
 *
 * What the collection holds (written by the separate ingesting app, created by deployment, never by us):
 * - one point per document chunk;
 * - one unnamed dense vector per point: 384 numbers from `intfloat/multilingual-e5-small`, compared
 *   with cosine similarity;
 * - a payload (the chunk's data), see `ChunkPayload`.
 *
 * These types describe what goes INTO the client (ready-made vectors, a friendly filter) and what
 * comes OUT (search hits). The client itself is in `client.ts`; small conversions are in `helpers.ts`.
 */
import "server-only";
import type { QdrantClient as RestQdrantClient } from "@qdrant/js-client-rest";

/**
 * Length of every dense vector. It comes from the embedding model (`multilingual-e5-small` makes 384
 * numbers), and must equal `QDRANT_VECTOR_SIZE` that deployment used to create the collection.
 */
export const DENSE_VECTOR_SIZE = 384;

/**
 * A dense vector: one number per dimension. For a search query, the caller makes it with the same
 * model as the documents, from the text `"query: " + question` (the e5 models expect that prefix).
 * This client never embeds text itself.
 */
export type DenseVector = number[];

/**
 * A sparse vector (for keyword ranking, e.g. BM25): only the non-zero dimensions, as two lists of the
 * same length. `indices[i]` is a dimension (e.g. a word's id), `values[i]` its weight.
 * The collection has no sparse vectors yet (step 2 of the plan), so only `hybridSearch` uses this.
 */
export type SparseVector = {
  indices: number[];
  values: number[];
};

/**
 * The data stored with each chunk. Every field is optional: the ingesting app leaves out empty values.
 * The names are snake_case because that's how they are stored in Qdrant.
 */
export type ChunkPayload = {
  /** Title of the source document. */
  title?: string;
  /**
   * Id of the source document, the same on every chunk of that document. The ingesting app makes it as
   * a UUIDv5 of the uploaded file's name (e.g. `notes.pdf` → `74f953eb-0a2a-5d09-9ce5-4f0e9c7ca1f3`), so
   * uploading a file with the same name again keeps the same id. Its `POST /upload` returns it as `document_id`.
   */
  document_id?: string;
  /** Id of the chunk within its document. */
  chunk_id?: string;
  /** Position of the chunk in its document (0, 1, 2, …). */
  chunk_index?: number;
  /** First and last page the chunk comes from. */
  page_start?: number;
  page_end?: number;
  /** Heading of the section the chunk is in. */
  section_title?: string;
  /** Headings from the top down to the chunk's section, e.g. `["Chapter 1", "Introduction"]`. */
  section_path?: string[];
  /** The chunk's full text. */
  text?: string;
  /** Any other field the ingester adds later is kept as-is. */
  [field: string]: unknown;
};

/**
 * Which chunks to search among. Every part is optional; the parts you give must ALL match.
 * (The client turns this into Qdrant's own filter format with `buildFilter` in helpers.ts.)
 */
export type ChunkFilter = {
  /** Only chunks of this document: the ingester's document id (a UUID, see `ChunkPayload.document_id`). */
  documentId?: string;
  chunkId?: string;
  sectionTitle?: string;
  chunkIndex?: number;
  /**
   * Keep chunks whose pages overlap this range (both ends included). Give one or both ends.
   * Example: `{ from: 3, to: 5 }` keeps a chunk on pages 4–7, but not one on pages 6–9.
   */
  pages?: { from?: number; to?: number };
};

/**
 * Keyword filter on the chunk text. It only keeps or drops chunks; it does not change their ranking.
 * Needs the full-text index on `text` (create it once with `ensureTextIndex()`).
 * - `"all"` (default): every word must be in the chunk.
 * - `"any"`: at least one of the words must be in the chunk.
 */
export type KeywordMatch = {
  text: string;
  mode?: "all" | "any";
};

/** Settings every search takes. */
type SearchOptions = {
  /** How many hits to return at most. */
  limit: number;
  /** Only chunks matching this filter are searched. */
  filter?: ChunkFilter;
};

/** Find the chunks whose meaning is closest to the query vector. */
export type SemanticSearchRequest = SearchOptions & {
  vector: DenseVector;
  /** Drop hits with a lower similarity score (cosine: from -1 to 1, higher is closer). */
  scoreThreshold?: number;
};

/** Semantic search, keeping only chunks that contain the keywords. */
export type KeywordFilteredSearchRequest = SemanticSearchRequest & {
  keywords: KeywordMatch;
};

/**
 * Hybrid search: a semantic search and a keyword (sparse) search run side by side, and their two
 * ranked lists are merged with Reciprocal Rank Fusion (RRF).
 * Needs sparse vectors in the collection, which arrive in step 2 of the plan.
 */
export type HybridSearchRequest = SearchOptions & {
  denseVector: DenseVector;
  sparseVector: SparseVector;
  /** Name of the sparse vector in the collection (set when step 2 adds it). */
  sparseVectorName: string;
  /** Name of the dense vector. Leave it out while the dense vector is the collection's unnamed default. */
  denseVectorName?: string;
  /**
   * How many candidates each of the two searches collects before they are merged. More candidates
   * give the fusion more to choose from. Defaults to `limit * HYBRID_PREFETCH_FACTOR` (helpers.ts).
   */
  prefetchLimit?: number;
};

/** One search result. */
export type SearchHit = {
  /** Point id (the ingester uses UUID strings; Qdrant also allows whole numbers). */
  id: string | number;
  /** How well it matched. Higher is better; the scale depends on the search type. */
  score: number;
  payload: ChunkPayload;
};

/**
 * The only parts of the official Qdrant library the client uses. Typing the client against this,
 * instead of the whole library class, lets tests pass a small fake.
 */
export type QdrantQueryApi = Pick<RestQdrantClient, "query" | "createPayloadIndex">;
