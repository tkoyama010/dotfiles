# Agent setup: skills, MCP servers and credentials

This repository is the source of truth for the coding-agent configuration used on these machines.
Everything under `modules/home-manager/pi/` is installed into `~/.pi/agent/`, and the agent's
capabilities come from three distinct places: **skills**, **pi packages** (which is where MCP
servers come from) and **credentials**.

## Where things live

| Path                                      | Contents                                                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------------- |
| `modules/home-manager/pi/settings.json`   | theme, default model, and the `packages` list (skills + MCP providers)                |
| `modules/home-manager/pi/models.json`     | model and provider definitions                                                        |
| `modules/home-manager/pi/extensions/*.ts` | local extensions (Slack, Discord, RTK, Transifex, TryHackMe, caveman, vision handoff) |
| `modules/home-manager/pi/prompts/*.md`    | prompt templates (`/commit`, `/pr`, `/review`)                                        |
| `.agents/skills/*/SKILL.md`               | skills owned by this repository                                                       |
| `~/.pi/agent/web-search.json`             | search-provider API keys (not in the repository — see below)                          |

## Skills

Two sources feed `~/.claude/skills` and `~/.pi/agent/skills`, both run by `nix run .#setup`:

- `install-agent-skills` — pulls the upstream bundle
  ([addyosmani/agent-skills](https://github.com/addyosmani/agent-skills)) on every run, so upstream
  changes land without a commit here.
- `install-repo-skills` — copies this repository's `.agents/skills/` over the top. These are the
  skills we own and review in PRs; today that includes `bitcoin-regtest`, `dependabot-fix`,
  `vimdiff-review`, `pr-conflict-resolve`, `npm-publish`, `slack-draft-reply`, `sub-issue-create`,
  `concise-design-doc` and `allcontributors-control`.

Order matters: repo skills are installed last, so a name collision resolves in favour of this
repository.

To add a skill: create `.agents/skills/<name>/SKILL.md` with `name` and `description` front matter,
then run `nix run .#install-repo-skills`. The description is what the agent matches against, so
write it as "Use when …".

## MCP servers

MCP servers reach pi as **packages**, declared in the `packages` array of
`modules/home-manager/pi/settings.json`. The ones in use:

| Package                                    | Tool namespace it exposes                                           |
| ------------------------------------------ | ------------------------------------------------------------------- |
| `npm:pi-google-services`                   | Google Drive, Gmail, Calendar, Tasks, Contacts                      |
| `git:github.com/tkoyama010/pi-zulip`       | Zulip streams, messages, drafts                                     |
| `git:github.com/tkoyama010/pi-google-home` | Google Home / SDM devices                                           |
| `npm:@nilskluewer/pi-atlassian-mcp`        | Atlassian (Jira, Confluence)                                        |
| `git:github.com/nicobailon/pi-web-access`  | `web_search`, `fetch_content`, `source_check`, `get_search_content` |
| `npm:pi-code-review-graph`                 | `crg_*` code-review graph tools                                     |
| local extension `extensions/slack.ts`      | `slack_*`                                                           |
| local extension `extensions/discord.ts`    | `discord_*`                                                         |

Two more packages are **skills rather than servers**: `caveman` (terse-output mode) and `ponytail`
(minimal-diff mode). The remaining entries (`pi-zentui`, `@josephyoung/pi-exit`,
`@pi-kaush/pi-welcome-screen`, `pi-vision-handoff`, `pi-ollama`, `pi-webcam`) are UI/utility
extensions.

Servers that are not worth a permanent dependency can be installed at runtime through the `mcp`
gateway (`mcp({ action: "install", url: … })`); those are cached outside the repository in
`~/.pi/agent/mcp-cache.json` and are therefore _not_ reproducible from this repository. If a server
turns out to be load-bearing, move it into `settings.json`.

## Credentials

MCP servers and search providers read keys at runtime; none of them belong in this repository.

- **Search providers**: `~/.pi/agent/web-search.json` with entries such as `braveApiKey`,
  `tavilyApiKey`, `jinaApiKey`, `firecrawlBaseUrl`, `searxngBaseUrl`, `parallelApiKey`,
  `perplexityApiKey`, `openaiApiKey`. Without them, only the configured default provider is
  available, and a free tier can rate-limit mid-session (observed: Exa returning
  `You've hit Exa's free MCP rate limit`). When every provider is missing the failure is loud and
  identical for each query, so check this file first when search stops working.
- **Google services**: OAuth client and tokens under `~/.config/pi-google-services/`
  (`credentials.json`, `tokens.json`). The granted scopes decide what the agent can see — the
  current set covers Drive, Gmail, Calendar, Tasks and Contacts, but **not** `photoslibrary`, so
  Google Photos is out of reach and answers with `401` even though Drive works.
- **GitHub**: `gh auth login` (keyring-backed), used for the PR flow.

## Known issues

- `pi-code-review-graph` needs a runtime with SQLite bindings (`bun:sqlite` or Node's
  `node:sqlite`). When the host Node is too old, every CRG call degrades to
  `graph context unavailable: SQLite runtime unsupported`.
- `slack-draft-reply` lives in two places: the skill in `.agents/skills/slack-draft-reply/` and the
  extension checked out at `modules/home-manager/pi/extensions/slack-draft-reply/`, which is a
  separate repository ([tkoyama010/pi-slack-app](https://github.com/tkoyama010/pi-slack-app))
  tracked here as a git submodule.
