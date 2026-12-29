---
status: accepted
date: 2025-12-29
decision-makers: [tkoyama010]
consulted: []
informed: []
---

# Use a Nix-managed native regtest instead of Polar for Bitcoin/Lightning practice

## Context and Problem Statement

The Bitcoin/Lightning workshop handouts drive a local `regtest` environment with
[Polar](https://lightningpolar.com/) — an Electron GUI that starts `bitcoind`, `lnd` and other
nodes as Docker Compose containers. Running the handouts on a NixOS/Ubuntu workstation exposed
friction that has nothing to do with the subject being taught: Polar refuses to start without the
Docker Compose plugin, its AppImage needs `libfuse2` (absent on modern Ubuntu), Electron on
Wayland aborted until forced onto X11, and every node version is pinned by the image tags inside
Polar rather than by this repository.

At the same time the workshop itself teaches Nix as the way to make a node environment
reproducible (`nix develop` + a `regtest.sh` that drives `bitcoin-cli` and `lncli`). Which way
should this repository provide the practice environment?

## Decision Drivers

- **Reproducibility**: node versions and flags should come from the repository, not from a GUI's
  image list.
- **Fewer moving parts**: a Docker daemon, Compose, an Electron GUI and a virtual display are a
  lot of machinery for "two Lightning nodes and a chain".
- **Teach the thing that is taught**: the workshop's own Part 4 shows `nix develop` plus a
  `regtest.sh`; the practice environment should be the same artifact.
- **Headless/agent friendliness**: the environment must be drivable from a shell script (and
  therefore by an AI agent), without clicking a canvas.
- **Coexistence**: other regtest stacks (e.g. Polar) may already hold the default ports.

## Considered Options

- Polar (Docker Compose containers, GUI)
- A Nix `devShell` with `bitcoind` + `lnd` and a script (`scripts/regtest.sh`)
- Hand-written `docker run` invocations without Compose

## Decision Outcome

Chosen option: "A Nix `devShell` with `bitcoind` + `lnd` and a script", because it is the only
option that keeps versions in the repository, needs no Docker daemon or GUI, and doubles as the
artifact the workshop already teaches. Polar stays usable for learners who prefer the canvas, but
it is no longer the supported path in this repository.

### Consequences

- Good, because `nix develop .#bitcoin` pins `bitcoind`, `lnd` and `jq` to the flake's nixpkgs
  revision, so a handout written today still works next year.
- Good, because the whole environment is one shell script, which makes it scriptable, testable and
  usable over SSH or from an agent session.
- Good, because it runs on non-default ports (`18453`/`18454` RPC/P2P, `10011`/`10012` gRPC), so it
  does not collide with a Polar network on the same machine.
- Bad, because learners who follow the printed handout must translate Polar's UI steps
  ("アクションタブ → チャネルを開く") into `lncli` commands. `docs/bitcoin-lightning-regtest.md`
  maps the two.
- Bad, because there is no visual channel graph; `regtest.sh status` prints the same facts as text.
- Neutral, because `lnd` still needs `--noseedbackup` (regtest only) to avoid an interactive seed
  prompt, which is acceptable for a throwaway practice chain.

### Confirmation

`scripts/regtest.sh` is exercised end to end as part of this change:

```
nix develop .#bitcoin
./scripts/regtest.sh up && ./scripts/regtest.sh fund
./scripts/regtest.sh channel && ./scripts/regtest.sh pay 10000
./scripts/regtest.sh status && ./scripts/regtest.sh close && ./scripts/regtest.sh down
```

The payment must end in `SUCCEEDED`/`SETTLED` and the close in `COOPERATIVE_CLOSE`; the
`scripts/regtest.sh status` output is the human-readable confirmation.

## Pros and Cons of the Options

### Polar (Docker Compose containers, GUI)

The tool the printed handouts use. Docker images `polarlightning/bitcoind` and
`polarlightning/lnd` are pulled on demand and wired together on a canvas.

- Good, because the channel graph and node terminals are visible without any CLI knowledge.
- Good, because connection details (REST host, macaroon path, cert path) are displayed in the UI.
- Neutral, because it needs Docker plus the Compose plugin, which the handouts must therefore
  document as a prerequisite.
- Bad, because the AppImage needs `libfuse2`, which recent Ubuntu releases no longer ship; the
  workaround is `--appimage-extract` plus a wrapper script that exports `APPDIR`.
- Bad, because Electron on Wayland crashed with
  `FATAL:gpu_data_manager_impl_private.cc(415)] GPU process isn't usable. Goodbye.` until the app
  was forced onto X11 (`--ozone-platform=x11`).
- Bad, because node versions live in Polar's image list, not in this repository, so the
  environment drifts as upstream tags move.

### A Nix `devShell` with `bitcoind` + `lnd` and a script

- Good, because `bitcoind --version` and `lnd --version` are whatever the flake says they are.
- Good, because no daemon, no GUI, no display server: it works over SSH and in CI.
- Good, because the script is idempotent (`up`/`fund`/`channel` skip work that is already done).
- Bad, because LND 0.21 requires `bitcoin.node=bitcoind` explicitly; earlier versions inferred the
  backend from the presence of `bitcoind.*` settings, so the config is slightly more verbose.
- Bad, because LND 0.21 also requires ZMQ endpoints (`bitcoind.zmqpubrawblock`,
  `bitcoind.zmqpubrawtx`) to be configured on both sides.

### Hand-written `docker run` invocations without Compose

- Good, because it avoids the Compose plugin entirely.
- Bad, because it still needs the Docker daemon and image pulls, and re-implements what the Nix
  option gets from nixpkgs for free.
- Bad, because port/volume wiring becomes manual for every node.

## More Information

- Harness: [`scripts/regtest.sh`](../../scripts/regtest.sh)
- Guide and hand-out mapping: [`docs/bitcoin-lightning-regtest.md`](../bitcoin-lightning-regtest.md)
- Agent-facing summary: [`.agents/skills/bitcoin-regtest/SKILL.md`](../../.agents/skills/bitcoin-regtest/SKILL.md)
- The workshop handout that motivated this: <https://github.com/oshikawatkm/bitcoin-aiapp-handson>
