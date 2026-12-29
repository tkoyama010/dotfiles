# Local Bitcoin/Lightning regtest

A throwaway `regtest` chain with two Lightning nodes, driven from a shell instead of a GUI.
This is the practice environment for the Bitcoin/Lightning workshops; see
[ADR-0001](decisions/0001-use-nix-managed-regtest-instead-of-polar.md) for why it exists next to
Polar.

## Quick start

```bash
nix develop .#bitcoin     # bitcoind, lnd, jq, curl, openssl
./scripts/regtest.sh up
./scripts/regtest.sh fund        # mine 101 blocks, fund alice and bob with 1 BTC each
./scripts/regtest.sh channel     # open and confirm an alice -> bob channel (2,000,000 sats)
./scripts/regtest.sh pay 10000   # bob invoices, alice pays
./scripts/regtest.sh status
./scripts/regtest.sh close
./scripts/regtest.sh down
```

State lives in `./.regtest/` (git-ignored): `bitcoin/` is the `bitcoind` datadir, `alice/` and
`bob/` are LND `--lnddir`s. Every command is idempotent, so `up`/`fund`/`channel` can be re-run
without breaking a running environment.

### Ports

Deliberately non-default, so a Polar network can keep `18443`/`18444` while this runs:

| Process     | RPC/gRPC | REST | P2P   |
| ----------- | -------- | ---- | ----- |
| bitcoind    | 18453    | –    | 18454 |
| alice (LND) | 10011    | 8181 | 9835  |
| bob (LND)   | 10012    | 8182 | 9836  |

Override with `BITCOIND_RPC_PORT`, `ALICE_RPC_PORT`, `BOB_RPC_PORT`, `CHANNEL_AMOUNT`,
`FUND_AMOUNT`, `REGTEST_DIR`, and friends.

### Talking to the nodes by hand

```bash
bitcoin-cli -regtest -datadir=./.regtest/bitcoin -rpcwallet=regtest \
  -rpcuser=regtest -rpcpassword=regtest -rpcport=18453 getblockcount

lncli --lnddir=./.regtest/alice --network=regtest --rpcserver=127.0.0.1:10011 getinfo
```

LND 0.21 requires `--rpcserver` when the gRPC port is not `10009`; the harness uses custom ports
on purpose.

## Mapping the printed hand-out (Polar) to this harness

| Hand-out step (Polar)                          | Here                                                                                                                         |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Create network, Bitcoin Core ×1                | `./scripts/regtest.sh up`                                                                                                    |
| `bitcoin-cli generatetoaddress 101 <addr>`     | `./scripts/regtest.sh fund` (101 blocks, then funds both wallets)                                                            |
| Drag LND nodes, wait for green dot             | `up` starts alice and bob and waits for `getinfo`                                                                            |
| "資金をデポジット" (Bitcoin Core → LND wallet) | `fund` sends 1 BTC to each node's `newaddress`                                                                               |
| "チャネルを開く" (発信)                        | `channel` connects and runs `openchannel --local_amt 2000000`, then mines 6 blocks                                           |
| "インボイス作成" / "支払う"                    | `pay <sats>` (bob invoices, alice pays, then `lookupinvoice`)                                                                |
| Right-click channel → close                    | `close` (`closechannel`, then 6 blocks, then `closedchannels`)                                                               |
| Connect tab (REST host, macaroon, cert)        | `~/.regtest/{alice,bob}/data/chain/bitcoin/regtest/admin.macaroon`, `~/.regtest/{alice,bob}/tls.cert`, REST on `8181`/`8182` |

## Recipes worth keeping

### LND connection string for BTCPay Server

BTCPay's "Use custom node" field wants one line:

```bash
DIR=./.regtest/bob
MAC=$(xxd -p -c 1000 "$DIR/data/chain/bitcoin/regtest/admin.macaroon" | tr -d '\n')
THUMB=$(openssl x509 -in "$DIR/tls.cert" -noout -fingerprint -sha256 | cut -d= -f2 | tr -d ':')
echo "type=lnd-rest;server=https://host.docker.internal:8182;macaroon=$MAC;certthumbprint=$THUMB"
```

`certthumbprint` is what makes a self-signed LND certificate acceptable; the `host.docker.internal`
hostname is resolved by the BTCPay container through `extra_hosts: ["host.docker.internal:host-gateway"]`.

### Funding an LNbits wallet

LNbits (>= 1.7.1 — earlier versions have a known vulnerability) takes the same trio:

```
LNBITS_BACKEND_WALLET_CLASS=LndRestWallet
LND_REST_ENDPOINT=https://host.docker.internal:8181
LND_REST_CERT=/lnd/tls.cert          # mount the node's tls.cert read-only
LND_REST_CERT_VERIFY=false           # the certificate is issued for the node's own hostnames
LND_REST_MACAROON=<hex of admin.macaroon>
```

## Gotchas collected while building this

Non-obvious failures that cost real time, worth reading before debugging from scratch.

