---
name: bitcoin-regtest
description: |
  Drive a local Bitcoin/Lightning regtest chain with bitcoind and two LND nodes, without Docker or Polar. Use when a task needs a working Lightning channel, an invoice to pay, or an on-chain regtest transaction — for example testing a payment app, a BTCPay Server or LNbits integration, or reproducing a workshop hand-out.
---

# Bitcoin/Lightning regtest

`scripts/regtest.sh` in this repository starts `bitcoind` plus LND nodes `alice` and `bob` as
plain processes and drives them through the usual lifecycle. Everything runs from
`nix develop .#bitcoin`; no Docker daemon, no GUI.

## Lifecycle

```bash
nix develop .#bitcoin

./scripts/regtest.sh up        # bitcoind + alice + bob, waits until lncli getinfo answers
./scripts/regtest.sh fund      # mine to 101 blocks, send 1 BTC to each node, mine 6 more
./scripts/regtest.sh channel   # connect alice -> bob, openchannel 2,000,000 sats, mine 6
./scripts/regtest.sh pay 10000 # bob addinvoice, alice payinvoice, then lookupinvoice
./scripts/regtest.sh status    # height, on-chain balance, channel balance per node
./scripts/regtest.sh close     # closechannel + mine 6
./scripts/regtest.sh down      # stop alice, bob and bitcoind
```

Every command is idempotent: re-running `up`, `fund` or `channel` on a live environment is safe and
prints what it skipped.

## Facts you need when wiring something else to it

| Item             | Value                                                                          |
| ---------------- | ------------------------------------------------------------------------------ |
| bitcoind RPC     | `http://127.0.0.1:18453`, user `regtest`, password `regtest`, wallet `regtest` |
| bitcoind P2P     | `127.0.0.1:18454`                                                              |
| ZMQ              | `tcp://127.0.0.1:28353` (rawblock), `tcp://127.0.0.1:28354` (rawtx)            |
| alice / bob gRPC | `127.0.0.1:10011` / `127.0.0.1:10012`                                          |
| alice / bob REST | `https://127.0.0.1:8181` / `https://127.0.0.1:8182`                            |
| alice / bob P2P  | `127.0.0.1:9835` / `127.0.0.1:9836`                                            |
| macaroon         | `./.regtest/<node>/data/chain/bitcoin/regtest/admin.macaroon`                  |
| TLS certificate  | `./.regtest/<node>/tls.cert`                                                   |
| state directory  | `./.regtest` (override with `REGTEST_DIR`)                                     |

Talk to the nodes directly when the script does not cover a step:

```bash
bitcoin-cli -regtest -datadir=./.regtest/bitcoin -rpcwallet=regtest \
  -rpcuser=regtest -rpcpassword=regtest -rpcport=18453 getblockcount

lncli --lnddir=./.regtest/alice --network=regtest --rpcserver=127.0.0.1:10011 getinfo
```

## Rules

- Regtest only. `--noseedbackup=1` in the generated `lnd.conf` means there is no seed phrase to
  recover; never copy that setting to a real network.
- `lncli` output is JSON for most commands but YAML for a few (`newaddress`). Parse defensively
  (`jq` first, otherwise a regex such as `bcrt1[a-z0-9]+`).
- After a channel is confirmed, the first payment may fail while the channel graph catches up. The
  `pay` command retries; do the same in any script that pays right after `channel`.
- Amounts are in satoshis in `lncli` output strings, not numbers.

## Troubleshooting

| Symptom                                                    | Cause and fix                                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| `lnd` exits with "unable to load RPC credentials for btcd" | `bitcoin.node=bitcoind` missing from `lnd.conf`                           |
| `lnd` exits asking for ZMQ                                 | `bitcoind.zmqpubrawblock` / `bitcoind.zmqpubrawtx` missing on either side |
| `bitcoind` rejects `rpcport`/`port`                        | They must sit under the `[regtest]` section                               |
| `Requested wallet does not exist or is not loaded`         | Run `up` (which loads/creates the `regtest` wallet) before `fund`         |
| `No route to host` / timeout on `lncli`                    | Ports are already taken by another stack; override `ALICE_RPC_PORT` etc.  |
| Stale processes after an aborted run                       | `./scripts/regtest.sh down`, then delete `./.regtest` to start clean      |
