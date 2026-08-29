import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadWatchtowerConfig, scanConfiguredProjects } from "@4bhiy/watchtower-core";

const fixturePath = path.join(path.dirname(fileURLToPath(import.meta.url)), "../fixtures/projects.yml");
const monorepoFixturePath = path.join(path.dirname(fixturePath), "pnpm-monorepo");

describe("scanConfiguredProjects", () => {
  it("defaults public dashboard publishing to disabled and reads an explicit opt-in", async () => {
    await expect(loadWatchtowerConfig(fixturePath)).resolves.toMatchObject({
      settings: { publicDashboard: true },
    });

    const defaultConfigPath = path.join(path.dirname(fixturePath), "projects-default-settings.yml");
    await expect(loadWatchtowerConfig(defaultConfigPath)).resolves.toMatchObject({
      settings: { publicDashboard: false },
    });
  });

  it("loads YAML projects, resolves paths relative to the config, and scans each one", async () => {
    const cloned: string[] = [];
    const projects = await scanConfiguredProjects({
      configPath: fixturePath,
      registryClient: false,
      osvClient: false,
      acquireGitHub: async (project) => {
        cloned.push(`${project.source.repository}@${project.source.ref}`);
        return { rootPath: monorepoFixturePath, cleanup: async () => {} };
      },
    });

    expect(projects.map((project) => project.id)).toEqual(["fixture-monorepo", "fixture-npm", "fixture-github"]);
    expect(projects.map((project) => project.node?.packageManager)).toEqual(["pnpm", "npm", "pnpm"]);
    expect(cloned).toEqual(["https://github.com/example/fixture.git@main"]);
    expect(projects[2].repository).toBe("https://github.com/example/fixture.git");
  });

  it("names the YAML project when its source cannot be scanned", async () => {
    const invalidConfigPath = path.join(path.dirname(fixturePath), "projects-invalid.yml");
    const events: string[] = [];
    await expect(scanConfiguredProjects({
      configPath: invalidConfigPath,
      registryClient: false,
      osvClient: false,
      onProjectStatus: (event) => events.push(`${event.id}:${event.status}`),
    }))
      .rejects.toThrow('Project "missing-repository"');
    expect(events).toEqual([
      "missing-repository:scanning",
      "missing-repository:failed",
    ]);
  });

  it("reports project progress while scanning configured projects", async () => {
    const events: string[] = [];
    await scanConfiguredProjects({
      configPath: fixturePath,
      registryClient: false,
      osvClient: false,
      acquireGitHub: async () => ({
        rootPath: monorepoFixturePath,
        cleanup: async () => {},
      }),
      onProjectStatus: (event) => events.push(`${event.id}:${event.status}`),
    });

    expect(events).toEqual([
      "fixture-monorepo:scanning",
      "fixture-monorepo:completed",
      "fixture-npm:scanning",
      "fixture-npm:completed",
      "fixture-github:scanning",
      "fixture-github:completed",
    ]);
  });
});
