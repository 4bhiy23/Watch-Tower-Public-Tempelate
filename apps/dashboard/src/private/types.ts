export type PrivateProjects = {
  projects: Array<{ id: string; name: string; source: "github" | "local" }>;
};

export type PrivateScan = {
  status: "idle" | "running" | "completed" | "failed";
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
  projects: Array<{
    id: string;
    name: string;
    status: "pending" | "scanning" | "completed" | "failed";
    error: string | null;
  }>;
};
