import { createServer, type ServerResponse } from "node:http";
import path from "node:path";
import { loadProjectsConfig } from "@4bhiy/watchtower-core";
import { runConfiguredScan } from "@watchtower/runner";

type ProjectStatus = "pending" | "scanning" | "completed" | "failed";

type ScanState = {
  status: "idle" | "running" | "completed" | "failed";
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
  projects: Array<{
    id: string;
    name: string;
    status: ProjectStatus;
    error: string | null;
  }>;
};

const workspaceRoot = path.resolve(process.env.WATCHTOWER_WORKSPACE_ROOT ?? process.cwd());
const configPath = path.resolve(
  process.env.WATCHTOWER_CONFIG ?? path.join(workspaceRoot, "config/projects.yml"),
);
const dataDirectory = path.resolve(
  process.env.WATCHTOWER_DATA_DIR ?? path.join(workspaceRoot, "runtime/data"),
);
const port = Number(process.env.WATCHTOWER_PRIVATE_PORT ?? 8788);

let scanState: ScanState = {
  status: "idle",
  startedAt: null,
  completedAt: null,
  error: null,
  projects: [],
};

const server = createServer(async (request, response) => {
  try {
    const method = request.method ?? "GET";
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

    if (method === "GET" && pathname === "/api/projects") {
      return json(response, 200, { projects: await configuredProjects() });
    }

    if (method === "GET" && pathname === "/api/scans/current") {
      return json(response, 200, scanState);
    }

    if (method === "POST" && pathname === "/api/scans") {
      if (scanState.status === "running") {
        return json(response, 409, { error: "A scan is already in progress.", scan: scanState });
      }

      const projects = await configuredProjects();
      if (projects.length === 0) {
        return json(response, 422, {
          error: "Add at least one project to config/projects.yml before scanning.",
        });
      }

      void runScan(projects.map((project) => ({
        id: project.id,
        name: project.name,
        status: "pending" as const,
        error: null,
      })));
      return json(response, 202, scanState);
    }

    return json(response, 404, { error: "Not found." });
  } catch (error) {
    return json(response, 500, {
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Watchtower private control service listening on port ${port}.`);
});

async function configuredProjects(): Promise<Array<{ id: string; name: string; source: "github" | "local" }>> {
  const projects = await loadProjectsConfig(configPath);
  return projects.map((project) => ({
    id: project.id,
    name: project.name,
    source: project.source.type,
  }));
}

async function runScan(projects: ScanState["projects"]): Promise<void> {
  scanState = {
    status: "running",
    startedAt: new Date().toISOString(),
    completedAt: null,
    error: null,
    projects,
  };

  try {
    await runConfiguredScan({
      configPath,
      githubToken: process.env.WATCHTOWER_GITHUB_TOKEN,
      currentPath: path.join(dataDirectory, "current.json"),
      onProjectStatus: (event) => {
        scanState = {
          ...scanState,
          projects: scanState.projects.map((project) =>
            project.id === event.id
              ? {
                  ...project,
                  status: event.status,
                  error: event.error ? explainScanFailure(event.error) : null,
                }
              : project,
          ),
        };
      },
    });
    scanState = {
      ...scanState,
      status: "completed",
      completedAt: new Date().toISOString(),
    };
  } catch (error) {
    scanState = {
      ...scanState,
      status: "failed",
      completedAt: new Date().toISOString(),
      error: explainScanFailure(error instanceof Error ? error.message : String(error)),
    };
  }
}

function explainScanFailure(detail: string): string {
  const lower = detail.toLowerCase();

  if (
    lower.includes("could not read username") ||
    lower.includes("repository not found") ||
    lower.includes("authentication failed") ||
    lower.includes("http 401") ||
    lower.includes("http 403")
  ) {
    return [
      "GitHub denied access to this repository.",
      "Check that WATCHTOWER_GITHUB_TOKEN is a fresh fine-grained token, that it belongs to the repository owner or approved organization, and that the repository is selected with Contents: Read-only permission. Restart Docker after changing .env.private.",
      `Technical detail: ${detail}`,
    ].join("\n\n");
  }

  if (
    lower.includes("remote branch") ||
    lower.includes("couldn't find remote ref") ||
    lower.includes("remote ref")
  ) {
    return [
      "The configured GitHub branch could not be found.",
      "Check the ref value in config/projects.yml. Use the repository's default branch name, or remove ref to let Watchtower use the default branch.",
      `Technical detail: ${detail}`,
    ].join("\n\n");
  }

  if (
    lower.includes("could not resolve host") ||
    lower.includes("enotfound") ||
    lower.includes("network is unreachable")
  ) {
    return [
      "Watchtower could not reach GitHub.",
      "Check your internet connection, VPN, firewall, or proxy settings, then try the scan again.",
      `Technical detail: ${detail}`,
    ].join("\n\n");
  }

  if (lower.includes("no root package.json")) {
    return [
      "This repository is not a supported Node.js project.",
      "Watchtower V1 requires a package.json at the repository root.",
      `Technical detail: ${detail}`,
    ].join("\n\n");
  }

  if (lower.includes("cannot determine package manager") || lower.includes("lockfile")) {
    return [
      "Watchtower could not identify a supported package lockfile.",
      "Keep exactly one pnpm-lock.yaml or package-lock.json in the repository root.",
      `Technical detail: ${detail}`,
    ].join("\n\n");
  }

  return [
    "The scan could not finish for this repository.",
    "Review the technical detail below, correct the repository configuration, and try again.",
    `Technical detail: ${detail}`,
  ].join("\n\n");
}

function json(response: ServerResponse, status: number, value: unknown): void {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(`${JSON.stringify(value)}\n`);
}
