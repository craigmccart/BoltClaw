import { useEffect, useState, useRef } from "react";
import {
  LayoutGrid,
  ScanLine,
  History,
  Settings2,
  ArrowRight,
  FileSearch,
  ShieldCheck,
  FlaskConical,
  Monitor,
  RefreshCw,
  CircleAlert,
} from "lucide-react";
import { request } from "./api";
import { Settings } from "./pages/Settings";
import { SkillScanner } from "./pages/SkillScanner";
import { AuditLog, Events } from "./pages/AuditLog";
import type { AuditEvent, Snapshot, ScanResult } from "./types";

const tabs = [
  ["Overview", LayoutGrid],
  ["Scanner", ScanLine],
  ["OpenClaw settings", Settings2],
  ["Activity", History],
] as const;
type Tab = (typeof tabs)[number][0];

export function App() {
  const [tab, setTab] = useState<Tab>("Overview");
  const [state, setState] = useState<Snapshot>();
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<ScanResult>();
  const [sample, setSample] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const seq = useRef(0);
  async function refresh() {
    const id = ++seq.current;
    setError("");
    setLoading(true);
    const [config, log] = await Promise.allSettled([
      request<Snapshot>("/config"),
      request<{ events: AuditEvent[] }>("/audit"),
    ]);
    if (id !== seq.current) return;
    setState(config.status === "fulfilled" ? config.value : undefined);
    setEvents(log.status === "fulfilled" ? log.value.events : []);
    if (config.status === "rejected") setError(config.reason.message);
    else if (log.status === "rejected") setError(log.reason.message);
    setLoading(false);
  }
  useEffect(() => {
    void refresh();
  }, []);
  function go(next: Tab, runSample = false) {
    setVerified(false);
    setSample(runSample);
    setTab(next);
    if (next !== "Scanner") void refresh();
    requestAnimationFrame(() => {
      heading.current?.focus();
      window.scrollTo(0, 0);
    });
  }
  const findings = state?.score.findings ?? [];
  return (
    <>
      <header>
        <div className="wrap mast">
          <button className="brand" onClick={() => go("Overview")}>
            <img width="176" src="/wordmark.svg" alt="BoltClaw" />
          </button>
          <nav aria-label="Main">
            {tabs.map(([name, Icon]) => (
              <button
                key={name}
                aria-current={tab === name ? "page" : undefined}
                onClick={() => go(name)}
              >
                <Icon />
                {name}
              </button>
            ))}
          </nav>
          <span className="mode">
            {state?.demo ? (
              <>
                <FlaskConical />
                Demo workspace
              </>
            ) : (
              <>
                <Monitor />
                Local dashboard
              </>
            )}
          </span>
        </div>
      </header>
      <main className="wrap">
        <div className="line title">
          <h1 ref={heading} tabIndex={-1}>
            {tab}
          </h1>
          {tab !== "Scanner" && (
            <button
              className="plain"
              disabled={loading}
              onClick={() => {
                setVerified(false);
                void refresh();
              }}
            >
              <RefreshCw />
              {loading ? "Loading…" : "Refresh"}
            </button>
          )}
        </div>
        {error && (
          <p role="alert">
            {error} <button onClick={refresh}>Retry</button>
          </p>
        )}
        {tab === "Overview" && (
          <>
            <section className="hero">
              <div className="kicker">
                <ScanLine /> Skill scanner
              </div>
              <h2>Check a skill before you install it.</h2>
              <p>
                Look for risky code and hidden instructions. Review each match
                without running the skill.
              </p>
              <div className="actions">
                <button
                  className="primary"
                  onClick={() => {
                    setResult(undefined);
                    go("Scanner");
                  }}
                >
                  New scan <ArrowRight />
                </button>
                <button onClick={() => go("Scanner", true)}>
                  <FlaskConical />
                  Run sample scan
                </button>
              </div>
            </section>
            <div className="columns">
              <section className="panel">
                <div className="line">
                  <h2>Recent scans</h2>
                  <button className="link" onClick={() => go("Activity")}>
                    Activity <ArrowRight />
                  </button>
                </div>
                {result && (
                  <button className="last" onClick={() => go("Scanner")}>
                    <FileSearch />
                    <span>
                      <strong>{result.skillPath}</strong>
                      <small>
                        {result.matches.length} matches · {result.status}
                      </small>
                    </span>
                    <ArrowRight />
                  </button>
                )}
                {events.some((e) => e.action === "scan") || result ? (
                  <Events
                    events={events
                      .filter((e) => e.action === "scan")
                      .slice(result ? 1 : 0, 4)}
                  />
                ) : (
                  <div className="empty">
                    <FileSearch />
                    <h3>{loading ? "Loading scans…" : "No scans yet"}</h3>
                    <p>
                      Start with a local file or try the bundled release helper.
                    </p>
                  </div>
                )}
              </section>
              <section className="panel">
                <div className="line">
                  <h2>OpenClaw</h2>
                  <ShieldCheck />
                </div>
                {state ? (
                  <>
                    <p>
                      {state.demo
                        ? "Sample configuration"
                        : "Configuration on disk"}{" "}
                      · {findings.length} to review
                    </p>
                    {findings.map((f) => (
                      <div key={f.setting} className="notice">
                        <CircleAlert />
                        {f.message}
                      </div>
                    ))}
                    {!findings.length && (
                      <p>
                        No current configuration findings. Runtime permissions
                        are unverified.
                      </p>
                    )}
                    <button
                      className="link"
                      onClick={() => go("OpenClaw settings")}
                    >
                      Review settings <ArrowRight />
                    </button>
                  </>
                ) : (
                  <p>
                    {loading ? "Loading settings…" : "Settings unavailable"}
                  </p>
                )}
              </section>
            </div>
          </>
        )}
        {tab === "Scanner" && (
          <SkillScanner
            root={state?.scanRoot}
            demo={state?.demo}
            initialSample={sample}
            result={result}
            onResult={setResult}
          />
        )}
        {verified && state && tab === "OpenClaw settings" && (
          <p role="status">Configuration verified on disk.</p>
        )}
        {tab === "OpenClaw settings" && state && (
          <Settings
            key={JSON.stringify(state.config)}
            state={state}
            edited={() => setVerified(false)}
            refresh={async () => {
              await refresh();
              setVerified(true);
            }}
          />
        )}
        {tab === "Activity" && (
          <AuditLog
            events={events}
            refresh={refresh}
            clearResult={() => setResult(undefined)}
          />
        )}
      </main>
      <footer className="wrap">
        BoltClaw · Static analysis only. Review the source before granting
        access.
      </footer>
    </>
  );
}
