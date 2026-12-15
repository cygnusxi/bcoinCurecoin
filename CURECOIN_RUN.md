# Curecoin node (curenode.js)

Recommended full-node runner: shared genesis/checkpoints, optional JSONL telemetry.

For integration history and old guides, see [docs/archive/README.md](docs/archive/README.md).

## Consensus validation (alpha)

**This node is not consensus-equivalent to Curecoin Core.** It is an alpha port meant to sync mainnet, hold a wallet, and relay transactions — with several **validation shortcuts** documented in [`lib/blockchain/chain.js`](lib/blockchain/chain.js).

What is **relaxed or skipped**

1. **Script verification** — For blocks past checkpoints, ECDSA/script checks on transactions in a block are **not executed** (`verifyInputs` returns after coin-view updates). Comment in code: *“SKIP ALL SCRIPT VERIFICATION - trust network consensus”* (~line 1002).
2. **Difficulty bits** — If a block’s `bits` field does not match bcoin’s Bitcoin-style retarget, the node **logs and continues** instead of rejecting (~lines 510–520). PoW blocks still must satisfy **hash &lt; target** for the header they carry.
3. **Coinbase / PoS rewards** — Pre-hardfork (height ≤ 257322) **PoW** coinbase amounts are checked against the local reward schedule + fees. **PoS** and post-hardfork blocks use **lenient** reward checks (large subsidies only logged).

What still runs

- Header/linkage checks, much of `verify()` / contextual structure, duplicate spend checks in the UTXO view, fee accumulation limits, sigop cost limits, and checkpoint/historical fast paths as in upstream bcoin.
- Wallet signing and mempool policy for **your** transactions (separate from block script skipping).

**Operator guidance**

