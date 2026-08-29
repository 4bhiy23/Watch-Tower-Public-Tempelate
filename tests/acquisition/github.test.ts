import { access } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { acquireGitHubRepository } from "@4bhiy/watchtower-core";

describe("acquireGitHubRepository", () => {
  it("retries an access-denied checkout with a shallow authenticated clone", async () => {
    const calls: string[][] = [];
    const checkout = await acquireGitHubRepository(
      { repositoryUrl: "https://github.com/example/project.git", ref: "main", token: "secret-token" },
      async (received) => {
        calls.push(received);
        if (calls.length === 1) throw new Error("fatal: could not read Username for 'https://github.com'");
      },
    );

    expect(calls[0]).toEqual([
      "clone",
      "--depth",
      "1",
      "--branch",
      "main",
      "https://github.com/example/project.git",
      checkout.rootPath,
    ]);
    expect(calls[1].slice(0, 7)).toEqual([
      "-c",
      "http.extraheader=AUTHORIZATION: Basic eC1hY2Nlc3MtdG9rZW46c2VjcmV0LXRva2Vu",
      "clone",
      "--depth",
      "1",
      "--branch",
      "main",
    ]);
    expect(calls[1][7]).toBe("https://github.com/example/project.git");
    await expect(access(checkout.rootPath.replace(/\/repository$/, ""))).resolves.toBeUndefined();

    await checkout.cleanup();
    await expect(access(checkout.rootPath)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("does not send a token when a public checkout succeeds anonymously", async () => {
    const calls: string[][] = [];
    const checkout = await acquireGitHubRepository(
      { repositoryUrl: "https://github.com/example/public.git", token: "private-token" },
      async (received) => { calls.push(received); },
    );

    expect(calls).toHaveLength(1);
    expect(calls[0]).not.toContain("private-token");
    expect(calls[0][0]).toBe("clone");
    await checkout.cleanup();
  });

  it("redacts authentication tokens when cloning fails", async () => {
    const token = "test-secret-token";
    let error: Error | null = null;
    try {
      await acquireGitHubRepository(
        { repositoryUrl: "https://github.com/example/project.git", token },
        async () => {
          throw new Error(`git -c http.extraheader=AUTHORIZATION: Basic ${token} clone failed`);
        },
      );
    } catch (caught) {
      error = caught instanceof Error ? caught : new Error(String(caught));
    }

    expect(error?.message).toContain("[REDACTED]");
    expect(error?.message).not.toContain(token);
  });
});
