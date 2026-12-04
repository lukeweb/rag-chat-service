// @vitest-environment node
// ^ Server code: runs in plain Node.js, not in the fake browser (jsdom) the UI tests use.

/**
 * Tests for the backend configuration (server/config/env.ts).
 *
 * - `parseConfig` (envalid checks) gets a hand-made set of variables, so it never depends on the real
 *   environment or on `.env.local`.
 * - `loadEnvFiles` (dotenv) reads env files from a temporary folder into a plain object, never into the
 *   real `process.env`. The folder is deleted after each test.
 * - `getConfig` reads the real `process.env`; the test sets the variables with `vi.stubEnv`, which Vitest
 *   undoes after the test.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadEnvFiles, parseConfig } from "./env";

/** A complete, valid set of variables. Tests copy it and change one thing. */
const VALID_ENV = {
  QDRANT_HOST: "localhost",
  QDRANT_PORT: "6333",
  QDRANT_COLLECTION: "documents",
};

describe("parseConfig", () => {
  it("turns valid variables into a typed config, with the port as a number", () => {
    expect(parseConfig(VALID_ENV)).toEqual({
      qdrant: { host: "localhost", port: 6333, collection: "documents" },
    });
  });

  it("ignores unrelated variables (the real environment has many)", () => {
    expect(parseConfig({ ...VALID_ENV, PATH: "/usr/bin", HOME: "/home/user" })).toEqual({
      qdrant: { host: "localhost", port: 6333, collection: "documents" },
    });
  });

  it("names every missing variable in one error", () => {
    expect(() => parseConfig({ QDRANT_PORT: "6333" })).toThrow(/QDRANT_HOST/);
    expect(() => parseConfig({ QDRANT_PORT: "6333" })).toThrow(/QDRANT_COLLECTION/);
  });

  it("rejects an empty or blank host and collection", () => {
    expect(() => parseConfig({ ...VALID_ENV, QDRANT_HOST: "" })).toThrow(/QDRANT_HOST/);
    expect(() => parseConfig({ ...VALID_ENV, QDRANT_COLLECTION: "   " })).toThrow(/QDRANT_COLLECTION/);
  });

  it.each([
    ["not a number", "abc"],
    ["empty", ""],
    ["zero", "0"],
    ["above the highest port", "65536"],
    ["not a whole number", "6333.5"],
  ])("rejects a port that is %s (%j)", (_case, port) => {
    expect(() => parseConfig({ ...VALID_ENV, QDRANT_PORT: port })).toThrow(/QDRANT_PORT/);
  });

  it("accepts the lowest and highest valid ports", () => {
    expect(parseConfig({ ...VALID_ENV, QDRANT_PORT: "1" }).qdrant.port).toBe(1);
    expect(parseConfig({ ...VALID_ENV, QDRANT_PORT: "65535" }).qdrant.port).toBe(65535);
  });

  it("rejects a host that is neither a domain name nor an IP address", () => {
    expect(() => parseConfig({ ...VALID_ENV, QDRANT_HOST: "not a host!" })).toThrow(/QDRANT_HOST/);
  });

  it("accepts an IP address as host", () => {
    expect(parseConfig({ ...VALID_ENV, QDRANT_HOST: "10.0.0.5" }).qdrant.host).toBe("10.0.0.5");
  });

  it("says whether a variable is missing or invalid, and what is expected", () => {
    expect(() => parseConfig({ QDRANT_PORT: "abc", QDRANT_COLLECTION: "documents" })).toThrow(
      "Invalid environment configuration (see .env.example):\n" +
        "- QDRANT_HOST: missing (expected: host name or IP address of the Qdrant server, e.g. localhost)\n" +
        "- QDRANT_PORT: invalid (expected: Qdrant's REST port, a whole number from 1 to 65535, e.g. 6333)",
    );
  });

  it("never puts a variable's value into the error message (values can be secrets)", () => {
    expect(() => parseConfig({ ...VALID_ENV, QDRANT_PORT: "my-secret-value" })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("my-secret-value") }),
    );
  });
});

describe("loadEnvFiles", () => {
  let folder: string;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "env-test-"));
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  /** Writes an env file into the temporary folder and returns its path. */
  function envFile(name: string, content: string): string {
    const path = join(folder, name);
    writeFileSync(path, content);
    return path;
  }

  it("reads the variables from the files into the target", () => {
    const target: Record<string, string | undefined> = {};

    loadEnvFiles([envFile(".env.local", "QDRANT_HOST=localhost\nQDRANT_PORT=6333\n")], target);

    expect(target).toEqual({ QDRANT_HOST: "localhost", QDRANT_PORT: "6333" });
  });

  it("lets the first file win when two files set the same variable", () => {
    const target: Record<string, string | undefined> = {};
    const local = envFile(".env.local", "QDRANT_COLLECTION=local-docs\n");
    const shared = envFile(".env", "QDRANT_COLLECTION=shared-docs\nQDRANT_HOST=qdrant.example\n");

    loadEnvFiles([local, shared], target);

    expect(target).toEqual({ QDRANT_COLLECTION: "local-docs", QDRANT_HOST: "qdrant.example" });
  });

  it("never overwrites a variable that is already set (the real environment wins)", () => {
    const target: Record<string, string | undefined> = { QDRANT_HOST: "from-environment" };

    loadEnvFiles([envFile(".env.local", "QDRANT_HOST=from-file\n")], target);

    expect(target).toEqual({ QDRANT_HOST: "from-environment" });
  });

  it("skips a file that doesn't exist without failing", () => {
    const target: Record<string, string | undefined> = {};

    expect(() =>
      loadEnvFiles([join(folder, "missing.env"), envFile(".env", "QDRANT_PORT=6333\n")], target),
    ).not.toThrow();
    expect(target).toEqual({ QDRANT_PORT: "6333" });
  });
});

describe("getConfig", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reads .env.local from the start folder, then checks the values", async () => {
    // Pretend the server was started in a temporary folder that holds a .env.local file.
    const folder = mkdtempSync(join(tmpdir(), "env-test-"));
    try {
      writeFileSync(
        join(folder, ".env.local"),
        "QDRANT_HOST=from-file.local\nQDRANT_PORT=6400\nQDRANT_COLLECTION=file-docs\n",
      );
      vi.spyOn(process, "cwd").mockReturnValue(folder);
      // Make sure none of the three is set in the real environment, so the values must come from the file.
      vi.stubEnv("QDRANT_HOST", undefined);
      vi.stubEnv("QDRANT_PORT", undefined);
      vi.stubEnv("QDRANT_COLLECTION", undefined);
      vi.resetModules();
      const { getConfig } = await import("./env");

      expect(getConfig()).toEqual({
        qdrant: { host: "from-file.local", port: 6400, collection: "file-docs" },
      });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("reads the real environment (process.env)", async () => {
    vi.stubEnv("QDRANT_HOST", "qdrant.internal");
    vi.stubEnv("QDRANT_PORT", "7000");
    vi.stubEnv("QDRANT_COLLECTION", "test-docs");
    // getConfig remembers the first result, so load a fresh copy of the module for this test.
    vi.resetModules();
    const { getConfig } = await import("./env");

    expect(getConfig()).toEqual({
      qdrant: { host: "qdrant.internal", port: 7000, collection: "test-docs" },
    });
  });
});
