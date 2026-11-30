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

async function checkTxStatus() {
  const txHash = 'b46c17da3d3915fd23935a397816450fb6815708d5fc7664c8271048f0a9db23';

  console.log(`Checking transaction: ${txHash}`);

  // Check if it's in the blockchain
  console.log('\nChecking blockchain...');
  const blockchainResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
    method: 'getrawtransaction',
    params: [txHash]
  });

  if (blockchainResult.status === 200) {
    console.log('✅ Transaction found in blockchain!');
    return true;
  } else {
    console.log('❌ Transaction not in blockchain');
  }

  // Check mempool
  console.log('\nChecking mempool...');
  const mempoolResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
    method: 'getrawmempool',
    params: []
  });

  if (mempoolResult.status === 200) {
    const txs = mempoolResult.data.result || [];
    if (txs.includes(txHash)) {
      console.log('✅ Transaction found in mempool!');
      return true;
    } else {
      console.log('❌ Transaction not in mempool');
    }
  }

  // Check wallet
  console.log('\nChecking wallet...');
  const walletResult = await rpc('http://127.0.0.1:9913', 'GET', `/wallet/primary/tx/${txHash}`);

  if (walletResult.status === 200) {
    console.log('✅ Transaction found in wallet!');
    console.log('Details:', JSON.stringify(walletResult.data, null, 2));
    return true;
  } else {
    console.log('❌ Transaction not found in wallet');
  }

  return false;
}

if (require.main === module) {
  checkTxStatus().then(found => {
    if (!found) {
      console.log('\n🚨 TRANSACTION VANISHED! This confirms the broadcast issue.');
    }
  }).catch(console.error);
}