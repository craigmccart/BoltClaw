import type { CombinedConfig, Severity } from "./schema.js";

export interface ScoreResult {
  score: number;
  grade: string;
  findings: Finding[];
}

export interface Finding {
  setting: string;
  severity: Severity;
  message: string;
}

export function scoreConfig(config: CombinedConfig): ScoreResult {
  let score = 100;
  const findings: Finding[] = [];

  // --- Agent: sandbox mode ---
  const sandboxMode = config.openclaw.agents?.defaults?.sandbox?.mode;
  if (!sandboxMode || sandboxMode === "off") {
    score -= 20;
    findings.push({
      setting: "agents.defaults.sandbox.mode",
      severity: "danger",
      message: "Default sandboxing is off or unspecified. Review session isolation.",
    });
  } else if (sandboxMode === "non-main") {
    score -= 7;
    findings.push({
      setting: "agents.defaults.sandbox.mode",
      severity: "caution",
      message: "The main session is outside the default sandbox.",
    });
  }

  // --- Agent: gateway exposure ---
  const bind = config.openclaw.gateway?.bind;
  if (!bind || bind !== "loopback") {
    score -= 15;
    findings.push({
      setting: "gateway.bind",
      severity: "danger",
      message: `Gateway binding is ${bind ?? "unspecified"}. Check which clients can reach it.`,
    });
  }

  // --- Agent: bundled skills ---
  const allowBundled = config.openclaw.skills?.allowBundled;
  if (!allowBundled || allowBundled.includes("*")) {
    score -= 5;
    findings.push({
      setting: "skills.allowBundled", severity: "caution",
      message: "Review the bundled skill list. No explicit set of named skills was selected.",
    });
  }

  score = Math.max(0, Math.min(100, score));

  return {
    score,
    grade: scoreToGrade(score),
    findings,
  };
}

function scoreToGrade(score: number): string {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}
