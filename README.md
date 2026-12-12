# dotfiles

[![Built with Nix](https://img.shields.io/badge/built%20with-Nix-5277C3?logo=nixos&logoColor=white)](https://nixos.org)
[![Nix Flakes](https://img.shields.io/badge/flakes-enabled-blue)](https://nixos.wiki/wiki/Flakes)

<p align="center">
  <a href="https://skillicons.dev">
    <img src="https://skillicons.dev/icons?i=nix,vim,py,git,bash,linux,aws,terraform,fastapi,fortran,github,githubactions,latex,md,notion,npm,react,svg,sklearn,ts,rust,ubuntu" alt="My Skills" />
  </a>
</p>

## Overview

This repository is for managing personal configuration files. It includes settings to streamline development and work in a Linux environment. All tasks and configuration are managed with [Nix Flakes](https://nixos.wiki/wiki/Flakes) and [home-manager](https://nix-community.github.io/home-manager/) — there is no `justfile` or `invoke` task runner.

## Setup Instructions

### GitHub Codespaces

The fastest way to try these dotfiles is a GitHub Codespace. The devcontainer (`.devcontainer/devcontainer.json`) installs single-user Nix, applies the home-manager configuration, and installs the agent skills automatically on creation.

Launch from the browser:

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/tkoyama010/dotfiles)

Or create one from the terminal with the GitHub CLI:

```bash
gh codespace create -R tkoyama010/dotfiles
```

To connect to the Codespace once it is ready:

```bash
gh codespace ssh
```

Notes:

- Creating the Codespace runs the `postCreateCommand`, which installs the agent skills. The heavy work (Nix install, home-manager switch) runs as `onCreateCommand` so prebuilds bake it into the image.
- `pi` and `opencode` are available on PATH after setup, as is `tau`. `OPENCODE_API_KEY` is not committed — add it via [Codespaces user secrets](https://docs.github.com/en/codespaces/managing-your-codespaces/managing-repository-secrets-for-your-codespaces) (visibility restricted to this repository).
- To connect while setup may still be running, use `nix run .#codespace-ssh` (or `nix run .#codespace-ssh -- <codespace-name>`). It streams the setup log and only drops you into a shell once the setup is complete.
- To skip the wait entirely for new Codespaces, configure [prebuilds](https://docs.github.com/en/codespaces/prebuilding-your-codespaces/configuring-prebuilds) (repository Settings → Codespaces → Prebuilds). The prebuild machine type must match the machine you create the Codespace with (e.g. `standardLinux32gb`). Prebuilds consume GitHub Actions minutes but make creation nearly instant.

### Deleting Codespaces

When you are done working, do not forget to delete your Codespaces to avoid unnecessary compute usage:

```bash
gh codespace delete --all
```

### Devcontainer CLI (local)

You can build and run the same devcontainer locally with the [Devcontainer CLI](https://github.com/devcontainers/cli) — no Codespace needed.

The CLI is already installed by these dotfiles (home-manager adds the `devcontainer` package, see `modules/home-manager/home/default.nix`). If you have the dotfiles applied, it is already on your PATH. Otherwise, run it directly from nixpkgs without installing:

```bash
nix run nixpkgs#devcontainer -- up --workspace-folder .
nix run nixpkgs#devcontainer -- exec --workspace-folder . bash
```

`devcontainer up` builds the image from `.devcontainer/devcontainer.json` (installing Nix and applying the home-manager configuration via `onCreateCommand`), then starts the container. `devcontainer exec` runs commands inside it. Subsequent runs reuse the built image, so startup is fast.

To rebuild from scratch after changing `.devcontainer/`:

```bash
nix run nixpkgs#devcontainer -- up --workspace-folder . --remove-existing-container
```

Notes:

- Docker (or a compatible container runtime) must be running locally.
- `pi`, `opencode`, and `tau` are available on PATH inside the container after setup. To pass `OPENCODE_API_KEY` from your local shell into the container, forward it explicitly with the CLI's `--remote-env` flag (Codespaces picks up the key from [user secrets](https://docs.github.com/en/codespaces/managing-your-codespaces/managing-repository-secrets-for-your-codespaces) instead — no flag needed):

  ```bash
  export OPENCODE_API_KEY=your-key-here
  nix run nixpkgs#devcontainer -- up --workspace-folder . --remote-env OPENCODE_API_KEY="$OPENCODE_API_KEY"
  nix run nixpkgs#devcontainer -- exec --workspace-folder . --remote-env OPENCODE_API_KEY="$OPENCODE_API_KEY" bash
  ```

### Prerequisites

Install Nix package manager if you haven't already:

**Official installer (recommended):**

```bash
curl --proto '=https' --tlsv1.2 -sSf -L https://install.determinate.systems/nix | sh -s -- install
```

Or use the official Nix installer:

```bash
sh <(curl -L https://nixos.org/nix/install) --daemon
```

For more details, see:

- **Determinate Systems Nix Installer**: https://github.com/DeterminateSystems/nix-installer
- **Official Nix Installation Guide**: https://nixos.org/download.html

### Quick Install (Nix Flakes)

Install directly from GitHub repository:

```bash
nix run github:tkoyama010/dotfiles
```

If Nix flakes are not enabled yet, this fails with
`error: experimental Nix feature 'nix-command' is disabled`. Either enable them
once (see [Using Nix Flakes (Development)](#using-nix-flakes-development) step 2)
or pass the flags inline:

```bash
nix --extra-experimental-features 'nix-command flakes' run github:tkoyama010/dotfiles
```

This applies the home-manager configuration for the current system (e.g. `TetsuonoMacBook-Pro-aarch64-darwin` on macOS, `TetsuonoMacBook-Pro-x86_64-linux` on Linux), which deploys all tracked config files (vimrc, `.profile`, `nix.conf`, starship, opencode, Claude status line, Copilot, byobu, aider, git) via Nix-managed symlinks. If existing real files conflict, they are automatically backed up with a `.backup` suffix before linking.

### Using Nix Flakes (Development)

1. Clone the repository:

   ```bash
   git clone https://github.com/tkoyama010/dotfiles.git
   cd dotfiles
   ```

2. Enable Nix flakes (if not already enabled):

   ```bash
   mkdir -p ~/.config/nix
   echo "extra-experimental-features = nix-command flakes" >> ~/.config/nix/nix.conf
   ```

   Only needed for the first run: after the setup below, home-manager manages
   `~/.config/nix/nix.conf` and keeps this setting in place.

3. Run setup:

   ```bash
   nix run .#setup
   ```

   Or enter the development environment:

   ```bash
   nix develop
   ```

   Or use direnv for automatic environment activation:

   ```bash
   direnv allow
   ```

4. Install Python and dependencies:

   ```bash
   # Install Python (uv manages Python versions)
   uv python install 3.12
   uv python pin 3.12

   # Install Python packages
   uv sync
   ```

   To use a different Python version:

   ```bash
   uv python install 3.11  # or 3.13, etc.
   uv python pin 3.11
   uv sync
   ```

## Key Contents

- `vimrc`: Configuration file for Vim.
- `lsd/config.yaml`: Configuration for the LSD command.
- `zellij/config.kdl`: Configuration for the Zellij terminal manager.
- `copilot/config.json`: Configuration for GitHub Copilot CLI.
- `.claude/`: Configuration for Claude Code CLI.
  - `statusline.sh`: Custom status line script showing model, token usage, git info.
  - `settings.local.json.template`: Template for local settings with statusLine configuration.
- `.claude/skills/ruff-lint/`: Ruff linting skill for GitHub Copilot CLI and Claude Code.
- `opencode/`: Configuration for [OpenCode](https://opencode.ai) CLI.
  - `opencode.jsonc`: Main config (provider, MCP, plugins, GLM-5.2 image input).
  - `caveman.json`: Config for [caveman-opencode-plugin](https://www.npmjs.com/package/caveman-opencode-plugin) (npm).
  - `plugins/rtk.ts`: Custom local plugin (RTK command rewriting).
  - Plugins installed from npm: `@dietrichgebert/ponytail`, `caveman-opencode-plugin`.
- `apps/`: Nix flake apps — the task runner, replacing the former `justfile`. Run any task with `nix run .#<name>`.
- `pkgs/tau/`: Nix build of [tau](https://github.com/huggingface/tau) (PyPI `tau-ai`), installed on PATH by home-manager.
- `modules/home-manager/pi/transifex.ts`: pi extension that translates Transifex projects via the Transifex API v3 (set `TX_TOKEN`; tools: `transifex_list_resources`, `transifex_get_untranslated`, `transifex_translate`).

## Available Nix Apps

All tasks are exposed as Nix flake apps. Run them with `nix run .#<name>` (or `nix run github:tkoyama010/dotfiles#<name>`):

| App                      | Description                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| `home-manager`           | Apply the home-manager configuration                                                                 |
| `setup` (default)        | Same as `home-manager`, the `nix run .` default                                                      |
| `install-claude-plugins` | Install Claude Code plugins (ecc, code-simplifier, cli-anything, fast-jev-compaction)                |
| `install-agent-skills`   | Install [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) for Claude Code and pi |
| `claude-statusline`      | Configure the Claude Code custom status line                                                         |
| `ruff-skill`             | Symlink the ruff-lint skill into a target project (`nix run .#ruff-skill -- /path/to/project`)       |
| `opencode`               | Migrate existing opencode config: back up real files, then symlink tracked config                    |
| `opencode-rtd-skills`    | Install the latest Read the Docs skills for opencode                                                 |
| `vim-plugins`            | Install or update Vim plugins                                                                        |
| `ttyd`                   | Start a ttyd web terminal on `127.0.0.1:7681`                                                        |
| `codespace-ssh`          | SSH into a Codespace and wait for first-time setup, streaming logs before handing over the shell     |
| `pi-sandbox`             | Run the [pi coding agent](https://pi.dev) inside a Docker sandbox (`nix run .#pi-sandbox -- [args]`) |

## Usage Example

You can install Vim plugins with the following command:

```bash
nix run .#vim-plugins
```

You can set up Claude Code custom status line with the following command:

```bash
nix run .#claude-statusline
```

This will:

- Copy `statusline.sh` to `~/.claude/statusline.sh` with executable permissions
- Update `~/.claude/settings.json` to use the custom status line
- Merge statusLine configuration into `~/.claude/settings.local.json` (preserving existing settings)

The status line displays:

- Model name (e.g., "Claude Sonnet 4.5")
- Token usage with visual progress bar (max 155k tokens)
- Current directory and git branch/commit info

You can install Claude Code plugins with the following command:

```bash
nix run .#install-claude-plugins
```

This installs the `ecc` (formerly `everything-claude-code`, comprehensive feature set), `code-simplifier`, `cli-anything`, and `fast-jev-compaction` plugins. `fast-jev-compaction` needs `CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1` and `TYPESAFE_API_KEY` in the environment.

You can register the [SolidCraft](https://github.com/bherbruck/solidcraft) MCP server (parametric 3D CAD) for Claude Code:

```bash
nix run .#install-solidcraft-mcp
```

The server runs `solidcraft-cli mcp` through the upstream flake, so the first start builds it from source. File access is limited to the open design's folder; see [docs/mcp.md](https://github.com/bherbruck/solidcraft/blob/main/docs/mcp.md) for `--allow-path` and `--connect` to drive the running app.

You can install [Addy Osmani's Agent Skills](https://github.com/addyosmani/agent-skills) for both Claude Code and pi:

```bash
nix run .#install-agent-skills
```

This clones the repository and symlinks every skill (directories containing a `SKILL.md`) into both `~/.claude/skills/` and `~/.pi/agent/skills/`, making them available in Claude Code and the pi coding agent. Re-run the command to update to the latest version.

The code-simplifier plugin provides:

- Code simplification and refactoring suggestions
- Complexity reduction recommendations
- Readability improvements
- Pattern extraction and abstraction

You can install the Ruff linting skill to any project repository:

```bash
# From anywhere (path is passed after `--`)
nix run github:tkoyama010/dotfiles#ruff-skill -- /path/to/your/project

# From the dotfiles directory
nix run .#ruff-skill -- ~/my-python-project
```

This creates a symlink `.github/skills/ruff-lint/` in the target project, making the skill available via `/skill ruff-lint` in both GitHub Copilot CLI and Claude Code.

You can start a web terminal in the browser with the following command:

```bash
nix run .#ttyd
```

This starts [ttyd](https://github.com/tsl0922/ttyd) on `127.0.0.1:7681` running
`bash`, with client write access enabled (`-W`) and the FiraCode Nerd Font Mono
font. Open <http://127.0.0.1:7681> to use it. It listens on loopback only, so it
is not reachable from other machines. Stop it with `Ctrl-C`.

## pi sandbox

You can run the [pi coding agent](https://pi.dev) inside a Docker container so
its file and shell access is isolated from the host (the ["Plain Docker"
pattern](https://pi.dev/docs/latest/containerization#plain-docker)):

```bash
# From the dotfiles directory
nix run .#pi-sandbox

# From anywhere, passing arguments to pi
nix run github:tkoyama010/dotfiles#pi-sandbox -- -p "list the failing tests"
```

`nix run .#pi-sandbox` with no arguments starts pi in **interactive mode**
(the TUI) in your current directory, just like running `pi` on the host. The
TUI needs a terminal: run it directly in your shell. The app automatically
allocates a pty when stdin is not one (e.g. under `nix run`), so the command
works from any shell:

```bash
cd ~/my-project
nix run .#pi-sandbox

# Interactive TUI with an extra pi flag (everything after `--` goes to pi)
nix run .#pi-sandbox -- --no-session

# Non-interactive (one-shot) mode instead
nix run .#pi-sandbox -- -p "list the failing tests"
```

The first run builds the image from `pi/Dockerfile.pi` (Node.js 24 + ripgrep +
pi). The current directory is mounted at `/workspace` in the container, so file
changes write through to the host. Sessions and settings live in a named
Docker volume (`pi-agent-home`), and your `ANTHROPIC_API_KEY` is passed through
from the host. Docker (or a compatible runtime) must be installed and running.

**Note**: Authentication tokens are NOT stored in this repository for security reasons.

## opencode

The [OpenCode](https://opencode.ai) configuration is deployed by home-manager. Running `nix run .#home-manager` symlinks the tracked config files from `opencode/` into `~/.config/opencode/`:

- `opencode.jsonc`, `caveman.json`, `plugins/rtk.ts`
- npm plugins (`@dietrichgebert/ponytail`, `caveman-opencode-plugin`) are installed automatically by opencode on startup

If you have existing **real files** (not symlinks) in `~/.config/opencode/`, home-manager will refuse to overwrite them. Run the one-time migration helper first, which backs up each conflicting file with a `.bak` suffix and replaces it with a symlink:

```bash
nix run .#opencode
nix run .#home-manager
```

Untracked items (`node_modules/`, `package.json`, lockfiles) are left untouched.

You can install the Read the Docs skills for opencode separately:

```bash
nix run .#opencode-rtd-skills
```

## tau

[tau](https://github.com/huggingface/tau) (PyPI `tau-ai`) is a Python coding-agent
harness inspired by pi. It is not in nixpkgs, so `pkgs/tau/` builds the published
sdist and home-manager installs it as `tau` on PATH (`nix run .#home-manager`).

Tau stores state in `~/.tau/` (sessions, models store, skills, extensions) and
discovers user skills from `~/.agents/skills`, which this repository already
provides. No config is tracked yet: connect a provider with `/login` on first run.

To bump the version, update `version` and the sdist `url`/`hash` in
`pkgs/tau/default.nix`, then run `nix build .#tau`.

## License

This repository is licensed under the MIT License. See the [LICENSE](./LICENSE) file for details.
