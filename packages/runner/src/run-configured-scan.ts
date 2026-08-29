import path from "node:path";
import {
  SnapshotSchema,
  scanConfiguredProjects,
  type Changes,
  type ProjectSnapshot,
  type Snapshot,
} from "@4bhiy/watchtower-core";
import { persistScan } from "@watchtower/history";

export type ConfiguredScanProgress = {
  id: string;
  name: string;
  status: "scanning" | "completed" | "failed";
  error?: string;
};

export async function runConfiguredScan(input: {
  configPath: string;
  currentPath: string;
  githubToken?: string;
  scannedAt?: Date;
  onProjectStatus?: (event: ConfiguredScanProgress) => void;
}): Promise<{ snapshot: Snapshot; changes: Changes; projects: ProjectSnapshot[] }> {
  const scannedAt = input.scannedAt ?? new Date();
  const projects = await scanConfiguredProjects({
    configPath: input.configPath,
    scannedAt,
    githubToken: input.githubToken,
    onProjectStatus: input.onProjectStatus,
  });
  const snapshot = SnapshotSchema.parse({
    schemaVersion: 1,
    scannedAt: scannedAt.toISOString(),
    projects,
  });
  const changes = await persistScan({
    currentPath: path.resolve(input.currentPath),
    snapshot,
  });
  return { snapshot, changes, projects };
}
