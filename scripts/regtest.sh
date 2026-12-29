#!/usr/bin/env bash
# Local Bitcoin/Lightning regtest harness (bitcoind + two LND nodes).
#
# Replaces the Polar/Docker workflow used in the workshop handouts: everything
# runs as plain processes from `nix develop .#bitcoin`, on non-default ports so
# it can coexist with other regtest stacks on the same machine.
#
# Usage:
#   ./scripts/regtest.sh up        # start bitcoind, alice and bob
#   ./scripts/regtest.sh fund      # mine 101 blocks, fund both LND wallets
#   ./scripts/regtest.sh channel   # open and confirm an alice -> bob channel
#   ./scripts/regtest.sh pay 10000 # bob invoices, alice pays
#   ./scripts/regtest.sh close     # cooperatively close the channel
#   ./scripts/regtest.sh status    # show node/channel/balance state
#   ./scripts/regtest.sh down      # stop everything
#
# All state lives under $REGTEST_DIR (default: ./.regtest, git-ignored).
set -euo pipefail

REGTEST_DIR="${REGTEST_DIR:-$PWD/.regtest}"
BITCOIND_RPC_PORT="${BITCOIND_RPC_PORT:-18453}"
BITCOIND_P2P_PORT="${BITCOIND_P2P_PORT:-18454}"
ALICE_RPC_PORT="${ALICE_RPC_PORT:-10011}"
ALICE_REST_PORT="${ALICE_REST_PORT:-8181}"
ALICE_P2P_PORT="${ALICE_P2P_PORT:-9835}"
BOB_RPC_PORT="${BOB_RPC_PORT:-10012}"
BOB_REST_PORT="${BOB_REST_PORT:-8182}"
BOB_P2P_PORT="${BOB_P2P_PORT:-9836}"
RPC_USER="${RPC_USER:-regtest}"
BTC_WALLET="${BTC_WALLET:-regtest}"
RPC_PASS="${RPC_PASS:-regtest}"
CHANNEL_AMOUNT="${CHANNEL_AMOUNT:-2000000}"
FUND_AMOUNT="${FUND_AMOUNT:-1}"
ZMQ_BLOCK_PORT="${ZMQ_BLOCK_PORT:-28353}"
ZMQ_TX_PORT="${ZMQ_TX_PORT:-28354}"

BTC_DIR="$REGTEST_DIR/bitcoin"

need() { command -v "$1" >/dev/null || { echo "missing: $1 (run 'nix develop .#bitcoin')" >&2; exit 1; }; }

bitcoin-cli-raw() { bitcoin-cli -regtest -datadir="$BTC_DIR" -rpcuser="$RPC_USER" -rpcpassword="$RPC_PASS" -rpcport="$BITCOIND_RPC_PORT" "$@"; }
bitcoin-cli-r() { bitcoin-cli-raw -rpcwallet="$BTC_WALLET" "$@"; }
lncli-r() { lncli --lnddir="$REGTEST_DIR/$1" --network=regtest --rpcserver="127.0.0.1:$2" "${@:3}"; }
alice() { lncli-r alice "$ALICE_RPC_PORT" "$@"; }
bob() { lncli-r bob "$BOB_RPC_PORT" "$@"; }

mine() {
  local n="${1:-1}" addr
  addr="$(bitcoin-cli-r getnewaddress)"
  bitcoin-cli-r generatetoaddress "$n" "$addr" >/dev/null
  echo "height: $(bitcoin-cli-r getblockcount)"
}

wait_for() { # wait_for <description> <command...>
  local what="$1"; shift
  for _ in $(seq 1 60); do
    if "$@" >/dev/null 2>&1; then echo "ready: $what"; return 0; fi
    sleep 1
  done
  echo "timeout waiting for $what" >&2
  return 1
}

write_bitcoind_conf() {
  mkdir -p "$BTC_DIR"
  cat >"$BTC_DIR/bitcoin.conf" <<EOF
regtest=1
server=1
txindex=1
fallbackfee=0.0002
listenonion=0
zmqpubrawblock=tcp://127.0.0.1:$ZMQ_BLOCK_PORT
zmqpubrawtx=tcp://127.0.0.1:$ZMQ_TX_PORT
rpcuser=$RPC_USER
rpcpassword=$RPC_PASS

[regtest]
rpcport=$BITCOIND_RPC_PORT
port=$BITCOIND_P2P_PORT
EOF
}

