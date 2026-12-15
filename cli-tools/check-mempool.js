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

async function checkMempool() {
  console.log('Checking mempool...');

  const result = await rpc('http://127.0.0.1:9912', 'POST', '/', {
    method: 'getrawmempool',
    params: []
  });

  if (result.status === 200 && result.data.result) {
    const txs = result.data.result;
    console.log(`Mempool contains ${txs.length} transactions:`);
    txs.forEach((txHash, index) => {
      console.log(`  ${index + 1}. ${txHash}`);
    });

    // Check if our specific transaction is there
    const ourTx = '4ff1e1677bc7b244479483af4ba0ab9ee3fc3d070326a52db9a5d9f6e2297e58';
    if (txs.includes(ourTx)) {
      console.log(`✅ Our transaction ${ourTx} is in the mempool!`);
    } else {
      console.log(`❌ Our transaction ${ourTx} is NOT in the mempool`);
    }
  } else {
    console.log('Error checking mempool:', result.data);
  }
}

if (require.main === module) {
  checkMempool().catch(console.error);
}