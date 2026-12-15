'use strict';

const crypto = require('crypto');
const path = require('path');
const bcoin = require('./lib/bcoin');
const Network = bcoin.Network;
const walletPlugin = require('./lib/wallet/plugin');
const { applyGenesisToNetwork } = require('./lib/curecoin/genesis');
const { applyExtraCheckpoints } = require('./lib/curecoin/checkpoints');
const { createTelemetry } = require('./lib/curecoin/telemetry');
const { createConsoleDashboard, CHAIN_TIP } = require('./lib/curecoin/console-dashboard');
const { resolveDataPrefix, shortenPath } = require('./lib/curecoin/data-prefix');
const { startWebDashboard } = require('./lib/curecoin/web-dashboard');
const { writeWalletAdminToken } = require('./lib/curecoin/wallet-admin-token');
const { RELEASE, USER_AGENT } = require('./lib/curecoin/version');

const telemetry = createTelemetry({ script: 'curenode' });
const plainLog = process.env.CURE_PLAIN_LOG === '1';

const cure = Network.get('curecoin');
applyExtraCheckpoints(cure);
const { ok: genesisOk } = applyGenesisToNetwork(cure, { telemetry });

if (process.env.CURE_GENESIS_ONLY === '1')
  process.exit(genesisOk ? 0 : 1);

let dataPrefix;
let dataName;
let dataSource;

(async () => {
  const resolved = await resolveDataPrefix({ repoRoot: __dirname });
  dataPrefix = resolved.dataPrefix;
  dataName = resolved.dataName;
  dataSource = resolved.source;

  if (plainLog) {
    console.log(`Data directory: ${dataPrefix} (${dataSource})`);
  }

  await startNode();
})().catch((e) => {
  console.error('Bootstrap failed:', e.message);
  process.exit(1);
});

