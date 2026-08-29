import type { PrivateProjects, PrivateScan } from "./types";
import { PrivateScanStatus } from "./PrivateScanStatus";

export function PrivateHome({
  projects,
  scan,
  error,
  onScan,
}: {
  projects: PrivateProjects["projects"];
  scan: PrivateScan | null;
  error: string | null;
  onScan: () => void;
}) {
  const isRunning = scan?.status === "running";

  return (
    <main className="shell private-shell">
      <header className="term-header">
        <div className="term-topbar">
          <div className="term-brand">
            <span className="prompt-sym">▶</span>
            <span>WATCHTOWER</span>
            <span className="text-dim">PRIVATE MODE</span>
          </div>
          <span className="private-local-badge">LOCALHOST ONLY</span>
        </div>
      </header>

      <div className="cmd-banner">
        <span className="cmd-prompt">$ watchtower projects --connected</span>
        <span className="cmd-cursor" />
      </div>
      <p className="cmd-subtitle">
        Your projects and scan history stay on this machine. No scheduler. No Telegram reports.
      </p>

      <section className="private-setup-card">
        <div className="private-count">
          <span className="metric-label">CONNECTED REPOSITORIES</span>
          <strong>{projects.length}</strong>
        </div>
        <div className="private-project-list">
          {projects.length === 0 ? (
            <p>
              No repositories connected. Add one or more entries to
              <code> config/projects.yml</code>, then scan when you are ready.
            </p>
          ) : (
            projects.map((project) => (
              <div className="private-project-row" key={project.id}>
                <span className="row-arrow">›</span>
                <strong>{project.name}</strong>
                <small>{project.source}</small>
              </div>
            ))
          )}
        </div>
      </section>

      <PrivateScanStatus scan={scan} />
      {error && <p className="private-error">[ERROR] {error}</p>}

      <button
        className="private-scan-button"
        onClick={onScan}
        disabled={projects.length === 0 || isRunning}
      >
        {isRunning ? "SCAN IN PROGRESS…" : "SCAN REPOSITORIES"}
        <span>→</span>
      </button>
      {projects.length === 0 && (
        <p className="private-hint">The scan button becomes available after you save at least one project.</p>
      )}
    </main>
  );
}