### bitcoind

- `rpcport`/`port` in `bitcoin.conf` are rejected with _"Config setting for -port only applied on
  regtest network when in [regtest] section"_ when the file also sets `regtest=1`. Put them under
  `[regtest]`.
- A wallet must exist before `getnewaddress`/`sendtoaddress`; a fresh datadir has none. The harness
  runs `loadwallet` and falls back to `createwallet`, and passes `-rpcwallet=` on every call.

### LND

- `lnd` defaults to the **btcd** backend and fails with _"unable to load RPC credentials for
  btcd"_. Set `bitcoin.node=bitcoind` explicitly (0.21 no longer infers it from the presence of
  `bitcoind.*` settings).
- It also refuses to start without ZMQ: _"please set bitcoind.rpcuser and bitcoind.rpcpass (or
  bitcoind.rpccookie) together with bitcoind.zmqpubrawblock, bitcoind.zmqpubrawtx"_. Configure ZMQ
  on both `bitcoind` and LND.
- `--noseedbackup` avoids the interactive seed prompt. Regtest/testnet only — never mainnet.
- `lncli` reads `--lnddir`, `--network=regtest` (for the macaroon path) and `--rpcserver`; the
  defaults assume port `10009`.
- Immediately after a channel is confirmed, a first payment can fail because the channel graph has
  not caught up. `scripts/regtest.sh pay` retries a few times for this reason.

### Docker Compose without root

`docker compose` is Apache-2.0 (only Docker Desktop is proprietary) and the standalone binary can
be installed per-user, with no package manager involved:

```bash
mkdir -p ~/.local/bin ~/.docker/cli-plugins
curl -sL -o ~/.local/bin/docker-compose \
  "https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64"
chmod +x ~/.local/bin/docker-compose
ln -sf ~/.local/bin/docker-compose ~/.docker/cli-plugins/docker-compose
```

A GUI application that shells out to `docker-compose` only sees it if `~/.local/bin` is on its
`PATH`; launchers may need `export PATH="$HOME/.local/bin:$PATH"`.

### Polar specifics

- Without `libfuse2` the AppImage cannot mount. `--appimage-extract` once, then run
  `AppRun`/`polar` with `APPDIR` exported from a wrapper script.
- On Wayland, Electron aborts with `FATAL:gpu_data_manager_impl_private.cc(415)] GPU process isn't
usable. Goodbye.` Use `--ozone-platform=x11`.
- The designer canvas can be driven over the Chrome DevTools Protocol: sidebar items drag with
  `Input.setInterceptDrags` + `Input.dispatchDragEvent` (`mimeType: react-flow-chart`), and nodes
  move with plain `Input.dispatchMouseEvent` drags. Handy for scripted setups, but it is exactly the
  coupling ADR-0001 removes.

### BTCPay Server on regtest

- NBXplorer exits with `Configuration: POSTGRES is required` unless `NBXPLORER_POSTGRES` is set.
- Connecting a _custom_ Lightning node over HTTPS is refused for non-admins: _"You do not have
  'btcpay.server.canmodifyserversettings' rights, so the connection string should not contain
  parameters ending in 'filepath' or 'directorypath', use 'certthumbprint', point to a local
  endpoint, or use a DNS name for a non-HTTP endpoint."_ The user needs the `ServerAdmin` role.
- Authorization claims are baked into the auth cookie: after granting a role, **log out and log in
  again**, otherwise the old claims keep failing.
- Greenfield API has no endpoint to set the Lightning connection (checked against the 2.5.1
  swagger), so that step has to go through the UI (`/stores/{storeId}/lightning/BTC/setup`).
- The first user can be created with `POST /api/v1/users`, and once `EmailConfirmed` is set the
  account can be used for Basic auth (`POST /api/v1/api-keys`). Whether a user exists at all is
  cached in memory, so after editing the database directly, restart the container.

### Reading a phone screen over adb

- Guest Wi-Fi usually has client isolation: mDNS discovery works, unicast TCP does not
  (`No route to host`). Tethering the workstation to the phone's hotspot removes the middlebox.
- The wireless-debugging pairing code is single-use and dies with its dialog. `adb pair` against a
  stale port fails with `protocol fault (couldn't read status message): Success`.
- `adb exec-out screencap -p > shot.png` for screenshots and `adb shell input tap X Y` for taps make
  a phone scriptable; `adb shell svc power stayon true` stops the screen from sleeping mid-run.

### Google Photos over CDP

Chromium crashes on IPv6-only DNS answers with
`Fatal glibc error: getaddrinfo.c:2534 (getaddrinfo): assertion failed: IN6_IS_ADDR_V4MAPPED`.
Adding `--disable-ipv6` avoids it. Signed `photos.fife.usercontent.google.com` URLs return 403
unless the fetch is made from inside the page with `credentials: 'include'`, and the signature is
bound to the requested size, so the size suffix cannot be rewritten freely.