write_lnd_conf() { # write_lnd_conf <name> <rpc> <rest> <p2p>
  local name="$1" rpc="$2" rest="$3" p2p="$4"
  mkdir -p "$REGTEST_DIR/$name"
  cat >"$REGTEST_DIR/$name/lnd.conf" <<EOF
[Application Options]
alias=$name
listen=127.0.0.1:$p2p
rpclisten=127.0.0.1:$rpc
restlisten=127.0.0.1:$rest
noseedbackup=1
debuglevel=info

[Bitcoin]
bitcoin.regtest=1
bitcoin.node=bitcoind

[Bitcoind]
bitcoind.rpchost=127.0.0.1:$BITCOIND_RPC_PORT
bitcoind.rpcuser=$RPC_USER
bitcoind.rpcpass=$RPC_PASS
bitcoind.zmqpubrawblock=tcp://127.0.0.1:$ZMQ_BLOCK_PORT
bitcoind.zmqpubrawtx=tcp://127.0.0.1:$ZMQ_TX_PORT
EOF
}

ensure_wallet() {
  # A wallet is required for mining rewards and sendtoaddress.
  if ! bitcoin-cli-raw listwallets | grep -q "$BTC_WALLET"; then
    bitcoin-cli-raw loadwallet "$BTC_WALLET" >/dev/null 2>&1 || bitcoin-cli-raw createwallet "$BTC_WALLET" >/dev/null
  fi
}

start_bitcoind() {
  write_bitcoind_conf
  if bitcoin-cli-r getblockcount >/dev/null 2>&1; then echo "already running: bitcoind"; return 0; fi
  bitcoind -datadir="$BTC_DIR" -daemon >/dev/null
  wait_for bitcoind bitcoin-cli-raw getblockcount
}

start_lnd() { # start_lnd <name> <rpc> <rest> <p2p>
  local name="$1" rpc="$2" rest="$3" p2p="$4"
  if lncli-r "$name" "$rpc" getinfo >/dev/null 2>&1; then echo "already running: $name"; return 0; fi
  lnd --lnddir="$REGTEST_DIR/$name" >"$REGTEST_DIR/$name.log" 2>&1 &
  echo $! >"$REGTEST_DIR/$name.pid"
  wait_for "$name" lncli-r "$name" "$rpc" getinfo
}

cmd_up() {
  need bitcoind; need bitcoin-cli; need lnd; need lncli
  start_bitcoind
  ensure_wallet
  write_lnd_conf alice "$ALICE_RPC_PORT" "$ALICE_REST_PORT" "$ALICE_P2P_PORT"
  write_lnd_conf bob "$BOB_RPC_PORT" "$BOB_REST_PORT" "$BOB_P2P_PORT"
  start_lnd alice "$ALICE_RPC_PORT" "$ALICE_REST_PORT" "$ALICE_P2P_PORT"
  start_lnd bob "$BOB_RPC_PORT" "$BOB_REST_PORT" "$BOB_P2P_PORT"
  echo "regtest up: bitcoind rpc=$BITCOIND_RPC_PORT, alice=$ALICE_RPC_PORT, bob=$BOB_RPC_PORT"
}

cmd_fund() {
  ensure_wallet
  # 101 blocks so the first coinbase reward is spendable.
  if [ "$(bitcoin-cli-r getblockcount)" -lt 101 ]; then
    echo "mining to 101 blocks"
    mine 101
  fi
  for n in alice bob; do
    local rpc addr
    if [ "$n" = alice ]; then rpc="$ALICE_RPC_PORT"; else rpc="$BOB_RPC_PORT"; fi
    if [ "$(lncli-r "$n" "$rpc" walletbalance | jq -r '.confirmed_balance')" != "0" ]; then
      echo "already funded: $n"
      continue
    fi
    addr="$(lncli-r "$n" "$rpc" newaddress p2wkh | grep -oE 'bcrt1[a-z0-9]+' | head -1)"
    bitcoin-cli-r sendtoaddress "$addr" "$FUND_AMOUNT" >/dev/null
    echo "funded $n with $FUND_AMOUNT BTC -> $addr"
  done
  mine 6
  for n in alice bob; do
    local rpc
    if [ "$n" = alice ]; then rpc="$ALICE_RPC_PORT"; else rpc="$BOB_RPC_PORT"; fi
    echo "$n on-chain: $(lncli-r "$n" "$rpc" walletbalance | jq -r '.confirmed_balance') sats"
  done
}

