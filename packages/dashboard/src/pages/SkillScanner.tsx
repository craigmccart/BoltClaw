import { useState, useRef, useEffect } from "react";
import {
  Upload,
  ScanLine,
  FlaskConical,
  ChevronDown,
  FileSearch,
  FolderSearch,
  ArrowRight,
} from "lucide-react";
import { request, post } from "../api";
import type { ScanResult, ScanMatch, Severity } from "../types";

const priority: Record<Severity, number> = {
  danger: 3,
  warning: 2,
  caution: 1,
  safe: 0,
};
const advice: Record<string, string> = {
  "obfusc-eval":
    "Check where the expression comes from. Replace dynamic evaluation with explicit operations where possible.",
  "exfil-fetch":
    "Verify the destination and check which data the request sends.",
  "perm-env":
    "Identify the variables required and remove access to unnecessary credentials.",
};
function Finding({ match: m, first }: { match: ScanMatch; first: boolean }) {
  return (
    <details open={first} className="finding">
      <summary>
        <span className={"badge " + m.pattern.severity}>
          {m.pattern.severity}
        </span>
        <strong>{m.pattern.name}</strong>
        <code>
          {m.file}:{m.line}
        </code>
        <ChevronDown />
      </summary>
      <div className="evidence">
        <pre>
          <span>{m.line}</span>
          <code>{m.content}</code>
        </pre>
        <p>{m.pattern.impact}</p>
        <div className="notice">
          <ArrowRight />
          {advice[m.pattern.id] ??
            "Check the surrounding code and confirm this behaviour is necessary before installing."}
        </div>
      </div>
    </details>
  );
}
function Report({ result: r }: { result: ScanResult }) {
  const sorted = [...r.matches].sort(
    (a, b) => priority[b.pattern.severity] - priority[a.pattern.severity],
  );
  return (
    <section className="panel report">
      <div className="line">
        <div>
          <div className="kicker">{r.status} scan</div>
          <h2>{r.skillPath}</h2>
        </div>
        <span className={"badge " + r.riskLevel}>
          {r.status === "empty"
            ? "No assessment"
            : r.matches.length
              ? r.riskLevel
              : r.status === "incomplete"
                ? "Partial coverage"
                : "No matches"}
        </span>
      </div>
      <p>
        {r.scannedFiles} {r.scannedFiles === 1 ? "file" : "files"} read ·{" "}
        {r.skippedFiles} files and {r.skippedDirectories} folders skipped
        {r.platform !== "unknown" &&
          " · " +
            (r.platform === "claude-code"
              ? "Claude Code path"
              : "Skill manifest")}
      </p>
      <h3 role="status">
        {sorted.length
          ? sorted.length +
            " " +
            (sorted.length === 1 ? "finding" : "findings") +
            " to review"
          : r.summary}
      </h3>
      {r.status === "incomplete" && sorted.length > 0 && (
        <p>Review skipped content separately.</p>
      )}
      {sorted.map((m, i) => (
        <Finding key={m.file + m.line + m.pattern.id} first={!i} match={m} />
      ))}
    </section>
  );
}

type Batch = { results: ScanResult[]; skipped: number };
interface Props {
  root?: string;
  demo?: boolean;
  initialSample: boolean;
  result?: ScanResult;
  onResult: (r: ScanResult | undefined) => void;
}
export function SkillScanner({
  root,
  demo,
  initialSample,
  result,
  onResult,
}: Props) {
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [batch, setBatch] = useState<Batch>();
  const input = useRef<HTMLInputElement>(null);
  const started = useRef(false);
  const alive = useRef(true);
  async function scan(
    kind: "path" | "clean" | "review" | "upload" | "batch",
    file?: File,
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    onResult(undefined);
    setBatch(undefined);
    try {
      if (kind === "batch") {
        const list = await request<Batch>("/scan/audit");
        if (alive.current) setBatch(list);
        return;
      }
      let report: ScanResult;
      if (kind === "upload" && file) {
        const form = new FormData();
        form.append("file", file);
        report = await request("/scan/upload", { method: "POST", body: form });
      } else if (kind === "path")
        report = await post("/scan", { path: path.trim() });
      else report = await post("/scan/sample", { sample: kind });
      if (alive.current) onResult(report);
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  useEffect(() => {
    alive.current = true;
    if (initialSample && !started.current) {
      started.current = true;
      void scan("review");
    }
    return () => {
      alive.current = false;
    };
  }, []);
  return (
    <>
      <section
        className="panel input"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const file = e.dataTransfer.files[0];
          if (file) void scan("upload", file);
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (path.trim()) void scan("path");
          }}
        >
          <label htmlFor="target">Local path or public GitHub URL</label>
          <div className="actions">
            <input
              id="target"
              type="text"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              placeholder="Path to a skill or https://github.com/owner/repository"
            />
            <button className="primary" disabled={busy || !path.trim()}>
              <ScanLine />
              Scan
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              <Upload />
              Upload file
            </button>
            <input
              hidden
              type="file"
              ref={input}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void scan("upload", file);
                e.target.value = "";
              }}
            />
          </div>
        </form>
        <small>
          Local folder: {root ?? "unavailable"}. GitHub scans fetch the
          repository. You can also drop a file here.
        </small>
        <div className="actions examples">
          <button disabled={busy} onClick={() => scan("review")}>
            <FlaskConical />
            Run sample scan
          </button>
          <button disabled={busy} onClick={() => scan("clean")}>
            <FileSearch />
            Clean sample
          </button>
          <button disabled={busy} onClick={() => scan("batch")}>
            <FolderSearch />
            {demo ? "Scan all samples" : "Scan installed skills"}
          </button>
        </div>
      </section>
      {busy && <p role="status">Reading files and checking patterns…</p>}
      {error && <p role="alert">{error}</p>}
      {batch && (
        <section className="panel">
          <h2>
            {batch.results.length} skills reviewed · {batch.skipped} skipped
          </h2>
          {batch.results.map((r) => (
            <button
              className="last"
              key={r.skillPath}
              onClick={() => onResult(r)}
            >
              <span className={"badge " + r.riskLevel}>
                {r.riskLevel === "safe" ? "No matches" : r.riskLevel}
              </span>
              {r.skillPath} · {r.status} · {r.matches.length} matches{" "}
              <ArrowRight />
            </button>
          ))}
        </section>
      )}
      {result && <Report key={result.skillPath} result={result} />}
    </>
  );
}
