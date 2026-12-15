import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { readFile, writeFile, copyFile, readdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import {
  type CombinedConfig,
  type OpenClawConfig,
  type BoltClawConfig,
  DEFAULT_BOLTCLAW_CONFIG,
} from "./schema.js";
import { applyBoltClawToOpenClaw } from "./mapper.js";

function resolveConfigDir(): string {
  if (process.env.OPENCLAW_CONFIG_PATH) {
    return dirname(process.env.OPENCLAW_CONFIG_PATH);
  }
  const home = process.env.HOME || process.env.USERPROFILE || "~";
  return join(home, ".openclaw");
}

function openclawPath(configDir: string): string {
  return join(configDir, "openclaw.json");
}

function boltclawPath(configDir: string): string {
  return join(configDir, "boltclaw.json");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function deepMerge<T>(base: T, override: any): T {
  if (typeof base !== "object" || base === null || Array.isArray(base))
    return override ?? base;
  const result = { ...base } as Record<string, unknown>;
  const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
  for (const key of Object.keys(override)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    const baseVal = result[key];
    const overVal = override[key];
    if (
      overVal !== null &&
      typeof overVal === "object" &&
      !Array.isArray(overVal) &&
      typeof baseVal === "object" &&
      baseVal !== null &&
      !Array.isArray(baseVal)
    ) {
      result[key] = deepMerge(baseVal, overVal);
    } else {
      result[key] = overVal;
    }
  }
  return result as T;
}

/**
 * Detect if a parsed JSON object is the old BoltClaw format
 * (has security.shell, messaging.allowlist, etc. at root)
 */
function isOldBoltClawFormat(parsed: Record<string, unknown>): boolean {
  return (
    typeof parsed.security === "object" &&
    parsed.security !== null &&
    "shell" in (parsed.security as Record<string, unknown>)
  );
}

async function readObject(path: string): Promise<Record<string, unknown>> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw err;
  }
  const parsed = JSON.parse(text);
  if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
    throw new Error("Expected a JSON configuration object");
  }
  return parsed;
}

export async function readConfig(
  configDir = resolveConfigDir(),
): Promise<CombinedConfig> {
  return readPair(openclawPath(configDir), boltclawPath(configDir));
}

async function readPair(
  openPath: string,
  sidecarPath: string,
): Promise<CombinedConfig> {
  const openclaw = (await readObject(openPath)) as OpenClawConfig;
  // A read must never migrate or overwrite a user's original file.
  if (isOldBoltClawFormat(openclaw))
    throw new Error("Legacy config requires explicit migration");
  for (const section of [
    openclaw.gateway,
    openclaw.agents,
    openclaw.agents?.defaults,
    openclaw.agents?.defaults?.sandbox,
    openclaw.skills,
  ]) {
    if (
      section !== undefined &&
      (!section || typeof section !== "object" || Array.isArray(section))
    ) {
      throw new Error("Unsupported OpenClaw section");
    }
  }
  const mode = openclaw.agents?.defaults?.sandbox?.mode;
  const bind = openclaw.gateway?.bind;
  if (
    (mode !== undefined && !["off", "non-main", "all"].includes(mode)) ||
    (bind !== undefined &&
      !["auto", "lan", "loopback", "custom", "tailnet"].includes(bind))
  ) {
    throw new Error("Unsupported OpenClaw settings");
  }
  const list = openclaw.skills?.allowBundled;
  if (
    list !== undefined &&
    (!Array.isArray(list) || list.some((v) => typeof v !== "string"))
  ) {
    throw new Error("Invalid bundled skill list");
  }
  const boltclaw = deepMerge(
    structuredClone(DEFAULT_BOLTCLAW_CONFIG),
    await readObject(sidecarPath),
  );
  if (
    !Array.isArray(boltclaw.messaging?.allowlist) ||
    !["network", "filesystem", "shell", "browser"].every((key) =>
      ["deny", "ask", "allow"].includes(
        boltclaw.security?.[key as keyof typeof boltclaw.security],
      ),
    )
  ) {
    throw new Error("Invalid BoltClaw preferences");
  }
  return { openclaw, boltclaw };
}

// Share only the three settings that BoltClaw manages. Other fields, especially
// credentials and plugin configuration, stay on disk even during profile changes.
export function managedConfig({
  openclaw: oc,
  boltclaw,
}: CombinedConfig): CombinedConfig {
  return {
    openclaw: {
      agents: {
        defaults: { sandbox: { mode: oc.agents?.defaults?.sandbox?.mode } },
      },
      gateway: { bind: oc.gateway?.bind },
      skills: { allowBundled: oc.skills?.allowBundled },
    },
    boltclaw: {
      security: {
        network: boltclaw.security.network,
        shell: boltclaw.security.shell,
        filesystem: boltclaw.security.filesystem,
        browser: boltclaw.security.browser,
      },
      messaging: { allowlist: [] },
    },
  };
}

