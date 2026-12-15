#!/usr/bin/env node
'use strict';

/**
 * Abandon wallet-unconfirmed txs and clear node mempool without restarting.
 *
 * Usage: node scripts/reset-pending-chain.js [--dry-run] [--mempool-only]
 */

const http = require('http');
const path = require('path');
const { readWalletAdminToken, appendWalletToken } = require('../lib/curecoin/wallet-admin-token');

const WALLET = 'http://127.0.0.1:9913';
const NODE = 'http://127.0.0.1:9912';

function resolveDataPrefix() {
  if (process.env.CURE_DATA_PREFIX)
    return path.resolve(process.env.CURE_DATA_PREFIX);
  return path.resolve('data-cure4');
}

const walletAdminToken = readWalletAdminToken(resolveDataPrefix());

function request(method, base, reqPath, body) {
  return new Promise((resolve, reject) => {
    const isWallet = base === WALLET;
    const withToken = isWallet && walletAdminToken
      ? appendWalletToken(reqPath, walletAdminToken)
      : reqPath;
    const url = new URL(withToken, base);
    const req = http.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: { 'Content-Type': 'application/json' }
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: data ? JSON.parse(data) : null });
        } catch (e) {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', reject);
    if (body)
      req.write(JSON.stringify(body));
    req.end();
  });
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const mempoolOnly = process.argv.includes('--mempool-only');

  const nodeInfo = await request('GET', NODE, '/');
  const mempool = await request('GET', NODE, '/mempool');

  if (nodeInfo.status !== 200) {
    console.error('Node not reachable on', NODE);
    process.exit(1);
  }

  const mempoolHashes = Array.isArray(mempool.data) ? mempool.data : [];
  console.log('Chain height:', nodeInfo.data.chain.height);
  console.log('Mempool txs:', mempoolHashes.length);
  for (const h of mempoolHashes)
    console.log('  ', h);

  if (!mempoolOnly) {
    const pending = await request('GET', WALLET, '/wallet/primary/tx/unconfirmed');
    let list = Array.isArray(pending.data) ? pending.data : [];
    list = list.slice().sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
    console.log('Wallet unconfirmed:', list.length);

    for (const item of list) {
      console.log(`  ${item.hash} conf=${item.confirmations}`);
      if (dryRun)
        continue;
      const del = await request('DELETE', WALLET, `/wallet/primary/tx/${item.hash}`);
      console.log(`    abandon -> HTTP ${del.status}`);
    }
  }

  if (dryRun)
    return;

  if (mempoolHashes.length > 0) {
    console.log('\nClearing node mempool via POST /mempool/reset ...');
    const reset = await request('POST', NODE, '/mempool/reset', {});
    if (reset.status === 200)
      console.log(`  removed ${reset.data.removed} txs, remaining ${reset.data.remaining ?? 0}`);
    else
      console.log('  reset failed:', reset.status, reset.data);
  }

  const after = await request('GET', NODE, '/');
  console.log('Done. Mempool tx count:', after.data?.mempool?.tx ?? '?');
  console.log('Next: node send-curecoin.js <address> <amount>');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});