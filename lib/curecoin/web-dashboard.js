'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

const { RELEASE } = require('./version');

const COIN = 1_000_000;
const { appendWalletToken } = require('./wallet-admin-token');

function requestJson(baseUrl, method, reqPath, payload, timeoutMs, walletAdminToken) {
  return new Promise((resolve) => {
    let parsed;
    try {
      parsed = new URL(reqPath, baseUrl);
    } catch (err) {
      resolve({ body: { error: err.message }, status: 0 });
      return;
    }

    const pathWithQuery = walletAdminToken
      ? appendWalletToken(reqPath, walletAdminToken)
      : reqPath;
    const bodyStr = payload != null ? JSON.stringify(payload) : null;
    const headers = {};
    if (bodyStr != null) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(bodyStr);
    }

    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: (() => {
          const u = new URL(pathWithQuery, baseUrl);
          return u.pathname + u.search;
        })(),
        method,
        headers,
        timeout: timeoutMs
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let body;
          try {
            body = JSON.parse(raw);
          } catch (_) {
            body = { error: raw || res.statusMessage };
          }
          resolve({ body, status: res.statusCode || 0 });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Request timed out'));
    });

    req.on('error', (err) => {
      const msg = err.code === 'ECONNREFUSED'
        ? `Cannot connect to ${baseUrl}`
        : err.message;
      resolve({ body: { error: msg }, status: 0 });
    });

    if (bodyStr != null)
      req.write(bodyStr);
    req.end();
  });
}

function readJsonBody(req, limitBytes = 64 * 1024) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= limitBytes)
        chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (_) {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(payload);
}

