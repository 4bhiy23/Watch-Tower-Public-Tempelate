import type { PrivateScan } from "./types";

export function PrivateScanStatus({ scan }: { scan: PrivateScan | null }) {
  if (!scan || scan.status === "idle" || scan.status === "completed") return null;

  if (scan.status === "failed") {
    return (
      <p className="private-error" role="alert">
        [SCAN FAILED] {scan.error ?? "Review the project configuration and try again."}
      </p>
    );
  }

  return (
    <section className="private-progress" aria-live="polite">
      <div className="term-section-header">
        <h2 className="term-section-title"><span className="sec-prefix">~</span> SCAN IN PROGRESS</h2>
        <span className="term-section-note">
          {scan.projects.filter((project) => project.status === "completed").length}/{scan.projects.length} complete
        </span>
      </div>
      {scan.projects.map((project) => (
        <div className="private-project-row" key={project.id}>
          <span className={`private-state ${project.status}`}>{project.status.toUpperCase()}</span>
          <strong>{project.name}</strong>
          {project.error && <small>{project.error}</small>}
        </div>
      ))}
    </section>
  );
}
