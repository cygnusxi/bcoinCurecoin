'use strict';

const { RELEASE } = require('./version');

const CHAIN_TIP = 1170410;
const TICK_MS = 2000;

function fmtEta(hours, mins) {
  if (hours == null && mins == null)
    return '—';
  return `~${hours}h ${mins}m`;
}

function row(label, value) {
  const l = String(label).slice(0, 18).padEnd(18);
  const v = String(value).slice(0, 42);
  return `| ${l} | ${v.padEnd(42)} |`;
}

/**
 * @param {Object} state - mutable dashboard fields updated by the node runner
 */
function createConsoleDashboard(state) {
  let blocksInTick = 0;
  let enabled = process.env.CURE_PLAIN_LOG !== '1';
  let ticker = null;

  function render() {
    if (!enabled)
      return;

    const height = state.height ?? 0;
    const heightPct = ((height / CHAIN_TIP) * 100).toFixed(2);
    const progress = state.progress != null
      ? (state.progress * 100).toFixed(2) + '%'
      : '—';

    const rate = state.tickRate != null
      ? `${state.tickRate.toFixed(2)} blk/s`
      : '—';

    const lines = [
      '+------------------+------------------------------------------+',
      row('Curecoin curenode', `${RELEASE} · ${state.clock || '—'}`),
      '+------------------+------------------------------------------+',
      row('Height', `${height.toLocaleString()} / ~${CHAIN_TIP.toLocaleString()}`),
      row('Chain progress', `${heightPct}% (bcoin est. ${progress})`),
      row('Tip hash', state.tipHashShort || '—'),
      row('Peers', state.peers != null ? String(state.peers) : '—'),
      row('Mempool', state.mempool != null ? String(state.mempool) : '—'),
      row('Rate', rate),
      row('ETA', state.etaText || '—'),
      row('Synced', state.synced ? 'yes' : 'no'),
      row('Pool sync', state.poolSyncing ? 'yes' : 'no'),
      row('Headers mode', state.poolCheckpoints ? 'yes' : 'no'),
      row('Wallet', state.walletUrl || 'off'),
      row('Web UI', state.webUrl || 'off'),
      row('Data folder', state.dataShort || '—'),
      row('Data path', state.dataPathShort || state.dataPath || '—'),
      row('Data source', state.dataSource || '—'),
      '+------------------+------------------------------------------+'
    ];

    if (state.banner)
      lines.push(`| !! ${state.banner.slice(0, 54).padEnd(54)} !! |`);
    if (state.lastError)
      lines.push(`| err ${state.lastError.slice(0, 54).padEnd(54)} |`);

    lines.push('| JSONL: CURE_LOG_JSON=1  Plain log: CURE_PLAIN_LOG=1        |');

    console.clear();
    process.stdout.write(lines.join('\n') + '\n');
  }

  function onBlock() {
    blocksInTick += 1;
  }

  function stopTicker() {
    if (ticker != null) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  function startTicker(onTick) {
    stopTicker();
    ticker = setInterval(() => {
      state.tickRate = blocksInTick / (TICK_MS / 1000);
      blocksInTick = 0;
      state.clock = new Date().toLocaleTimeString('en-US', { hour12: false });

      if (state.tickRate > 0 && state.height != null) {
        const remaining = CHAIN_TIP - state.height;
        const sec = remaining / state.tickRate;
        const mins = Math.floor(sec / 60);
        state.etaHours = Math.floor(mins / 60);
        state.etaMins = mins % 60;
        state.etaText = fmtEta(state.etaHours, state.etaMins);
      }

      if (typeof onTick === 'function')
        onTick();

      render();
    }, TICK_MS);
    return ticker;
  }

  return {
    render,
    onBlock,
    startTicker,
    stopTicker,
    CHAIN_TIP,
    TICK_MS
  };
}

exports.createConsoleDashboard = createConsoleDashboard;
exports.CHAIN_TIP = CHAIN_TIP;