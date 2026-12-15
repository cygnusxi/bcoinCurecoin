# bcoin Curecoin

**Release: alpha 0.1.0**

Curecoin **mainnet** full node and wallet, ported from [bcoin](https://github.com/bcoin-org/bcoin). Protocol changes include `nTime` handling, `strTxComment`, and network ports **9911** (P2P) / **9912** (node HTTP) / **9913** (wallet HTTP).

## Quick start

Tested on **Node.js v24.12.0**.

```bash
git clone https://github.com/cygnusxi/bcoinCurecoin.git
cd bcoinCurecoin
npm install
npm start
```

`npm start` runs [`curenode.js`](curenode.js). On first launch in a terminal, you will be prompted for a **data directory** (for example `data-cure4`). To pick a folder non-interactively:

```bash
node curenode.js -d data-cure4
```

### Web dashboard

With the node running, open **[http://127.0.0.1:5050](http://127.0.0.1:5050)** (built-in UI started by `curenode.js`). An optional legacy Flask UI lives in [`cure-dashboard/`](cure-dashboard/app.py) on the same port if run separately.

### Alpha / testnet disclaimer

This software is **alpha** quality. Treat the Curecoin network and this node as **experimental**: use **small amounts only**, keep backups of your wallet datadir, and assume bugs may cause loss of funds or failed relay. You are solely responsible for securing your keys and data.

## Documentation

| Document | Contents |
|----------|----------|
| [CURECOIN_RUN.md](CURECOIN_RUN.md) | Running the node, sends, scripts, environment variables |
| [CURECOIN_MODIFICATIONS.md](CURECOIN_MODIFICATIONS.md) | Protocol and implementation notes |
| [docs/archive/README.md](docs/archive/README.md) | Older integration guides |

## Upstream bcoin

This project inherits bcoin's MIT license and substantial codebase from bcoin-org/bcoin. General bcoin library documentation still applies to shared APIs; see [docs/](docs/README.md) and https://bcoin.io/docs/ for upstream references.

## License

MIT License. See [LICENSE](LICENSE).

- Copyright (c) 2014-2015, Fedor Indutny (bcoin).
- Copyright (c) 2014-2017, Christopher Jeffrey (bcoin).
- Copyright (c) 2025-2026, Curecoin bcoin port contributors ([bcoinCurecoin](https://github.com/cygnusxi/bcoinCurecoin)).