cmd_channel() {
  local pub chan_count
  chan_count="$(alice listchannels | jq '.channels | length')"
  if [ "$chan_count" != "0" ]; then echo "channel already open"; return 0; fi
  pub="$(bob getinfo | jq -r .identity_pubkey)"
  alice connect "$pub@127.0.0.1:$BOB_P2P_PORT" >/dev/null || true
  alice openchannel --node_key "$pub" --local_amt "$CHANNEL_AMOUNT" >/dev/null
  mine 6
  alice listchannels | jq -r '.channels[] | "channel \(.channel_point) active=\(.active) capacity=\(.capacity) local=\(.local_balance) remote=\(.remote_balance)"'
}

cmd_pay() {
  local amount="${1:-10000}" inv pr rhash
  inv="$(bob addinvoice --amt "$amount")"
  pr="$(echo "$inv" | jq -r .payment_request)"
  rhash="$(echo "$inv" | jq -r .r_hash)"
  if [ -z "$pr" ] || [ "$pr" = null ]; then echo "failed to create invoice" >&2; exit 1; fi
  # The channel graph can lag a few seconds behind the chain, so retry briefly.
  local attempt out
  for attempt in 1 2 3 4 5; do
    out="$(alice payinvoice -f "$pr" 2>&1 || true)"
    if echo "$out" | grep -q SUCCEEDED; then break; fi
    echo "payment attempt $attempt failed, retrying"
    sleep 3
  done
  echo "$out" | grep -E "SUCCEEDED|payment_error|FAILED" | tail -1
  sleep 2
  echo "bob received: $(bob lookupinvoice "$rhash" | jq -r '"\(.amt_paid_sat) sats state=\(.state)"')"
}

cmd_close() {
  local point txid idx
  point="$(alice listchannels | jq -r '.channels[0].channel_point // empty')"
  [ -n "$point" ] || { echo "no channel to close"; return 0; }
  txid="${point%%:*}"; idx="${point##*:}"
  alice closechannel --funding_txid "$txid" --output_index "$idx" >/dev/null
  mine 6
  echo "closed: $(alice closedchannels | jq -r '.channels[0] | "type=\(.close_type) settled=\(.settled_balance)"')"
}

cmd_status() {
  echo "bitcoind height: $(bitcoin-cli-r getblockcount 2>/dev/null || echo down)"
  for n in alice bob; do
    local rpc
    if [ "$n" = alice ]; then rpc="$ALICE_RPC_PORT"; else rpc="$BOB_RPC_PORT"; fi
    if lncli-r "$n" "$rpc" getinfo >/dev/null 2>&1; then
      echo "$n: synced=$(lncli-r "$n" "$rpc" getinfo | jq -r .synced_to_chain) onchain=$(lncli-r "$n" "$rpc" walletbalance | jq -r .confirmed_balance) channel=$(lncli-r "$n" "$rpc" channelbalance | jq -r .balance)"
    else
      echo "$n: down"
    fi
  done
  alice listchannels 2>/dev/null | jq -r '.channels[]? | "channel \(.channel_point) active=\(.active) local=\(.local_balance) remote=\(.remote_balance)"' || true
}

cmd_down() {
  for n in alice bob; do
    if [ -f "$REGTEST_DIR/$n.pid" ]; then
      kill "$(cat "$REGTEST_DIR/$n.pid")" 2>/dev/null || true
      rm -f "$REGTEST_DIR/$n.pid"
      echo "stopped $n"
    fi
  done
  bitcoin-cli-r stop >/dev/null 2>&1 || true
  echo "stopped bitcoind"
}

case "${1:-}" in
  up) cmd_up ;;
  fund) cmd_fund ;;
  channel) cmd_channel ;;
  pay) cmd_pay "${2:-10000}" ;;
  close) cmd_close ;;
  status) cmd_status ;;
  down) cmd_down ;;
  *) sed -n '2,20p' "$0"; exit 1 ;;
esac
