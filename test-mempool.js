#!/usr/bin/env node

/**
 * Test mempool addition directly
 */

const http = require('http');
const https = require('https');

const NODE_URL = 'http://127.0.0.1:9912';

function rpc(baseUrl, method, endpoint, data = null) {
  return new Promise((resolve, reject) => {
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

async function testMempool() {
  console.log('=== MEMPOOL TEST ===\n');

  // Create a simple transaction using the wallet
  const WALLET_URL = 'http://127.0.0.1:9913';

  const txData = {
    outputs: [{
      address: 'BLPEZjoL9kFeEDeLcdNVNHY5szi2N2q8gN',
      value: 10000
    }],
    rate: 10000
  };

  console.log('Creating transaction...');
  const createResult = await rpc(WALLET_URL, 'POST', '/wallet/primary/create', txData);
  if (createResult.status !== 200) {
    console.log('❌ Create failed:', createResult.data);
    return;
  }

  const txHex = createResult.data.hex;
  console.log('✅ Transaction created');

  // Sign it
  console.log('Signing transaction...');
  const signResult = await rpc(WALLET_URL, 'POST', '/wallet/primary/sign', { tx: txHex });
  if (signResult.status !== 200) {
    console.log('❌ Sign failed:', signResult.data);
    return;
  }

  const signedTxHex = signResult.data.hex;
  console.log('✅ Transaction signed');

  // Try to send it via RPC sendrawtransaction
  console.log('Testing sendrawtransaction RPC...');
  const rpcResult = await rpc(NODE_URL, 'POST', '/', {
    method: 'sendrawtransaction',
    params: [signedTxHex]
  });

  if (rpcResult.status === 200) {
    console.log('✅ sendrawtransaction succeeded');
    console.log('Response:', rpcResult.data.result);
  } else {
    console.log('❌ sendrawtransaction failed:', rpcResult.data);
  }

  // Check mempool multiple times with longer waits
  console.log('Checking mempool...');
  for (let i = 0; i < 10; i++) {
    const mempoolResult = await rpc(NODE_URL, 'POST', '/', {
      method: 'getrawmempool',
      params: []
    });

    if (mempoolResult.status === 200) {
      const txs = mempoolResult.data.result || [];
      console.log(`Mempool check ${i+1}: ${txs.length} transactions`);
      if (txs.length > 0) {
        console.log('Transaction hashes:', txs.slice(0, 3)); // Show first 3
        if (txs.includes(txHash)) {
          console.log('✅ Our transaction found in mempool!');
          return;
        }
      }
    } else {
      console.log(`Mempool check ${i+1}: Error`, mempoolResult.data);
    }

    // Wait 1 second between checks
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.log('❌ Transaction never appeared in mempool');
}

if (require.main === module) {
  testMempool().catch(console.error);
}