async function startNode() {
const walletAdminToken = crypto.randomBytes(32).toString('hex');
writeWalletAdminToken(dataPrefix, walletAdminToken);

let webDash = null;
let nodeOpened = false;
let shuttingDown = false;

const node = new bcoin.FullNode({
  network: 'curecoin',
  db: 'leveldb',
  prefix: dataPrefix,
  argv: true,
  indexTX: true,
  indexAddress: true,
  cors: false,
  walletCors: false,
  memory: false,
  workers: true,
  workerSize: 8,
  logLevel: 'error',
  checkpoints: true,
  version: 60009,
  agent: USER_AGENT,
  services: 1,
  bip37: false,
  maxOutbound: 16,
  maxInbound: 32,
  cacheSize: 100,
  nodes: [
    '138.197.211.36:9911',
    '62.171.183.244:9911',
    '160.32.81.244:9911',
    '195.240.83.199',
    '75.49.198.211'
  ],
  plugins: [walletPlugin],
  loader: require,
  wallet: true,
  walletWalletAuth: true,
  walletAdminToken: walletAdminToken,
  walletHttpPort: 9913,
  witness: false
});

function hashDisplay(entry) {
  if (typeof entry.rhash === 'function')
    return entry.rhash();
  return entry.hash.reverse().toString('hex');
}

function logPoolError(err) {
  const message = err && err.message ? err.message : String(err);
  if (plainLog) {
    console.error('Pool error:', message);
    if (err && err.stack)
      console.error(err.stack);
  }
  telemetry.emit({
    event: 'pool_error',
    message,
    stack: err && err.stack ? err.stack.split('\n').slice(0, 5).join('\n') : undefined
  });
}

  const dashState = {
    height: 0,
    progress: 0,
    tipHashShort: '—',
    peers: 0,
    mempool: 0,
    synced: false,
    poolSyncing: false,
    poolCheckpoints: false,
    walletUrl: null,
    webUrl: null,
    dataShort: dataName,
    dataPath: dataPrefix,
    dataPathShort: shortenPath(dataPrefix),
    dataSource: dataSource,
    banner: null,
    lastError: null,
    etaText: '—'
  };

  const dashboard = createConsoleDashboard(dashState);

  async function shutdown(signal) {
    if (shuttingDown) {
      process.exit(signal === 'SIGINT' ? 130 : 143);
      return;
    }
    shuttingDown = true;

    telemetry.emit({ event: 'shutdown', signal: signal || 'unknown' });
    dashboard.stopTicker();

    if (plainLog) {
      console.log(`\nShutting down (${signal || 'exit'})…`);
    } else {
      console.clear();
      process.stdout.write(`Shutting down (${signal || 'exit'})…\n`);
    }

    if (webDash && webDash.server) {
      await new Promise((resolve) => {
        webDash.server.close(() => resolve());
      });
    }

    if (nodeOpened) {
      try {
        await node.close();
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        if (plainLog)
          console.error('Node close error:', msg);
        telemetry.emit({ event: 'shutdown_error', message: msg });
      }
    }

    const code = signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : 0;
    process.exit(code);
  }

  process.once('SIGINT', () => {
    shutdown('SIGINT').catch((err) => {
      console.error('Shutdown failed:', err.message);
      process.exit(1);
    });
  });

  process.once('SIGTERM', () => {
    shutdown('SIGTERM').catch((err) => {
      console.error('Shutdown failed:', err.message);
      process.exit(1);
    });
  });

  try {
    const fs = require('fs');
    const dataPath = path.resolve(dataPrefix, 'curecoin');
    const blocksPath = path.resolve(dataPath, 'blocks');
    if (!fs.existsSync(blocksPath))
      fs.mkdirSync(blocksPath, { recursive: true });

    await node.open();
    nodeOpened = true;
    await node.connect();
    await node.startSync();

    if (process.env.CURE_NO_WEB !== '1') {
      webDash = startWebDashboard({
        uiDir: path.join(__dirname, 'dashboard'),
        walletAdminToken,
        onLog: (msg) => {
          if (plainLog)
            console.log(msg);
          telemetry.emit({ event: 'web_dashboard', message: msg });
        }
      });
      dashState.webUrl = webDash.url;
    }

    const walletEnabled = node.has('walletdb');
    dashState.walletUrl = walletEnabled ? 'http://localhost:9913' : null;

    telemetry.emit({
      event: 'node_started',
      release: RELEASE,
      dataPrefix,
      walletEnabled,
      walletUrl: dashState.walletUrl,
      webUrl: dashState.webUrl,
      poolVersion: node.pool ? node.pool.options.version : null
    });

    let lastPeerCount = 0;
    let lastHeightTimestamp = Date.now();
    let lastStatusHeight = 0;
    let telemetryBlocks = 0;

    node.chain.on('connect', (entry) => {
      dashboard.onBlock();
      telemetryBlocks++;

      const display = hashDisplay(entry);
      dashState.height = entry.height;
      dashState.tipHashShort = `${display.slice(0, 16)}…`;
      dashState.progress = node.chain.getProgress();
      lastHeightTimestamp = Date.now();

      const isMilestone =
        entry.height % 50 === 0 ||
        entry.height < 10 ||
        entry.height === 257322;

      if (isMilestone) {
        telemetry.emit({
          event: 'block_milestone',
          height: entry.height,
          hashDisplay: display,
          progress: dashState.progress
        });
      }

      if (entry.height === 257322) {
        dashState.banner = 'Hardfork block 257322 PoW → PoS';
        telemetry.emit({ event: 'hardfork', height: 257322 });
      }
    });

    node.chain.on('error', (err) => {
      if (err.message.includes('duplicate'))
        return;

      dashState.lastError = err.message;

      const critical =
        err.message.includes('bad-cb-amount') ||
        err.message.includes('bad-txns') ||
        err.message.includes('bad-blk');

      telemetry.emit({
        event: 'chain_error',
        message: err.message,
        critical
      });
    });

    const originalWarn = node.logger.warning.bind(node.logger);
    node.logger.warning = function(...args) {
      const msg = args.join(' ');
      if (msg.includes('duplicate') ||
          msg.includes('Verification failure: duplicate') ||
          msg.includes('at Chain._add') ||
          msg.includes('at Chain.add') ||
          msg.includes('at async')) {
        return;
      }
      originalWarn(...args);
    };

    node.on('peer connect', () => {
      const currentPeers = node.pool.peers.size();
      if (currentPeers !== lastPeerCount) {
        lastPeerCount = currentPeers;
        dashState.peers = currentPeers;
        telemetry.emit({ event: 'peer_count', peers: currentPeers });
      }
    });

    node.pool.on('peer close', () => {
      dashState.peers = node.pool.peers.size();
    });

    node.pool.on('error', logPoolError);

    dashboard.startTicker(() => {
      const height = node.chain.height;
      const now = Date.now();
      const synced = node.chain.synced;

      dashState.height = height;
      dashState.progress = node.chain.getProgress();
      dashState.peers = node.pool.peers.size();
      dashState.mempool = node.mempool.map.size;
      dashState.synced = synced;
      dashState.poolSyncing = node.pool.syncing;
      dashState.poolCheckpoints = node.pool.checkpoints;

      const rate = dashState.tickRate || 0;
      let etaHours = null;
      let etaMins = null;
      if (rate > 0 && height < CHAIN_TIP) {
        const mins = Math.floor((CHAIN_TIP - height) / (rate * 60));
        etaHours = Math.floor(mins / 60);
        etaMins = mins % 60;
      }

      telemetry.emit({
        event: 'sync_status',
        height,
        progress: dashState.progress,
        peers: dashState.peers,
        mempool: dashState.mempool,
        synced,
        rate,
        etaHours,
        etaMins,
        poolCheckpoints: node.pool.checkpoints,
        poolSyncing: node.pool.syncing
      });

      if (telemetryBlocks > 0) {
        telemetryBlocks = 0;
      }

      if (!synced && height === lastStatusHeight) {
        const stallMs = now - lastHeightTimestamp;
        if (stallMs >= 120000) {
          dashState.banner = `Stalled ${height} — forcing resync`;
          let loader = node.pool.peers.load;
          const loaderHost = loader ? loader.hostname() : 'none';
          const blockQueue = node.pool.blockMap ? node.pool.blockMap.size : 0;
          const orphanCount = node.chain.orphanMap ? node.chain.orphanMap.size : 0;

          telemetry.emit({
            event: 'sync_stalled',
            height,
            stallMs,
            loaderHost,
            blockQueue,
            orphanCount
          });

          if (!loader) {
            for (let peer = node.pool.peers.head(); peer; peer = peer.next) {
              if (peer.outbound && !peer.destroyed) {
                if (typeof node.pool.setLoader === 'function')
                  node.pool.setLoader(peer);
                loader = peer;
                break;
              }
            }
            if (!loader && typeof node.pool.addLoader === 'function')
              node.pool.addLoader();
          }

          if (node.pool && typeof node.pool.fillOutbound === 'function')
            node.pool.fillOutbound();
          if (node.pool && typeof node.pool.forceSync === 'function')
            node.pool.forceSync();
          lastHeightTimestamp = now;
        }
      } else if (height !== lastStatusHeight) {
        lastStatusHeight = height;
        lastHeightTimestamp = now;
        if (dashState.banner && dashState.banner.startsWith('Stalled'))
          dashState.banner = null;
      }
    });

  } catch (e) {
    if (plainLog)
      console.error('Startup error:', e.stack);
    dashState.lastError = e.message;
    dashboard.render();
    telemetry.emit({
      event: 'startup_error',
      message: e.message,
      stack: e.stack
    });
  }

  process.on('unhandledRejection', (reason) => {
    const message = reason && reason.message ? reason.message : String(reason);
    dashState.lastError = message;
    if (plainLog) {
      console.error('Unhandled Rejection:', message);
      if (reason && reason.stack)
        console.error(reason.stack);
    }
    telemetry.emit({ event: 'unhandled_rejection', message });
  });

  process.on('uncaughtException', (error) => {
    dashState.lastError = error.message;
    if (plainLog) {
      console.error('Uncaught Exception:', error);
      if (error.stack)
        console.error(error.stack);
    }
    telemetry.emit({ event: 'uncaught_exception', message: error.message });
  });
}