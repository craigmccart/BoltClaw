import { useEffect, useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { post, request } from "../api";
import type {
  Snapshot,
  CombinedConfig,
  SandboxMode,
  GatewayBind,
} from "../types";

interface Profile {
  id: string;
  name: string;
  description: string;
  config: CombinedConfig;
}
function fields(c: CombinedConfig) {
  return {
    sandbox: c.openclaw.agents?.defaults?.sandbox?.mode,
    gateway: c.openclaw.gateway?.bind,
    bundled: c.openclaw.skills?.allowBundled,
    ...c.boltclaw.security,
  };
}
function show(v: unknown) {
  if (Array.isArray(v)) return v.join(", ") || "Empty list";
  return String(v ?? "Unspecified");
}
export function Settings({
  state,
  refresh,
  edited,
}: {
  state: Snapshot;
  edited: () => void;
  refresh: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(state.config);
  const [names, setNames] = useState(
    fields(state.config).bundled?.join(", ") ?? "",
  );
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [backups, setBackups] = useState<string[]>([]);
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const [restore, setRestore] = useState("");

  const before = fields(state.config),
    after = fields(draft);
  const changes = (Object.keys(after) as (keyof typeof after)[]).filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
  async function load() {
    try {
      const [p, b] = await Promise.all([
        request<{ profiles: Profile[] }>("/profiles"),
        request<{ backups: string[] }>("/config/backups"),
      ]);
      setProfiles(p.profiles);
      setBackups(b.backups);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  function edit(change: (config: CombinedConfig) => void) {
    const next = structuredClone(draft);
    change(next);
    setDraft(next);
    setReview(false);
    edited();
  }
  async function save(filename?: string) {
    setBusy(true);
    fail("");
    edited();
    try {
      const response = filename
        ? await post<Snapshot>("/config/restore", { filename })
        : await post<Snapshot>("/config", draft);
      setNames(fields(response.config).bundled?.join(", ") ?? "");
      setDraft(response.config);
      setReview(false);
      setRestore("");
      await refresh();
      await load();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        {state.demo
          ? "These changes affect the demo volume or temporary copy only."
          : "Edits apply to openclaw.json and the BoltClaw preferences file."}{" "}
        Check the running agent separately.
      </p>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        <div className="columns">
          <section className="panel">
            <h2>Configuration</h2>
            <label>
              Default sandbox
              <select
                value={after.sandbox ?? ""}
                onChange={(e) =>
                  edit((c) => {
                    c.openclaw.agents = {
                      defaults: {
                        sandbox: { mode: e.target.value as SandboxMode },
                      },
                    };
                  })
                }
              >
                <option disabled value="">
                  Unspecified
                </option>
                <option value="all">All sessions</option>
                <option value="non-main">Non-main sessions</option>
                <option value="off">Off</option>
              </select>
            </label>
            <label>
              Gateway binding
              <select
                value={after.gateway ?? ""}
                onChange={(e) =>
                  edit((c) => {
                    c.openclaw.gateway = {
                      bind: e.target.value as GatewayBind,
                    };
                  })
                }
              >
                <option disabled value="">
                  Unspecified
                </option>
                {["loopback", "lan", "auto", "custom", "tailnet"].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <small>
              Loopback limits the listener to this host. Binding does not
              control outbound traffic.
            </small>
            <label>
              Bundled skill allowlist
              <input
                placeholder="Comma-separated names"
                value={names}
                onChange={(e) => {
                  const value = e.target.value;
                  setNames(value);
                  edit((c) => {
                    c.openclaw.skills = {
                      allowBundled: value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    };
                  });
                }}
              />
            </label>
            <small>
              Applies only to bundled skills. Managed and workspace skills are
              separate.
            </small>
            <div className="actions">
              <button className="primary" onClick={() => setReview(true)}>
                Review changes <ArrowRight />
              </button>
              <button
                onClick={() => {
                  setNames(before.bundled?.join(", ") ?? "");
                  setDraft(state.config);
                  setReview(false);
                }}
              >
                Reset
              </button>
            </div>
            {review && (
              <div className="preview">
                <h3>
                  {changes.length ? "Proposed changes" : "No changes to save"}
                </h3>
                {changes.map((key) => (
                  <p key={key}>
                    <strong>{key}</strong> · {show(before[key])} →{" "}
                    {show(after[key])}
                  </p>
                ))}
                {!!changes.length && (
                  <>
                    <p>Existing files will be backed up before saving.</p>
                    <button onClick={() => save()} className="primary">
                      Save changes
                    </button>
                  </>
                )}
              </div>
            )}
          </section>
          <section className="panel">
            <h2>Guided setup</h2>
            <p>
              Choose a starting point, then review the changes before saving.
            </p>
            {profiles.map((p) => (
              <button
                className="preset"
                key={p.id}
                onClick={() => {
                  setNames(fields(p.config).bundled?.join(", ") ?? "");
                  setDraft(p.config);
                  setReview(true);
                  edited();
                }}
              >
                <strong>{p.name}</strong>
                <small>{p.description}</small>
              </button>
            ))}
            <h3>Advisory preferences</h3>
            <p>
              BoltClaw records these preferences separately. They do not enforce
              permissions or affect the score.
            </p>
            {Object.entries(draft.boltclaw.security).map(([key, val]) => (
              <div className="line pref" key={key}>
                <span>{key}</span>
                <code>{val}</code>
              </div>
            ))}
          </section>
        </div>
        <section className="panel">
          <h2>Backups</h2>
          {backups.length ? (
            <div className="actions">
              <select
                aria-label="Backup"
                value={restore}
                onChange={(e) => setRestore(e.target.value)}
              >
                <option value="">Select a backup</option>
                {backups.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
              <button
                disabled={!restore}
                onClick={() => {
                  if (
                    confirm(
                      "Replace the current files with this backup? Current files will be backed up first.",
                    )
                  )
                    void save(restore);
                }}
              >
                <RotateCcw />
                Restore backup
              </button>
            </div>
          ) : (
            <p>No backups yet.</p>
          )}
        </section>
      </fieldset>
    </>
  );
}
