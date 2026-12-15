#!/usr/bin/env node

const http = require('http');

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

async function checkSentTx() {
  const txHash = 'f290d085092156aa774f2e8974e7941660c1e8e2699b12d865bed51213c5d55e';

  console.log(`Checking sent transaction: ${txHash}`);

  // Check blockchain first
  console.log('\n1. Checking blockchain...');
  const blockchainResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
    method: 'getrawtransaction',
    params: [txHash, false] // false for hex only
  });

  if (blockchainResult.status === 200 && blockchainResult.data.result) {
    console.log('✅ Transaction found in blockchain!');
    console.log('🎉 SUCCESS! Transaction was broadcast and mined!');
    return;
  } else {
    console.log('❌ Transaction not in blockchain yet');
  }

  // Check mempool
  console.log('\n2. Checking mempool...');
  const mempoolResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
    method: 'getrawmempool',
    params: []
  });

  if (mempoolResult.status === 200 && mempoolResult.data.result) {
    const txs = mempoolResult.data.result;
    if (txs.includes(txHash)) {
      console.log('✅ Transaction found in mempool!');
      console.log('📡 Transaction was successfully broadcast!');
      return;
    } else {
      console.log('❌ Transaction not in mempool');
    }
  }

  // Check wallet
  console.log('\n3. Checking wallet...');
  const walletResult = await rpc('http://127.0.0.1:9913', 'GET', `/wallet/primary/tx/${txHash}`);

  if (walletResult.status === 200) {
    console.log('✅ Transaction found in wallet!');
    console.log('Transaction was created successfully');
  } else {
    console.log('❌ Transaction not found in wallet');
  }

  console.log('\n⚠️  Transaction created but not broadcast yet');
  console.log('This may be due to wallet corruption or timing issues');
}

if (require.main === module) {
  checkSentTx().catch(console.error);
}