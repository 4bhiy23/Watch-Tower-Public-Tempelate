import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type AcquiredRepository = {
  rootPath: string;
  cleanup: () => Promise<void>;
};

export type GitCommandRunner = (arguments_: string[]) => Promise<void>;

export async function acquireGitHubRepository(input: {
  repositoryUrl: string;
  ref?: string;
  token?: string;
}, runGit: GitCommandRunner = runGitCommand): Promise<AcquiredRepository> {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "watchtower-"));
  const rootPath = path.join(temporaryDirectory, "repository");

  try {
    // Public repositories should not depend on, or be limited by, the token
    // selected for a different private repository.
    await runGit(cloneArguments(input, rootPath));
  } catch (error) {
    if (!input.token || !isAuthenticationFailure(error)) {
      await rm(temporaryDirectory, { recursive: true, force: true });
      throw new Error(`Could not clone GitHub repository ${input.repositoryUrl}: ${message(error, input.token)}`);
    }

    // A failed clone can leave a partial destination directory. Clear only
    // this temporary checkout before retrying with read-only credentials.
    await rm(rootPath, { recursive: true, force: true });
    try {
      await runGit(cloneArguments(input, rootPath, input.token));
    } catch (authenticatedError) {
      await rm(temporaryDirectory, { recursive: true, force: true });
      throw new Error(`Could not clone GitHub repository ${input.repositoryUrl}: ${message(authenticatedError, input.token)}`);
    }
  }

  return {
    rootPath,
    cleanup: () => rm(temporaryDirectory, { recursive: true, force: true }),
  };
}

function cloneArguments(
  input: { repositoryUrl: string; ref?: string },
  rootPath: string,
  token?: string,
): string[] {
  const arguments_ = token
    ? ["-c", `http.extraheader=AUTHORIZATION: Basic ${basicAuthorization(token)}`]
    : [];
  arguments_.push("clone", "--depth", "1");
  if (input.ref) arguments_.push("--branch", input.ref);
  arguments_.push(input.repositoryUrl, rootPath);
  return arguments_;
}

/**
 * GitHub's Git-over-HTTPS endpoint authenticates personal access tokens with
 * HTTP Basic authentication. `x-access-token` is the conventional username;
 * using a header avoids putting the token in the clone URL or Git remote.
 */
function basicAuthorization(token: string): string {
  return Buffer.from(`x-access-token:${token}`, "utf8").toString("base64");
}

async function runGitCommand(arguments_: string[]): Promise<void> {
  try {
    await execFileAsync("git", arguments_, { maxBuffer: 10 * 1024 * 1024 });
  } catch (error) {
    // execFile includes the complete command in Error.message. That command can
    // contain an HTTP authorization header, so preserve Git's stderr only.
    const stderr = typeof error === "object" && error !== null && "stderr" in error
      ? (error as { stderr?: unknown }).stderr
      : undefined;
    throw new Error(
      typeof stderr === "string" && stderr.trim()
        ? stderr.trim()
        : "git clone failed",
    );
  }
}

function isAuthenticationFailure(error: unknown): boolean {
  const value = message(error).toLowerCase();
  return (
    value.includes("could not read username") ||
    value.includes("repository not found") ||
    value.includes("authentication failed") ||
    value.includes("http 401") ||
    value.includes("http 403")
  );
}

function message(error: unknown, token?: string): string {
  const value = error instanceof Error ? error.message : String(error);
  return token ? value.split(token).join("[REDACTED]") : value;
}
