import { useState } from "react";
import { Trash2 } from "lucide-react";
import { request } from "../api";
import type { AuditEvent } from "../types";

export function Events({ events }: { events: AuditEvent[] }) {
  return (
    <ul className="events">
      {events.map((e) => (
        <li key={e.id}>
          <span className={"badge " + e.severity}>{e.severity}</span>
          <span>{e.summary}</span>
          <time dateTime={e.timestamp}>
            {new Date(e.timestamp).toLocaleString("en-GB", {
              dateStyle: "short",
              timeStyle: "short",
            })}
          </time>
        </li>
      ))}
    </ul>
  );
}
export function AuditLog({
  events,
  refresh,
  clearResult,
}: {
  events: AuditEvent[];
  refresh: () => Promise<void>;
  clearResult: () => void;
}) {
  const [filter, set] = useState("All");
  const [error, fail] = useState("");
  async function clear() {
    if (!confirm("Permanently clear BoltClaw activity on this machine?"))
      return;
    try {
      await request("/audit", { method: "DELETE" });
      clearResult();
      await refresh();
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const shown = events.filter(
    (e) => filter === "All" || filter.toLowerCase() === e.severity,
  );
  return (
    <section className="panel">
      <div className="line">
        <div className="actions">
          {["All", "Info", "Warning", "Danger"].map((name) => (
            <button
              aria-pressed={filter === name}
              key={name}
              onClick={() => set(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <button disabled={!events.length} onClick={clear}>
          <Trash2 />
          Clear log
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {shown.length ? (
        <Events events={shown} />
      ) : (
        <p>No activity for this filter.</p>
      )}
    </section>
  );
}
