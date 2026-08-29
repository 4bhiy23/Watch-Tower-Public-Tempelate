# Watchtower

Watchtower is a read-only dependency monitor for Node.js repositories. It reads manifests and lockfiles, checks npm metadata and OSV vulnerability advisories, stores daily history, and can send daily Telegram reports. It never upgrades packages, changes monitored repositories, opens pull requests, or requires a server you manage.

There are two ways to run it:

- **GitHub Actions mode** — scans daily on a temporary GitHub-hosted machine. GitHub Pages is optional and disabled by default.
- **Private Docker mode** — runs a dashboard only on your computer and scans when you press a button. It has no schedule, Telegram, GitHub Pages, or cloud storage.

## Start here

| I want to… | Read this | What you get |
| --- | --- | --- |
| Run automatic daily scans | [GitHub Actions setup](docs/github-actions.md) | Zero-hosting-cost scans and committed history |
| Monitor private repositories | [Private repository access](docs/private-repositories.md) | Read-only GitHub token setup |
| Receive daily messages | [Telegram reports](docs/telegram.md) | Optional report at your chosen schedule |
| Keep everything on my computer | [Private Docker mode](docs/private-docker.md) | Local-only dashboard and manual scans |
| Find every guide | [Documentation index](docs/README.md) | Setup paths, commands, and troubleshooting |

~~~text
Configure projects → add optional secrets → run first scan → review history
                                      └→ optionally enable Pages or Telegram
~~~

## What it monitors

Watchtower V1 supports Node.js repositories with a root `package.json` and one supported lockfile:

- `pnpm-lock.yaml`
- `package-lock.json`

It understands pnpm and `package.json` workspaces without assuming folder names. It reports resolved and declared versions, stable releases, major and routine updates, OSV vulnerabilities and fixed versions, npm deprecations, and factual version mismatches across workspaces. A routine update is a minor or patch release with no known security issue.

## GitHub Actions setup

### 1. Fork or copy Watchtower

Create your own Watchtower repository. It stores your monitored-project list and generated scan history. You do **not** install Watchtower in each repository being monitored.

### 2. Configure projects

Edit [`config/projects.yml`](config/projects.yml). Each project needs a unique stable `id`, a display `name`, and a source.

```yaml
settings:
  publicDashboard: false

projects:
  - id: my-app
    name: My App
    source:
      type: github
      repository: https://github.com/your-account/my-app.git
      ref: main # optional; omit to use the default branch
```

Add one entry per repository. The `id` identifies history internally; `name` appears in the dashboard and Telegram report. Public repositories need no credential. Use the full GitHub HTTPS clone URL, not a Markdown link or a local path.

### 3. Choose dashboard visibility

Public dashboard deployment is intentionally opt-in:

```yaml
settings:
  publicDashboard: false
```

With `false`, Watchtower still scans, stores and commits history, and can send Telegram reports. It skips every GitHub Pages build and deployment step, and Telegram has no dashboard link.

To publish a static, shareable dashboard, change the value:

```yaml
settings:
  publicDashboard: true
```

Then go to **Settings → Pages** in your Watchtower repository and set **Source** to **GitHub Actions**. After the next successful scan, the URL is:

```text
https://YOUR-GITHUB-USER.github.io/YOUR-WATCHTOWER-REPOSITORY/
```

> **Privacy warning:** a Pages dashboard can reveal monitored repository names, dependency versions, update status, and security findings. Enable it only if sharing that information is acceptable. A private Watchtower repository is not a substitute for proper access control on a public website.

Changing `publicDashboard` back to `false` stops future deployments. If you previously deployed a site, also remove it once in **Settings → Pages** so the old public site is no longer reachable.

### 4. Set GitHub Actions permissions

In **Settings → Actions → General**, set **Workflow permissions** to **Read and write permissions**. Watchtower uses this only to commit generated scan-history data into your Watchtower repository.

### 5. Run the first scan

Commit and push the configuration. Open **Actions → Watchtower scan → Run workflow**, choose your branch, and run it. The first run makes a baseline; later runs compare against it.

## Private monitored repositories

Watchtower needs a GitHub token only for private repositories. Create a **fine-grained personal access token**:

1. Open GitHub **Settings → Developer settings → Personal access tokens → Fine-grained tokens**.
2. Select the account or organization that owns the repositories.
3. Under repository access, select every private repository Watchtower should scan.
4. Set **Repository permissions → Contents → Read-only**.
5. Create and copy the token.
6. In the Watchtower repository, open **Settings → Secrets and variables → Actions**.
7. Add a repository secret named `WATCHTOWER_GITHUB_TOKEN`.

Never place a token in YAML, commit it, or paste it into a chat. Watchtower clones public repositories anonymously first, so a token limited to one private repository does not block public scans.

