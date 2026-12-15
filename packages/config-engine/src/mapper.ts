import type { CombinedConfig, OpenClawConfig, SandboxMode } from "./schema.js";

/**
 * Mark a reviewed configuration without deriving any runtime policy from preferences.
 */
export function applyBoltClawToOpenClaw(
  combined: CombinedConfig,
): OpenClawConfig {
  const oc = structuredClone(combined.openclaw);

  // The sidecar is advisory. A gateway listener is not an outbound network policy.
  // Update meta timestamp
  oc.meta = {
    ...oc.meta,
    lastTouchedAt: new Date().toISOString(),
  };

  return oc;
}

export function sandboxModeToLabel(mode: SandboxMode): string {
  if (mode === "all") return "All sessions sandboxed";
  if (mode === "non-main") return "Non-main sessions sandboxed";
  return "Sandbox disabled";
}

export function sandboxModeSeverity(
  mode: SandboxMode,
): "safe" | "caution" | "danger" {
  if (mode === "all") return "safe";
  if (mode === "non-main") return "caution";
  return "danger";
}
