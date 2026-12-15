import type { CombinedConfig } from "./schema.js";

export interface SecurityProfile {
  id: string;
  name: string;
  emoji: string;
  description: string;
  riskLevel: string;
  config: CombinedConfig;
}

export const PROFILES: SecurityProfile[] = [
  {
    id: "lockdown",
    name: "Lockdown",
    emoji: "\u{1F6E1}\uFE0F",
    description: "All sessions sandboxed by default. Loopback gateway and an empty bundled allowlist.",
    riskLevel: "Minimal",
    config: {
      openclaw: {
        agents: { defaults: { sandbox: { mode: "all" } } },
        commands: { native: "auto", nativeSkills: "auto", restart: true, ownerDisplay: "raw" },
        gateway: { mode: "local", bind: "loopback", port: 18789, auth: { token: "" } },
        skills: { allowBundled: [] },
      },
      boltclaw: {
        security: { shell: "deny", filesystem: "deny", browser: "deny", network: "deny" },
        messaging: { allowlist: [] },
      },
    },
  },
  {
    id: "balanced",
    name: "Balanced",
    emoji: "\u2696\uFE0F",
    description: "Non-main sessions sandboxed by default. Review the bundled allowlist.",
    riskLevel: "Moderate",
    config: {
      openclaw: {
        agents: { defaults: { sandbox: { mode: "non-main" } } },
        commands: { native: "auto", nativeSkills: "auto", restart: true, ownerDisplay: "raw" },
        gateway: { mode: "local", bind: "loopback", port: 18789, auth: { token: "" } },
        skills: { allowBundled: ["*"] },
      },
      boltclaw: {
        security: { shell: "deny", filesystem: "ask", browser: "ask", network: "ask" },
        messaging: { allowlist: [] },
      },
    },
  },
  {
    id: "developer",
    name: "Developer",
    emoji: "\u{1F6E0}\uFE0F",
    description: "Same OpenClaw defaults as Balanced, with different advisory preferences.",
    riskLevel: "Elevated",
    config: {
      openclaw: {
        agents: { defaults: { sandbox: { mode: "non-main" } } },
        commands: { native: "auto", nativeSkills: "auto", restart: true, ownerDisplay: "raw" },
        gateway: { mode: "local", bind: "loopback", port: 18789, auth: { token: "" } },
        skills: { allowBundled: ["*"] },
      },
      boltclaw: {
        security: { shell: "ask", filesystem: "allow", browser: "ask", network: "ask" },
        messaging: { allowlist: [] },
      },
    },
  },
  {
    id: "migrate",
    name: "Migration Ready",
    emoji: "\u{1F680}",
    description: "Same OpenClaw settings as Lockdown for a migration trial.",
    riskLevel: "Minimal",
    config: {
      openclaw: {
        agents: { defaults: { sandbox: { mode: "all" } } },
        commands: { native: "auto", nativeSkills: "auto", restart: true, ownerDisplay: "raw" },
        gateway: { mode: "local", bind: "loopback", port: 18789, auth: { token: "" } },
        skills: { allowBundled: [] },
      },
      boltclaw: {
        security: { shell: "deny", filesystem: "deny", browser: "deny", network: "deny" },
        messaging: { allowlist: [] },
      },
    },
  },
];