function startWebDashboard(options = {}) {
  const walletUrl = options.walletUrl || process.env.CURE_WALLET_URL || 'http://127.0.0.1:9913';
  const nodeUrl = options.nodeUrl || process.env.CURE_NODE_URL || 'http://127.0.0.1:9912';
  const walletId = options.walletId || process.env.CURE_WALLET_ID || 'primary';
  const defaultRate = parseInt(process.env.CURE_DEFAULT_FEE_RATE || '5000', 10);
  const host = options.host || process.env.CURE_DASHBOARD_HOST || '127.0.0.1';
  const port = options.port || parseInt(process.env.CURE_DASHBOARD_PORT || '5050', 10);
  const uiDir = options.uiDir || path.resolve(__dirname, '../../dashboard');
  const onLog = typeof options.onLog === 'function' ? options.onLog : () => {};
  const walletAdminToken = options.walletAdminToken
    || process.env.CURE_WALLET_ADMIN_TOKEN
    || null;

  const walletReq = (method, p, data) =>
    requestJson(
      walletUrl,
      method,
      p,
      data,
      method === 'POST' ? 60000 : 10000,
      walletAdminToken
    );
  const nodeReq = (method, p) =>
    requestJson(nodeUrl, method, p, null, 10000);

  async function mempoolState() {
    const [info, list] = await Promise.all([
      nodeReq('GET', '/'),
      nodeReq('GET', '/mempool')
    ]);
    const hashes = list.status === 200 && Array.isArray(list.body) ? list.body : [];
    const txCount = info.status === 200 && info.body && typeof info.body === 'object'
      ? ((info.body.mempool || {}).tx || 0)
      : -1;
    return { ok: info.status === 200, tx_count: txCount, hashes };
  }

  async function unconfirmedWalletCount() {
    const res = await walletReq('GET', `/wallet/${walletId}/tx/unconfirmed`);
    return res.status === 200 && Array.isArray(res.body) ? res.body.length : 0;
  }

  function sendBlockers(pending, mp, confirmed, walletStatus, nodeStatus) {
    const blockers = [];
    if (walletStatus !== 200)
      blockers.push('Wallet HTTP offline (9913)');
    if (nodeStatus !== 200)
      blockers.push('Node HTTP offline (9912)');
    if (pending > 0)
      blockers.push(`${pending} pending wallet transaction(s)`);
    if ((mp.tx_count || 0) > 0)
      blockers.push(`Node mempool has ${mp.tx_count} tx(s)`);
    if (confirmed <= 0)
      blockers.push('No confirmed balance');
    return blockers;
  }

  async function buildStatus() {
    const [walletRoot, balance, account, nodeRoot, mp, pending, history] = await Promise.all([
      walletReq('GET', '/'),
      walletReq('GET', `/wallet/${walletId}/balance`),
      walletReq('GET', `/wallet/${walletId}/account/default`),
      nodeReq('GET', '/'),
      mempoolState(),
      unconfirmedWalletCount(),
      walletReq('GET', `/wallet/${walletId}/tx/history?limit=15`)
    ]);

    const confirmed = balance.status === 200 && balance.body
      ? parseInt(balance.body.confirmed || 0, 10)
      : 0;
    const unconfirmed = balance.status === 200 && balance.body
      ? parseInt(balance.body.unconfirmed || 0, 10)
      : 0;

    const receiveAddress = account.status === 200 && account.body
      ? (account.body.receiveAddress || null)
      : null;

    const blockHeight = nodeRoot.status === 200 && nodeRoot.body && nodeRoot.body.chain
      ? nodeRoot.body.chain.height
      : null;

    const canSendClean = (
      walletRoot.status === 200 &&
      nodeRoot.status === 200 &&
      pending === 0 &&
      mp.tx_count === 0 &&
      confirmed > 0
    );

    return {
      release: RELEASE,
      wallet_online: walletRoot.status === 200,
      node_online: nodeRoot.status === 200,
      wallet_version: walletRoot.body ? (walletRoot.body.version || null) : null,
      receive_address: receiveAddress,
      balance: {
        confirmed,
        unconfirmed,
        total: confirmed + unconfirmed,
        confirmed_cure: confirmed / COIN,
        unconfirmed_cure: unconfirmed / COIN,
        total_cure: (confirmed + unconfirmed) / COIN
      },
      pending_wallet_txs: pending,
      mempool: mp,
      chain_height: blockHeight,
      can_send_clean: canSendClean,
      send_blockers: sendBlockers(pending, mp, confirmed, walletRoot.status, nodeRoot.status),
      history: Array.isArray(history.body) ? history.body : []
    };
  }

  async function handleSend(req, res) {
    const payload = await readJsonBody(req);
    const address = String(payload.address || '').trim();
    const amountCure = Number(payload.amount);
    const rate = parseInt(payload.rate || defaultRate, 10);
    const allowChain = Boolean(payload.allow_chain);

    if (!address.startsWith('B'))
      return sendJson(res, 400, { ok: false, error: "Address must start with 'B'" });

    if (!Number.isFinite(amountCure) || amountCure <= 0)
      return sendJson(res, 400, { ok: false, error: 'Amount must be positive' });

    if (!Number.isFinite(rate) || rate <= 0)
      return sendJson(res, 400, { ok: false, error: 'Fee rate must be positive' });

    const [walletPing, nodePing] = await Promise.all([
      walletReq('GET', '/'),
      nodeReq('GET', '/')
    ]);

    if (walletPing.status !== 200)
      return sendJson(res, 503, { ok: false, error: 'Wallet offline' });
    if (nodePing.status !== 200)
      return sendJson(res, 503, { ok: false, error: 'Node HTTP offline' });

    const balance = await walletReq('GET', `/wallet/${walletId}/balance`);
    if (balance.status !== 200 || !balance.body)
      return sendJson(res, 502, { ok: false, error: 'Could not read balance' });

    const confirmed = parseInt(balance.body.confirmed || 0, 10);
    const unconfirmed = parseInt(balance.body.unconfirmed || 0, 10);
    const total = confirmed + unconfirmed;
    const amountSats = Math.round(amountCure * COIN);
    const [pending, mp] = await Promise.all([unconfirmedWalletCount(), mempoolState()]);

    if (!allowChain && (pending > 0 || (mp.tx_count || 0) > 0)) {
      return sendJson(res, 409, {
        ok: false,
        error: 'Send blocked: clear pending/mempool first (or enable allow chain)',
        pending_wallet_txs: pending,
        mempool_tx_count: mp.tx_count,
        hint: 'node scripts/reset-pending-chain.js'
      });
    }

    if (!allowChain && confirmed < amountSats) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Not enough confirmed balance for a clean send',
        confirmed_cure: confirmed / COIN
      });
    }

    if (total < amountSats)
      return sendJson(res, 400, { ok: false, error: 'Insufficient total balance' });

    const sendRes = await walletReq('POST', `/wallet/${walletId}/send`, {
      outputs: [{ address, value: amountSats }],
      rate
    });

    if (sendRes.status !== 200)
      return sendJson(res, 502, { ok: false, error: 'Wallet send failed', details: sendRes.body });

    const txHash = sendRes.body && sendRes.body.hash;
    if (!txHash)
      return sendJson(res, 502, { ok: false, error: 'No tx hash in response', details: sendRes.body });

    const explorer = `https://chainz.cryptoid.info/cure/tx.dws?${txHash}.htm`;
    const mpAfter = await mempoolState();
    const inMempool = mpAfter.hashes.includes(txHash);

    if (!inMempool) {
      return sendJson(res, 502, {
        ok: false,
        error: 'Signed but not in node mempool',
        tx_hash: txHash,
        explorer
      });
    }

    return sendJson(res, 200, {
      ok: true,
      tx_hash: txHash,
      mempool_count: mpAfter.tx_count,
      explorer,
      amount_cure: amountCure,
      address,
      rate
    });
  }

  function serveFile(res, filePath, contentType) {
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(data);
    });
  }

  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, `http://${host}:${port}`).pathname;

    try {
      if (req.method === 'GET' && pathname === '/') {
        return serveFile(res, path.join(uiDir, 'index.html'), 'text/html; charset=utf-8');
      }
      if (req.method === 'GET' && (pathname === '/static/curelogo.png' || pathname === '/curelogo.png')) {
        return serveFile(res, path.join(uiDir, 'curelogo.png'), 'image/png');
      }
      if (req.method === 'GET' && pathname === '/api/status') {
        return sendJson(res, 200, await buildStatus());
      }
      if (req.method === 'POST' && pathname === '/api/send') {
        return await handleSend(req, res);
      }
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err.message });
    }
  });

  server.on('error', (err) => {
    onLog(`Web dashboard error (${host}:${port}): ${err.message}`);
  });

  server.listen(port, host, () => {
    onLog(`Web dashboard listening at http://${host}:${port}`);
  });

  return { server, url: `http://${host}:${port}` };
}

module.exports = { startWebDashboard };