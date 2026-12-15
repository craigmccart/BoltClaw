import { open, readdir, stat } from "node:fs/promises";
import { join, extname, basename, relative } from "node:path";
import {
  THREAT_PATTERNS,
  type ThreatPattern,
  type Severity,
} from "./patterns.js";

export interface ScanMatch {
  pattern: ThreatPattern;
  file: string;
  line: number;
  content: string;
}

export type SkillPlatform = "claude-code" | "agent-skill" | "unknown";

export interface ScanResult {
  skillPath: string;
  matches: ScanMatch[];
  riskScore: number;
  riskLevel: Severity;
  summary: string;
  scannedFiles: number;
  skippedFiles: number;
  skippedDirectories: number;
  status: "complete" | "incomplete" | "empty";
  platform: SkillPlatform;
}

export const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB per file
const MAX_FILE_COUNT = 5000;
const MAX_DEPTH = 10;

const SCANNABLE_EXTENSIONS = new Set([
  ".md",
  ".txt",
  ".ts",
  ".js",
  ".json",
  ".yaml",
  ".yml",
  ".sh",
  ".bash",
  ".py",
  ".toml",
]);

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".env",
  ".aws",
  ".ssh",
  ".vscode",
]);

export async function scanSkill(
  skillPath: string,
  originalPath?: string,
): Promise<ScanResult> {
  const info = await stat(skillPath);
  const files: string[] = [];
  let skippedFiles = 0,
    skippedDirectories = 0,
    scannedFiles = 0;
  async function collect(dir: string, depth: number): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (
          depth >= MAX_DEPTH ||
          files.length >= MAX_FILE_COUNT ||
          SKIP_DIRS.has(entry.name) ||
          entry.name.startsWith(".env")
        ) {
          skippedDirectories++;
        } else {
          await collect(path, depth + 1);
        }
      } else if (
        entry.isFile() &&
        files.length < MAX_FILE_COUNT &&
        SCANNABLE_EXTENSIONS.has(extname(entry.name).toLowerCase())
      ) {
        files.push(path);
      } else {
        // Includes symlinks. Never follow a link into another directory.
        skippedFiles++;
      }
    }
  }
  if (info.isDirectory()) await collect(skillPath, 0);
  else if (
    info.isFile() &&
    SCANNABLE_EXTENSIONS.has(extname(originalPath ?? skillPath).toLowerCase())
  )
    files.push(skillPath);
  else skippedFiles++;

  const paths = [skillPath, originalPath ?? ""].map((path) =>
    path.replace(/\\/g, "/"),
  );
  const platform = paths.some((path) =>
    /(^|\/)\.claude\/skills(\/|$)/.test(path),
  )
    ? "claude-code"
    : files.some((file) => basename(file) === "SKILL.md") ||
        originalPath === "SKILL.md"
      ? "agent-skill"
      : "unknown";
  const matches: ScanMatch[] = [];

  for (const file of files) {
    // Size-check and read through the same file handle so the file cannot be
    // swapped between the check and the read.
    let content: string;
    let handle;
    try {
      handle = await open(file, "r");
      const fileInfo = await handle.stat();
      if (fileInfo.size > MAX_FILE_SIZE) {
        skippedFiles++;
        continue;
      }
      content = await handle.readFile("utf-8");
    } catch {
      skippedFiles++;
      continue;
    } finally {
      await handle?.close();
    }
    scannedFiles++;
    const label = info.isDirectory()
      ? relative(skillPath, file).replaceAll("\\", "/")
      : basename(originalPath ?? file);
    inspect(content, label, matches);
  }
  return report(
    skillPath,
    platform,
    matches,
    scannedFiles,
    skippedFiles,
    skippedDirectories,
  );
}

// Uploaded filenames are display labels only. Never open them as disk paths.
export function scanUpload(name: string, data: Buffer): ScanResult {
  const label = basename(name);
  const readable =
    SCANNABLE_EXTENSIONS.has(extname(label).toLowerCase()) &&
    data.length <= MAX_FILE_SIZE;
  const matches: ScanMatch[] = [];
  if (readable) inspect(data.toString("utf8"), label, matches);
  return report(
    label,
    label === "SKILL.md" ? "agent-skill" : "unknown",
    matches,
    readable ? 1 : 0,
    readable ? 0 : 1,
    0,
  );
}

function inspect(content: string, file: string, matches: ScanMatch[]) {
  const lines = content.split("\n");

  for (const pattern of THREAT_PATTERNS) {
    for (let i = 0; i < lines.length; i++) {
      // Reset regex lastIndex for global patterns
      pattern.pattern.lastIndex = 0;
      if (pattern.pattern.test(lines[i])) {
        matches.push({
          pattern,
          file,
          line: i + 1,
          content: lines[i].trim().substring(0, 200),
        });
      }
    }
  }
}

function report(
  skillPath: string,
  platform: SkillPlatform,
  matches: ScanMatch[],
  scannedFiles: number,
  skippedFiles: number,
  skippedDirectories: number,
): ScanResult {
  const riskScore = calculateRiskScore(matches);
  const status = !scannedFiles
    ? "empty"
    : skippedFiles || skippedDirectories
      ? "incomplete"
      : "complete";
  const riskLevel =
    !matches.length && status !== "complete"
      ? "caution"
      : scoreToLevel(riskScore);

  return {
    skillPath,
    matches,
    riskScore,
    riskLevel,
    summary:
      status === "empty"
        ? "No supported files were read. No assessment available."
        : buildSummary(matches, riskLevel) +
          (status === "incomplete" ? " Some items were skipped." : ""),
    scannedFiles,
    skippedFiles,
    skippedDirectories,
    status,
    platform,
  };
}

function calculateRiskScore(matches: ScanMatch[]): number {
  if (matches.length === 0) return 0;

  const severityWeights: Record<Severity, number> = {
    safe: 0,
    caution: 10,
    warning: 25,
    danger: 50,
  };

  // Score by unique pattern IDs - finding the same threat 11 times
  // is not 11x more dangerous than finding it once.
  const uniquePatterns = new Map<string, Severity>();
  for (const match of matches) {
    uniquePatterns.set(match.pattern.id, match.pattern.severity);
  }

  let total = 0;
  for (const severity of uniquePatterns.values()) {
    total += severityWeights[severity];
  }

  return Math.min(100, total);
}

function scoreToLevel(score: number): Severity {
  if (score === 0) return "safe";
  if (score <= 20) return "caution";
  if (score < 50) return "warning";
  return "danger";
}

function buildSummary(matches: ScanMatch[], level: Severity): string {
  if (matches.length === 0)
    return "No threats matched the configured rules in the files read.";

  const byCategory = new Map<string, number>();
  for (const m of matches) {
    byCategory.set(
      m.pattern.category,
      (byCategory.get(m.pattern.category) || 0) + 1,
    );
  }

  const parts = Array.from(byCategory.entries()).map(
    ([cat, count]) => `${count} ${cat}`,
  );

  return `Found ${matches.length} ${matches.length === 1 ? "match" : "matches"} (${parts.join(", ")}). Risk level: ${level}.`;
}
