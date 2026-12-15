import type { CombinedConfig, ScoreResult } from "@boltclaw/config-engine";
export type {
  CombinedConfig,
  GatewayBind,
  SandboxMode,
} from "@boltclaw/config-engine";
export type { ScanResult, ScanMatch, Severity } from "@boltclaw/skill-scanner";
export interface Snapshot {
  config: CombinedConfig;
  score: ScoreResult;
  demo: boolean;
  scanRoot: string;
}
export interface AuditEvent {
  id: string;
  timestamp: string;
  action: string;
  severity: "info" | "warning" | "danger";
  summary: string;
}