## Telegram reports (optional)

Telegram is enabled only when both secrets below exist.

### Create a bot and find the chat ID

1. Open **@BotFather** in Telegram and send `/newbot`.
2. Choose the bot name and username, then copy the bot token.
3. Open your new bot and send it `/start`.
4. In a browser, open the following URL after replacing `BOT_TOKEN` on your own computer:

   ```text
   https://api.telegram.org/botBOT_TOKEN/getUpdates
   ```

5. Use `result[0].message.chat.id` from the response. For a group, add the bot to the group and send a message first.

### Add secrets

In **Settings → Secrets and variables → Actions**, add:

| Secret | Value |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | BotFather bot token |
| `TELEGRAM_CHAT_ID` | Individual or group chat ID |

Reports contain changes since the prior scan, current security issues, major updates, routine updates, and deprecations. When the public dashboard is enabled, they also include its link. Each section shows up to five entries; monorepo workspace details appear only when relevant.

## Schedule

The default daily scan is **8:00 AM IST** (`02:30 UTC`):

```yaml
# .github/workflows/watchtower.yml
- cron: "30 2 * * *"
```

GitHub Actions cron uses UTC. Change this expression to choose another time. For example, `30 3 * * *` runs at 9:00 AM IST. Scheduled Actions can be delayed by GitHub during busy periods; use **Run workflow** for an immediate scan.

## What each cloud run does

1. Starts a temporary GitHub-hosted Ubuntu runner.
2. Clones each configured repository into temporary storage.
3. Scans lockfiles, npm metadata, and OSV.
4. Writes and commits the current snapshot and daily history.
5. Sends Telegram when its two secrets are set.
6. Builds and deploys Pages only when `publicDashboard: true`.
7. Deletes all temporary clones as the runner ends.

Monitored repositories are never modified.

## Scan history

```text
data/current.json                         latest complete snapshot
data/changes.json                         changes from the preceding scan
data/history-index.json                   available history dates per project
data/history/YYYY/MM/YYYY-MM-DD.json      one snapshot per project per IST day
```

More than one scan on the same IST day refreshes that day’s snapshot. Earlier days remain available.

## Local development and testing

```bash
pnpm install
pnpm scan -- --config config/projects.yml
pnpm telegram -- --dry-run
pnpm test
pnpm check
```

For a private repository, use a token only in the current terminal session:

```bash
export WATCHTOWER_GITHUB_TOKEN="your-token"
pnpm scan -- --config config/projects.yml
unset WATCHTOWER_GITHUB_TOKEN
```

## Private Docker mode

Use Docker mode for a dashboard that stays on your own machine. It does not schedule scans, commit data, publish Pages, or send Telegram reports.

1. Create your local secret file:

   ```bash
   cp .env.private.example .env.private
   ```

2. Add `WATCHTOWER_GITHUB_TOKEN` to `.env.private` only if you scan private repositories.
3. Add projects to `config/projects.yml`.
4. Start Watchtower:

   ```bash
   pnpm docker:private:start
   ```

5. Open [http://localhost:8787](http://localhost:8787) and select **Scan repositories**.

Useful commands:

```bash
pnpm docker:private:logs
pnpm docker:private:stop
```

The dashboard listens only on `127.0.0.1` and stores its Git-ignored results in `runtime/data/`. See [Private Docker mode](docs/private-docker.md) for details.

## Development-only local sources

Local project sources are useful only when developing Watchtower; GitHub-hosted runners cannot access your computer:

```yaml
projects:
  - id: local-app
    name: Local App
    source:
      type: local
      path: /absolute/path/to/local-app
```

## Project structure

```text
apps/cli/                 command-line scanning and Telegram commands
apps/dashboard/           static Vite + React dashboard
apps/private/             local Docker control service
packages/core/            scanner, acquisition, and schemas
packages/history/         snapshot persistence and comparisons
packages/runner/          configured scan orchestration
packages/telegram/        Telegram formatting and delivery
config/projects.yml       monitored projects and dashboard preference
data/                     generated GitHub Actions history
runtime/data/             local Docker history (Git ignored)
```

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Private repository cannot be cloned | Verify the token owner, selected repository access, and Contents: Read-only permission. |
| Docker says it cannot read a GitHub username | Run `pnpm docker:private:start` to recreate the scanner and reload `.env.private`. |
| Pages returns `Not Found` | Enable **Settings → Pages → Source → GitHub Actions** and set `publicDashboard: true`. |
| No Pages deployment appears | Confirm `settings.publicDashboard` is exactly `true`; `false` deliberately skips it. |
| Telegram is skipped | Add both Telegram secrets as repository Actions secrets. |
| No root package JSON or lockfile | V1 requires a Node project with one pnpm or npm lockfile at its root. |