- Use **outbound peers** on the real network (port **9911**); do not treat this binary as a security gate for third-party blocks.
- **`checkpoints: true`** (default in `curenode.js`) speeds historical sync; understand it trusts checkpointed prefixes.
- For protocol depth see [CURECOIN_MODIFICATIONS.md — Chain validation](CURECOIN_MODIFICATIONS.md#chain-validation-alpha).

Re-enabling strict validation is future work (Curecoin KGW difficulty, full PoS rewards, script rules for legacy txs).

## Run

```powershell
git clone https://github.com/cygnusxi/bcoinCurecoin.git
cd bcoinCurecoin
npm install
node curenode.js -d data-cure4
```

**Canonical mainnet datadir:** `data-cure4` (wallet + chain used for confirmed sends).

On startup (interactive terminal), `curenode.js` prompts for a **data folder** (`data`, `data-cure4`, …). Without a TTY it defaults to `data`.

```powershell
node curenode.js --data-dir data-cure4
node curenode.js --pick-data
node curenode.js --help
$env:CURE_DATA_PREFIX='data-cure4'; node curenode.js
$env:CURE_DATA_NO_PICK='1'; node curenode.js
```

The dashboard shows **Data folder**, **Data path**, and **Data source** (cli / env / interactive / default).

By default, `curenode.js` redraws a **fixed status table** every 2 seconds (`console.clear`). For scrolling logs (e.g. piping to a file), use:

```powershell
$env:CURE_PLAIN_LOG='1'; node curenode.js -d data-cure4
```

## Network ports and auth

| Service | Port | Notes |
|---------|------|--------|
| P2P | 9911 | Curecoin mainnet peers |
| Node HTTP | 9912 | Chain, mempool, `POST /broadcast` |
| Wallet HTTP | 9913 | `primary` wallet, send API |
| Wallet HTTP auth | Admin token | `curenode.js` writes `<datadir>/.wallet-admin-token` (gitignored); sent as `?token=` on wallet API. CORS disabled on 9912/9913. |
| Node HTTP auth | None on loopback | Default bcoin: no HTTP auth when bound to `127.0.0.1` |

## Mainnet send (confirmed on network)

Proven flow after sync:

1. Start the node on **`data-cure4`** and wait until synced with outbound peers.
2. Confirm spendable balance (use **confirmed** coins for a clean send).
3. Send with **one** outstanding tx at a time (no wallet pending + empty mempool).
4. Verify mempool acceptance, then Chainz / destination.

```powershell
# Terminal 1
node curenode.js -d data-cure4

# Terminal 2 — balance check (optional; token written by curenode)
$wt = (Get-Content -Raw data-cure4\.wallet-admin-token).Trim()
curl "http://127.0.0.1:9913/wallet/primary/balance?token=$wt"
# Or: $env:CURE_WALLET_ADMIN_TOKEN = $wt

# Send (default fee rate 5000 sat/byte)
node send-curecoin.js <B-address> <amount>

# Optional
node send-curecoin.js --rate=5000 <B-address> 0.01

# Mempool count
(Invoke-RestMethod http://127.0.0.1:9912/).mempool.tx
```

**Success checks**

- `send-curecoin.js` prints `Accepted into node mempool` and a Chainz URL.
- `(Invoke-RestMethod http://127.0.0.1:9912/mempool)` lists the tx hash.
- Destination may show unconfirmed balance before a block confirms.

**Wire sanity (Curecoin Core parity)**

Curecoin always serializes `strTxComment` on the wire. An empty comment is **one byte** (`0x00` compact size) after `nLockTime`. Raw hex for a typical wallet send should end with `…<locktime>0000000000` (four locktime bytes + `00` comment length).

```powershell
node scripts/parse-tx-hex.js <txHex>
```

Compare constants and field order to Core sources:

```powershell
node scripts/compare-curecore.js
# Default path: ../CurecoinSource/src
```

### Stuck or stale mempool

If a prior send never propagated, or the wallet has abandoned txs but the node mempool is stale:

```powershell
node scripts/reset-pending-chain.js
# Wallet clear, mempool nonempty only:
node scripts/reset-pending-chain.js --mempool-only
node scripts/reset-pending-chain.js --dry-run
```

`send-curecoin.js` blocks a new send when wallet pending **or** node mempool is nonempty (override with `--allow-chain` only if you understand chained unconfirmed spends).

After **code changes** to tx serialization or relay, **restart** `curenode.js` before testing another send.

### Operator scripts

| Script | Purpose |
|--------|---------|
| [send-curecoin.js](send-curecoin.js) | Wallet send + mempool verification |
| [scripts/reset-pending-chain.js](scripts/reset-pending-chain.js) | Abandon pending + `/mempool/reset` |
| [scripts/parse-tx-hex.js](scripts/parse-tx-hex.js) | Decode hex; `--compare` vs Core |
| [scripts/compare-curecore.js](scripts/compare-curecore.js) | Print Core vs local parity notes |
| [scripts/verify-broadcast-tx.js](scripts/verify-broadcast-tx.js) | Local mempool insert test |
| [cli-tools/CureWalletManager.py](cli-tools/CureWalletManager.py) | Wallet helper (reads `.wallet-admin-token`); saves `cli-tools/logs/tx-<hash>.hex` |

Web dashboard (with `curenode.js` running): **[http://127.0.0.1:5050](http://127.0.0.1:5050)** — started automatically unless `CURE_NO_WEB=1`. Send rules match `send-curecoin.js` (mempool guard; optional “allow chained send” in the UI).

Optional trace logging: `CURE_LOG_TX=1` (see environment table below).

## Environment variables

| Variable | Purpose |
|----------|---------|
| `CURE_GENESIS_ONLY=1` | Validate genesis and exit (no P2P) |
| `CURE_DATA_PREFIX` | Data directory (skips interactive menu). Example: `data-cure4` |
| `CURE_DATA_NO_PICK` | Set `1` to use `data` without interactive menu when `CURE_DATA_PREFIX` is unset |
| CLI `--data-dir` / `-d` | Same as env, e.g. `node curenode.js -d data-cure4` |
| `CURE_WALLET_ADMIN_TOKEN` | Optional override for wallet HTTP admin token (default: `<datadir>/.wallet-admin-token` from `curenode.js`) |
| CLI `--pick-data` | Force interactive menu (ignores `CURE_DATA_PREFIX`) |
| `CURE_LOG_JSON=1` | Write machine-readable events to stderr (`CURE_JSON=...`) and `logs/curecoin-events.jsonl` |
| `CURE_LOG_FILE` | Override JSONL path (default `logs/curecoin-events.jsonl`) |
| `CURE_LOG_TX=1` | Log every wallet send + node relay raw hex to `logs/curecoin-tx.jsonl` and `CURE_TX_JSON=` on stderr |
| `CURE_TX_LOG_FILE` | Override TX JSONL path (default `logs/curecoin-tx.jsonl`) |
| `CURE_DEBUG_SEND=1` | Append one-line JSON events to `logs/send-debug.jsonl` from `send-curecoin.js` |

## Maintenance (local disk)

These paths are gitignored; safe to delete when cleaning test artifacts:

| Path | Action |
|------|--------|
| `logs/tx-*.hex`, `logs/last-send.json` | Remove old test transaction dumps |
| `logs/send-debug.jsonl` | Optional debug file from `CURE_DEBUG_SEND=1` |
| `.cursor/*.log` | Remove session debug logs |
| `data-cure3/` | Delete **after** confirming wallet funds live in `data-cure4` (saves disk) |
| `data-cure4/` | **Keep** — canonical mainnet datadir |

## Quick checks

```powershell
npm run genesis-check
npm run test-file test/curecoin-genesis-test.js
```

With telemetry:

```powershell
$env:CURE_LOG_JSON='1'
npm run genesis-check
```

## Parse JSONL (PowerShell)

```powershell
Select-String 'CURE_JSON=' stderr.txt | ForEach-Object { $_.Line -replace '^CURE_JSON=', '' | ConvertFrom-Json }
Get-Content logs/curecoin-events.jsonl | ForEach-Object { $_ | ConvertFrom-Json }
```

## Event types (when `CURE_LOG_JSON=1`)

- `genesis_check` — ok, calculated, expected hashes
- `node_started` — data path, wallet, pool version
- `sync_status` — height, peers, rate, synced
- `block_milestone` — height, `hashDisplay` (explorer order)
- `chain_error`, `pool_error`, `sync_stalled`, `hardfork`

## Sync note (checkpoints)

bcoin uses **headers-first sync only up to `lastCheckpoint` height 1**, then **`getblocks`** for the rest of the chain. Block hash at height **1170000** is still checked when that block is reached (`checkpointMap`), but it does not pull 1.17M headers before downloading block 2.

If height stays at **1** for more than ~2 minutes, check JSONL for `poolCheckpoints` / `sync_stalled` or run with `logLevel: 'info'` temporarily.

## Wallet send / raw TX debugging

`POST /wallet/primary/send` returns **`tx`** (full raw hex) in the JSON body. [cli-tools/CureWalletManager.py](cli-tools/CureWalletManager.py) prints and saves it under `cli-tools/logs/tx-<hash>.hex` and `cli-tools/logs/last-send.json`.

Recover a prior send:

```powershell
$wt = (Get-Content -Raw data-cure4\.wallet-admin-token).Trim()
curl "http://127.0.0.1:9913/wallet/primary/tx/<display-txid>?token=$wt"
```

Compare to Curecoin Core `getrawtransaction`:

```powershell
node scripts/parse-tx-hex.js --compare <ourHex> <coreHex>
```

Run node with wire logging (while `curenode.js` is up):

```powershell
$env:CURE_LOG_TX='1'
node curenode.js -d data-cure4
```

Wallet success means signed + mempool/broadcast attempted; network acceptance needs peers to accept the wire format and miners to include the tx.

## Legacy runners

- `curecoin-node.js` — unchanged (no shared genesis module)
- `cure2.js` — reference only; use `curenode.js` instead