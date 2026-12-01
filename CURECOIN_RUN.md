# Curecoin node (cure3.js)

Recommended full-node runner: shared genesis/checkpoints, optional JSONL telemetry.

## Run

```powershell
cd bcoinCurecoin
npm install
node cure3.js
```

On startup (interactive terminal), `cure3.js` prompts for a **data folder** (`data`, `data-cure3`, …). Without a TTY it defaults to `data`.

```powershell
node cure3.js --data-dir data-cure3
node cure3.js --pick-data
node cure3.js --help
$env:CURE_DATA_PREFIX='data-cure3'; node cure3.js
$env:CURE_DATA_NO_PICK='1'; node cure3.js
```

The dashboard shows **Data folder**, **Data path**, and **Data source** (cli / env / interactive / default).

By default, `cure3.js` redraws a **fixed status table** every 2 seconds (`console.clear`). For scrolling logs (e.g. piping to a file), use:

```powershell
$env:CURE_PLAIN_LOG='1'; node cure3.js
```

## Environment variables

| Variable | Purpose |
|----------|---------|
| `CURE_GENESIS_ONLY=1` | Validate genesis and exit (no P2P) |
| `CURE_DATA_PREFIX` | Data directory (skips interactive menu). Example: `data-cure3` |
| `CURE_DATA_NO_PICK` | Set `1` to use `data` without interactive menu when `CURE_DATA_PREFIX` is unset |
| CLI `--data-dir` / `-d` | Same as env, e.g. `node cure3.js -d data-cure3` |
| CLI `--pick-data` | Force interactive menu (ignores `CURE_DATA_PREFIX`) |
| `CURE_LOG_JSON=1` | Write machine-readable events to stderr (`CURE_JSON=...`) and `logs/curecoin-events.jsonl` |
| `CURE_LOG_FILE` | Override JSONL path (default `logs/curecoin-events.jsonl`) |
| `CURE_LOG_TX=1` | Log every wallet send + node relay raw hex to `logs/curecoin-tx.jsonl` and `CURE_TX_JSON=` on stderr |
| `CURE_TX_LOG_FILE` | Override TX JSONL path (default `logs/curecoin-tx.jsonl`) |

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

`POST /wallet/primary/send` returns **`tx`** (full raw hex) in the JSON body. [CureWalletManager.py](CureWalletManager.py) prints and saves it under `logs/tx-<hash>.hex` and `logs/last-send.json`.

Recover a prior send:

```powershell
curl -u x:x "http://127.0.0.1:9913/wallet/primary/tx/<display-txid>"
```

Compare to Curecoin Core `getrawtransaction`:

```powershell
node scripts/parse-tx-hex.js --compare <ourHex> <coreHex>
```

Run node with wire logging (while `cure3.js` is up):

```powershell
$env:CURE_LOG_TX='1'
node cure3.js
```

Wallet success means signed + mempool/broadcast attempted; network acceptance needs explorer confirmations.

## Legacy runners

- `curecoin-node.js` — unchanged (no shared genesis module)
- `cure2.js` — reference only; use `cure3.js` instead