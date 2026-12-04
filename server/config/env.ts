/**
 * The backend's configuration, read from environment variables. The ONLY place that reads `process.env`.
 *
 * Why one place: if every file read `process.env.SOMETHING` itself, a typo or a missing variable would
 * show up as `undefined` deep inside some request, far from the cause. Here every variable is checked
 * once and turned into the right type (e.g. the port becomes a number). If something is missing or
 * wrong, you get one clear error that names the variables.
 *
 * Two libraries do the work:
 * - `dotenv` reads the `.env.local` and `.env` files into `process.env` (see `loadEnvFiles`). Next.js
 *   also loads these files when its server starts; dotenv makes the config work the same way outside
 *   Next.js too (scripts, tests). It never overwrites a variable that is already set, so values from the
 *   real environment (e.g. in production) always win.
 * - `envalid` checks the variables against a list of rules (`specs` below) and returns them typed.
 *
 * Usage (server code only):
 *   import { getConfig } from "@/server/config/env";
 *   const { host, port, collection } = getConfig().qdrant;
 *
 * Adding a variable: add it to `specs` below, to the `Config` result, and to `.env.example`.
 */
import "server-only";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { EnvMissingError, cleanEnv, host, port, str, type ReporterOptions } from "envalid";

/**
 * The rules for each variable. Each validator also converts the text into the right type:
 * `host()` accepts a domain name or IP address, `port()` a whole number from 1 to 65535 (returned as a
 * number), `str()` any text. envalid treats an empty or blank value as missing.
 * `desc` is shown in the error message when the variable is missing or invalid.
 */
const specs = {
  QDRANT_HOST: host({ desc: "host name or IP address of the Qdrant server, e.g. localhost" }),
  QDRANT_PORT: port({ desc: "Qdrant's REST port, a whole number from 1 to 65535, e.g. 6333" }),
  QDRANT_COLLECTION: str({ desc: "name of the Qdrant collection with the document chunks" }),
};

/** The checked configuration, grouped by what it configures, with friendly names and real types. */
export type Config = {
  qdrant: {
    host: string;
    port: number;
    collection: string;
  };
};

/** Environment variables as Node.js gives them: every value is text, or missing. */
type EnvSource = Record<string, string | undefined>;

/**
 * Decides what happens when envalid finds problems. We replace envalid's default reporter because it
 * stops the whole Node.js process (`process.exit(1)`) and prints the bad values. Instead we throw one
 * normal error that names each variable and what it should be, but never its value: later variables
 * will be secrets (API keys), and error messages end up in logs.
 */
function throwOnInvalidEnv({ errors }: ReporterOptions<typeof specs>): void {
  // envalid always calls the reporter, also when everything is fine.
  const names = Object.keys(errors) as (keyof typeof specs)[];
  if (names.length === 0) return;

  const problems = names.map((name) => {
    const problem = errors[name] instanceof EnvMissingError ? "missing" : "invalid";
    return `- ${name}: ${problem} (expected: ${specs[name].desc})`;
  });
  throw new Error(`Invalid environment configuration (see .env.example):\n${problems.join("\n")}`);
}

/**
 * Checks the given variables and builds the configuration. Throws one error listing every problem.
 *
 * It takes the variables as a parameter (instead of reading `process.env` itself), so tests can pass
 * any values they want without changing the real environment.
 */
export function parseConfig(env: EnvSource): Config {
  const vars = cleanEnv(env, specs, { reporter: throwOnInvalidEnv });
  return {
    qdrant: {
      host: vars.QDRANT_HOST,
      port: vars.QDRANT_PORT,
      collection: vars.QDRANT_COLLECTION,
    },
  };
}

/** The env files to read, most important first: a value in `.env.local` beats the same one in `.env`. */
export const ENV_FILES = [".env.local", ".env"];

/**
 * Full paths of the env files, in the folder the server was started in (the project root).
 * Worked out on each call from `process.cwd()`, the start folder.
 */
function envFilePaths(): string[] {
  return ENV_FILES.map((file) => resolve(process.cwd(), file));
}

/**
 * Reads the env files into `target` (normally `process.env`) with dotenv.
 * - By default it reads `.env.local` and `.env` from the start folder (see `envFilePaths`).
 * - A variable that is already set is kept: the real environment beats the files.
 * - A missing file is skipped without an error (in production there may be no files at all).
 * - `quiet: true` turns off dotenv's "injected env" log line.
 */
export function loadEnvFiles(files: string[] = envFilePaths(), target: EnvSource = process.env): void {
  loadDotenv({ path: files, processEnv: target as Record<string, string>, quiet: true });
}

// Checked once, on first use, then reused.
let cachedConfig: Config | undefined;

/**
 * The configuration of the running server. Call it where you need a value, e.g. inside a request
 * handler. The first call reads the env files and checks the variables; later calls reuse the result.
 *
 * Why a function instead of `export const config = …`: a constant would be checked as soon as any file
 * imports this module, including during `next build` and in tests that never need it. A function
 * checks only when a value is actually needed.
 */
export function getConfig(): Config {
  if (cachedConfig === undefined) {
    loadEnvFiles();
    cachedConfig = parseConfig(process.env);
  }
  return cachedConfig;
}
