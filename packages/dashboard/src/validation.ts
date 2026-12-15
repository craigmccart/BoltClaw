import { z } from "zod";
import { join, relative, resolve, normalize, sep } from "node:path";
import { readdir, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { lstatSync, realpathSync } from "node:fs";

// Scan root defaults to ~/.claude/skills if BOLTCLAW_SCAN_ROOT is unset.
// Override with the BOLTCLAW_SCAN_ROOT environment variable.
// Resolved once at module load so later cwd changes cannot widen the allowed area.
export const SCAN_ROOT = resolve(
  process.env.BOLTCLAW_SCAN_ROOT ?? `${homedir()}/.claude/skills`,
);

// Sensitive substrings that must never appear in a resolved scan path, even
// if a caller somehow points BOLTCLAW_SCAN_ROOT at a directory containing them.
// Matched case-insensitively against a forward-slash-normalised path.
const SENSITIVE_PATTERNS = [
  "/.ssh/",
  "/.aws/",
  "/.env",
  "/etc/passwd",
  "/etc/shadow",
  "/.git/config",
];

function expandHome(p: string): string {
  if (p === "~") return homedir();
  if (p.startsWith("~/") || p.startsWith("~\\")) return homedir() + p.slice(1);
  return p;
}

export type ScanPathCheck =
  | { ok: true; resolved: string }
  | { ok: false; error: string };

/**
 * Validates a local scan path. Not used for GitHub URLs.
 * Rejects traversal, shell metacharacters, sensitive patterns, and
 * anything outside SCAN_ROOT after resolution. If the path exists, symbolic
 * links and junctions are resolved and the checks are repeated on the real
 * path, which is what gets returned as `resolved`.
 */
export function validateLocalScanPath(
  input: string,
  scanRoot: string = SCAN_ROOT,
): ScanPathCheck {
  if (input.includes("..")) {
    return { ok: false, error: "Path traversal not allowed" };
  }
  if (/[;&|`$]/.test(input)) {
    return { ok: false, error: "Shell metacharacters not allowed in path" };
  }

  const expanded = expandHome(input);
  const resolved = resolve(normalize(expanded));
  const lexicalBlocked = matchSensitive(resolved);
  if (lexicalBlocked) {
    return {
      ok: false,
      error: `Path matches a blocked sensitive pattern (${lexicalBlocked})`,
    };
  }

  const root = resolve(normalize(scanRoot));
  if (!isInside(resolved, root)) {
    return { ok: false, error: "Scan path is outside the allowed directory" };
  }

  // The checks above are lexical only. A symbolic link or Windows junction
  // sitting inside the scan root (for example one shipped in a cloned skill
  // repo) could point anywhere. If the path exists, resolve it on disk and
  // re-run the same checks against where it really leads.
  let real: string;
  try {
    real = realpathSync.native(resolved);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      // A link whose target is missing still exists as a link. Refuse it
      // rather than let the target appear between this check and the scan.
      if (isDanglingLink(resolved)) {
        return { ok: false, error: SYMLINK_OUTSIDE_ERROR };
      }
      // Path does not exist. The server reports that separately.
      return { ok: true, resolved };
    }
    return { ok: false, error: "Path could not be resolved" };
  }

  // SCAN_ROOT may itself be, or pass through, a link (a symlinked home
  // folder, for instance), so compare real path against real path.
  let realRoot: string;
  try {
    realRoot = realpathSync.native(root);
  } catch {
    return { ok: false, error: SYMLINK_OUTSIDE_ERROR };
  }

  const blocked = matchSensitive(real);
  if (blocked) {
    return {
      ok: false,
      error: `Path matches a blocked sensitive pattern (${blocked})`,
    };
  }
  if (!isInside(real, realRoot)) {
    return { ok: false, error: SYMLINK_OUTSIDE_ERROR };
  }

  // Hand back the checked real path so the scanner reads what was validated.
  return { ok: true, resolved: real };
}

const SYMLINK_OUTSIDE_ERROR =
  "Path resolves outside the allowed scan folder (it is or passes through a symbolic link)";

function isInside(p: string, root: string): boolean {
  return p === root || p.startsWith(root + sep);
}

function matchSensitive(p: string): string | undefined {
  const forMatch = p.replace(/\\/g, "/").toLowerCase();
  return SENSITIVE_PATTERNS.find((pat) => forMatch.includes(pat));
}

function isDanglingLink(p: string): boolean {
  try {
    return lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}

export const ScanRequestSchema = z.object({
  path: z
    .string()
    .min(1, "Path must not be empty")
    .refine((p) => {
      if (p.startsWith("https://github.com/")) return true;
      return validateLocalScanPath(p).ok;
    }, "Invalid path or URL"),
});

// Select actual entries under the trusted root. Only names returned by the
// filesystem are used to build the scanner target. Recheck each component
// after canonicalising it in case a directory changed during validation.
export async function selectScanTarget(
  input: string,
  root = SCAN_ROOT,
): Promise<string> {
  const checked = validateLocalScanPath(input, root);
  if (!checked.ok) throw new Error(checked.error);
  const base = await realpath(root);
  let current = base;
  const parts = relative(base, checked.resolved);
  if (!parts) return base;
  for (const name of parts.split(sep)) {
    const entries = await readdir(current, { withFileTypes: true });
    const entry = entries.find((item) => item.name === name);
    if (!entry || !(entry.isDirectory() || entry.isFile()))
      throw new Error("Path does not exist or is not a regular file or folder");
    const selected = join(current, entry.name);
    if ((await realpath(selected)) !== selected)
      throw new Error("Scan target changed");
    current = selected;
  }
  return current;
}
