#!/usr/bin/env node

/**
 * Curecoin Send Tool
 * Simple and reliable way to send Curecoins using Node.js
 */

const http = require('http');
const https = require('https');

const WALLET_URL = 'http://127.0.0.1:9913';  // Wallet HTTP API
const RPC_URL = 'http://127.0.0.1:9912';     // Node RPC API
const WALLET_ID = 'primary';

function rpc(method, endpoint, data = null, useRpcPort = false) {
  return new Promise((resolve, reject) => {
    const baseUrl = useRpcPort ? RPC_URL : WALLET_URL;
    const url = new URL(endpoint, baseUrl);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Basic ' + Buffer.from('x:x').toString('base64')
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          resolve({ data: json, status: res.statusCode });
        } catch (e) {
          resolve({ data: { error: body }, status: res.statusCode });
        }
      });
    });

    req.on('error', (err) => {
      resolve({ data: { error: err.message }, status: 0 });
    });

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

async function checkBalance() {
  const result = await rpc('GET', `/wallet/${WALLET_ID}/balance`);
  if (result.status === 200) {
    const confirmed = result.data.confirmed || 0;
    const unconfirmed = result.data.unconfirmed || 0;
    const total = confirmed + unconfirmed;
    return { total, confirmed, unconfirmed };
  }
  return { total: 0, confirmed: 0, unconfirmed: 0 };
}

async function sendCoins(toAddress, amountCure) {
  console.log('=== CURECOIN SEND TOOL ===');
  console.log(`Sending ${amountCure} CURE to ${toAddress}`);
  console.log();

  // Check connection
  const info = await rpc('GET', '/');
  if (info.status !== 200) {
    console.log('❌ Cannot connect to wallet server. Is the node running?');
    return false;
  }

  // Check balance
  const balance = await checkBalance();
  console.log('Current Balance:');
  console.log(`  Confirmed:   ${(balance.confirmed / 1000000).toFixed(6)} CURE`);
  console.log(`  Unconfirmed: ${(balance.unconfirmed / 1000000).toFixed(6)} CURE`);
  console.log(`  Total:       ${(balance.total / 1000000).toFixed(6)} CURE`);
  console.log();

  if (balance.total < (amountCure * 1000000)) {
    console.log('❌ Insufficient balance!');
    return false;
  }

  // Convert to satoshis (Curecoin uses 6 decimal places)
  const amountSatoshis = Math.floor(amountCure * 1000000);

  console.log('Sending transaction using wallet API (most reliable method)...');

  const sendData = {
    outputs: [{
      address: toAddress,
      value: amountSatoshis
    }],
    rate: 10000  // Fee rate - very high to ensure acceptance
  };

  console.log(`Using fee rate: ${sendData.rate} sat/byte`);
  const sendResult = await rpc('POST', `/wallet/${WALLET_ID}/send`, sendData);
  if (sendResult.status === 200) {
    const txHash = sendResult.data.hash;
    console.log('✅ Transaction sent successfully!');
    console.log(`   TX Hash: ${txHash}`);
    console.log(`   Explorer: https://chainz.cryptoid.info/cure/tx.dws?${txHash}.htm`);
    return true;
  } else {
    console.log(`❌ Failed to send transaction:`, sendResult.data);
    return false;
  }
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length !== 2) {
    console.log('Usage: node send-curecoin.js <address> <amount>');
    console.log('Example: node send-curecoin.js BLPEZjoL9kFeEDeLcdNVNHY5szi2N2q8gN 0.002');
    process.exit(1);
  }

  const toAddress = args[0];
  const amountStr = args[1];

  // Validate address format
  if (!toAddress.startsWith('B')) {
    console.log("❌ Address must start with 'B' for Curecoin");
    process.exit(1);
  }

  const amount = parseFloat(amountStr);
  if (isNaN(amount) || amount <= 0) {
    console.log('❌ Amount must be a positive number');
    process.exit(1);
  }

  try {
    const success = await sendCoins(toAddress, amount);
    if (success) {
      console.log('\n✅ Send completed successfully!');
    } else {
      console.log('\n❌ Send failed. Check the error messages above.');
      process.exit(1);
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch(console.error);
}