// Both the HTTP and stdio adapters call the writer. Convert preferences to
// known literals here so neither can introduce arbitrary sidecar keys or data.
function preference(value: unknown) {
  switch (value) {
    case "allow":
      return "allow" as const;
    case "deny":
      return "deny" as const;
    case "ask":
      return "ask" as const;
    default:
      throw new Error("Unknown advisory preference");
  }
}

export async function writeConfig(
  combined: CombinedConfig,
  configDir = resolveConfigDir(),
): Promise<CombinedConfig> {
  const current = await readConfig(configDir);
  // JSON round-trip drops missing values, so absent fields are left alone.
  const patch = JSON.parse(JSON.stringify(managedConfig(combined).openclaw));
  const openclaw = deepMerge(current.openclaw, patch);
  const proposed = combined.boltclaw.security;
  const boltclaw = {
    ...current.boltclaw,
    security: {
      ...current.boltclaw.security,
      shell: preference(proposed.shell),
      filesystem: preference(proposed.filesystem),
      network: preference(proposed.network),
      browser: preference(proposed.browser),
    },
  };
  const output = applyBoltClawToOpenClaw({ openclaw, boltclaw });
  mkdirSync(configDir, { recursive: true, mode: 0o700 });
  await backupConfig(configDir);
  await writeFile(openclawPath(configDir), JSON.stringify(output, null, 2), {
    mode: 0o600,
  });
  await writeFile(boltclawPath(configDir), JSON.stringify(boltclaw, null, 2), {
    mode: 0o600,
  });
  const saved = await readConfig(configDir);
  if (!isDeepStrictEqual(saved, { openclaw: output, boltclaw }))
    throw new Error("Config verification failed");
  return saved;
}

async function backupFile(
  filePath: string,
  timestamp: string,
): Promise<string | null> {
  if (!existsSync(filePath)) return null;
  const dir = dirname(filePath);
  const backupDir = join(dir, "backups");
  if (!existsSync(backupDir)) {
    mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  }
  const basename = filePath.endsWith("boltclaw.json") ? "boltclaw" : "openclaw";

  const backupPath = join(backupDir, `${basename}-${timestamp}.json`);
  await copyFile(filePath, backupPath);
  return backupPath;
}

export async function backupConfig(
  configDir: string = resolveConfigDir(),
): Promise<string | null> {
  const id =
    new Date().toISOString().replace(/[:.]/g, "-") + "-" + randomUUID();
  const ocBackup = await backupFile(openclawPath(configDir), id);
  const sidecar = await backupFile(boltclawPath(configDir), id);
  if (ocBackup && !sidecar) {
    await writeFile(
      join(configDir, "backups", "boltclaw-" + id + ".json"),
      "{}",
      { mode: 0o600 },
    );
  }
  return ocBackup;
}

export async function restoreConfig(
  backupFilename: string,
  configDir: string = resolveConfigDir(),
): Promise<void> {
  // Validate filename pattern
  if (!/^openclaw-[\w-]+\.json$/.test(backupFilename)) {
    throw new Error("Invalid backup filename");
  }
  if (
    backupFilename.includes("..") ||
    backupFilename.includes("/") ||
    backupFilename.includes("\\")
  ) {
    throw new Error("Invalid backup filename");
  }
  const backupDir = join(configDir, "backups");
  const backupPath = join(backupDir, backupFilename);
  if (!existsSync(backupPath)) {
    throw new Error(`Backup not found: ${backupFilename}`);
  }

  const matchingPath = join(
    backupDir,
    backupFilename.replace("openclaw-", "boltclaw-"),
  );
  const hasPair = existsSync(matchingPath);
  // Older releases did not always pair timestamps. Preserve the current
  // preferences in that case. Validate both inputs before changing either.
  const expected = await readPair(
    backupPath,
    hasPair ? matchingPath : boltclawPath(configDir),
  );
  // Back up current files first (so restore is reversible)
  await backupConfig(configDir);

  // Restore OpenClaw config
  await copyFile(backupPath, openclawPath(configDir));

  if (hasPair) await copyFile(matchingPath, boltclawPath(configDir));
  if (!isDeepStrictEqual(await readConfig(configDir), expected))
    throw new Error("Restore verification failed");
}

export async function listBackups(
  configDir: string = resolveConfigDir(),
): Promise<string[]> {
  const backupDir = join(configDir, "backups");
  if (!existsSync(backupDir)) return [];
  const files = await readdir(backupDir);
  return files
    .filter((f) => f.startsWith("openclaw-") && f.endsWith(".json"))
    .sort()
    .reverse();
}
