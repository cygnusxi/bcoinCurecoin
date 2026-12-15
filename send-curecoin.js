#!/usr/bin/env node

/**
 * Curecoin Send Tool
 * Signs via wallet API, requires node mempool acceptance.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { readWalletAdminToken, appendWalletToken } = require('./lib/curecoin/wallet-admin-token');

const WALLET_URL = 'http://127.0.0.1:9913';
const RPC_URL = 'http://127.0.0.1:9912';
const WALLET_ID = 'primary';
const COIN = 1_000_000;
const SEND_DEBUG_LOG = path.join(__dirname, 'logs', 'send-debug.jsonl');

function resolveDataPrefix() {
  for (let i = 0; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if ((arg === '-d' || arg === '--data-dir') && process.argv[i + 1])
      return path.resolve(process.argv[i + 1]);
    if (arg.startsWith('--data-dir='))
      return path.resolve(arg.slice('--data-dir='.length));
  }
  if (process.env.CURE_DATA_PREFIX)
    return path.resolve(process.env.CURE_DATA_PREFIX);
  return path.resolve('data-cure4');
}

const walletAdminToken = readWalletAdminToken(resolveDataPrefix());

function debugSend(event, data) {
  if (process.env.CURE_DEBUG_SEND !== '1')
    return;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    event,
    ...data
  });
  try {
    fs.mkdirSync(path.dirname(SEND_DEBUG_LOG), { recursive: true });
    fs.appendFileSync(SEND_DEBUG_LOG, line + '\n');
  } catch (e) {
    // ignore
  }
}

function rpc(method, endpoint, data = null, useRpcPort = false) {
  return new Promise((resolve) => {
    const baseUrl = useRpcPort ? RPC_URL : WALLET_URL;
    let reqPath = endpoint;
    if (!useRpcPort && walletAdminToken)
      reqPath = appendWalletToken(reqPath, walletAdminToken);
    const url = new URL(reqPath, baseUrl);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          resolve({ data: json, status: res.statusCode, raw: body });
        } catch (e) {
          resolve({ data: { error: body }, status: res.statusCode, raw: body });
        }
      });
    });

    req.on('error', (err) => {
      resolve({ data: { error: err.message }, status: 0 });
    });

    if (data)
      req.write(JSON.stringify(data));
    req.end();
  });
}

async function checkBalance() {
  const result = await rpc('GET', `/wallet/${WALLET_ID}/balance`);
  if (result.status === 200) {
    const confirmed = result.data.confirmed || 0;
    const unconfirmed = result.data.unconfirmed || 0;
    return { total: confirmed + unconfirmed, confirmed, unconfirmed };
  }
  return { total: 0, confirmed: 0, unconfirmed: 0 };
}

async function getMempoolState() {
  const info = await rpc('GET', '/', null, true);
  const list = await rpc('GET', '/mempool', null, true);
  return {
    ok: info.status === 200,
    txCount: info.status === 200 ? (info.data.mempool?.tx ?? 0) : -1,
    hashes: list.status === 200 && Array.isArray(list.data) ? list.data : []
  };
}

async function getUnconfirmedCount() {
  const res = await rpc('GET', `/wallet/${WALLET_ID}/tx/unconfirmed`);
  return res.status === 200 && Array.isArray(res.data) ? res.data.length : 0;
}

async function sendCoins(toAddress, amountCure, opts) {
  console.log('=== CURECOIN SEND TOOL ===');
  console.log(`Sending ${amountCure} CURE to ${toAddress}`);
  console.log();

  const walletInfo = await rpc('GET', '/');
  if (walletInfo.status !== 200) {
    console.log('❌ Cannot connect to wallet (port 9913). Is curenode running?');
    return false;
  }

  const nodeInfo = await rpc('GET', '/', null, true);
  if (nodeInfo.status !== 200) {
    console.log('❌ Cannot connect to node RPC (port 9912).');
    return false;
  }

  const balance = await checkBalance();
  const pending = await getUnconfirmedCount();
  const mp = await getMempoolState();

  console.log('Current Balance:');
  console.log(`  Confirmed:   ${(balance.confirmed / COIN).toFixed(6)} CURE`);
  console.log(`  Unconfirmed: ${(balance.unconfirmed / COIN).toFixed(6)} CURE`);
  console.log(`  Total:       ${(balance.total / COIN).toFixed(6)} CURE`);
  console.log(`  Pending wallet txs: ${pending}  |  Node mempool: ${mp.txCount}`);
  if (mp.hashes.length > 0)
    console.log(`  Mempool: ${mp.hashes.map((h) => h.slice(0, 12) + '…').join(', ')}`);
  console.log();

  if (!opts.allowChain && (pending > 0 || mp.txCount > 0)) {
    console.log('❌ You already have unconfirmed / mempool transactions.');
    console.log('   Another send builds a chain that is harder to get mined and');
    console.log('   will not show on Chainz until a block includes the root tx.');
    if (pending === 0 && mp.txCount > 0) {
      console.log('   Wallet is clear but mempool is stale. Run:');
      console.log('   node scripts/reset-pending-chain.js --mempool-only');
    } else {
      console.log('   Run: node scripts/reset-pending-chain.js');
    }
    console.log('   (Restart curenode once if POST /mempool/reset returns 404.)');
    console.log('   Or use --allow-chain to override.');
    debugSend('blocked_chained_send', { pending, mempool: mp.txCount });
    return false;
  }

  const amountSatoshis = Math.floor(amountCure * COIN);
  if (balance.confirmed < amountSatoshis && !opts.allowChain) {
    console.log('❌ Not enough confirmed balance for a clean send (use confirmed only).');
    return false;
  }
  if (balance.total < amountSatoshis) {
    console.log('❌ Insufficient balance!');
    return false;
  }

  const sendData = {
    outputs: [{ address: toAddress, value: amountSatoshis }],
    rate: opts.rate
  };

  console.log('POST /wallet/primary/send ...');
  console.log(`  Fee rate: ${sendData.rate} sat/byte`);
  const sendResult = await rpc('POST', `/wallet/${WALLET_ID}/send`, sendData);

  if (sendResult.status !== 200) {
    console.log('❌ Wallet send failed:', sendResult.data);
    debugSend('wallet_send_fail', { status: sendResult.status, body: sendResult.data });
    return false;
  }

  const txHash = sendResult.data.hash;
  const mpAfter = await getMempoolState();
  const inMempool = mpAfter.hashes.includes(txHash);

  debugSend('send_complete', { txHash, inMempool, mempoolCount: mpAfter.txCount });

  if (!inMempool) {
    console.log('❌ Tx signed in wallet but NOT in node mempool:', txHash);
    console.log('   Enable CURE_LOG_TX=1 on curenode, or CURE_DEBUG_SEND=1 for logs/send-debug.jsonl.');
    return false;
  }

  console.log('✅ Accepted into node mempool');
  console.log(`   TX Hash: ${txHash}`);
  console.log(`   Mempool size: ${mpAfter.txCount}`);
  if (mpAfter.txCount > 1) {
    console.log('   Root (watch on Chainz):', mpAfter.hashes[0]);
    console.log('   Tip (latest send):   ', mpAfter.hashes[mpAfter.hashes.length - 1]);
  }
  console.log(`   Explorer: https://chainz.cryptoid.info/cure/tx.dws?${txHash}.htm`);
  console.log('   (Explorer updates only after a block confirms the tx.)');
  return true;
}

function parseArgs(argv) {
  const opts = { allowChain: false, rate: 5000 };
  const positional = [];
  for (const a of argv) {
    if (a === '--allow-chain')
      opts.allowChain = true;
    else if (a.startsWith('--rate='))
      opts.rate = parseInt(a.split('=')[1], 10);
    else
      positional.push(a);
  }
  return { opts, positional };
}

async function main() {
  const { opts, positional } = parseArgs(process.argv.slice(2));

  if (positional.length !== 2) {
    console.log('Usage: node send-curecoin.js [--allow-chain] [--rate=5000] <address> <amount>');
    console.log('Reset pending: node scripts/reset-pending-chain.js');
    process.exit(1);
  }

  const [toAddress, amountStr] = positional;
  if (!toAddress.startsWith('B')) {
    console.log("❌ Address must start with 'B' for Curecoin");
    process.exit(1);
  }

  const amount = parseFloat(amountStr);
  if (isNaN(amount) || amount <= 0) {
    console.log('❌ Amount must be a positive number');
    process.exit(1);
  }

  const success = await sendCoins(toAddress, amount, opts);
  process.exit(success ? 0 : 1);
}

if (require.main === module)
  main().catch((e) => { console.error(e); process.exit(1); });