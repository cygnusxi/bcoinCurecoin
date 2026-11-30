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

async function checkTransaction() {
  const txHash = '4ff1e1677bc7b244479483af4ba0ab9ee3fc3d070326a52db9a5d9f6e2297e58';

  console.log(`Checking transaction: ${txHash}`);

  // Check if it's in the blockchain
  console.log('\n1. Checking blockchain...');
  const blockchainResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
    method: 'getrawtransaction',
    params: [txHash]
  });

  if (blockchainResult.status === 200) {
    console.log('✅ Transaction found in blockchain!');
    return;
  } else {
    console.log('❌ Transaction not in blockchain');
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
    } else {
      console.log('❌ Transaction not in mempool');
    }
  }

  // Try to get transaction details from wallet
  console.log('\n3. Checking wallet...');
  const walletResult = await rpc('http://127.0.0.1:9913', 'GET', `/wallet/primary/tx/${txHash}`);

  if (walletResult.status === 200) {
    console.log('✅ Transaction found in wallet!');
    console.log('Details:', JSON.stringify(walletResult.data, null, 2));
  } else {
    console.log('❌ Transaction not found in wallet');
  }
}

if (require.main === module) {
  checkTransaction().catch(console.error);
}