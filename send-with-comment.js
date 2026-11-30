#!/usr/bin/env node

/**
 * Send a transaction with a comment to test if it works with the network
 */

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

async function sendWithComment() {
  console.log('=== SENDING TRANSACTION WITH COMMENT ===\n');

  // Send a transaction with a comment similar to the C++ client
  const sendData = {
    outputs: [{
      address: 'BLPEZjoL9kFeEDeLcdNVNHY5szi2N2q8gN',
      value: 10000
    }],
    comment: 'text:test',
    rate: 10000
  };

  console.log('Sending transaction with comment "text:test"...');

  const result = await rpc('http://127.0.0.1:9913', 'POST', '/wallet/primary/send', sendData);

  if (result.status === 200 && result.data.hash) {
    const txHash = result.data.hash;
    console.log('✅ Transaction sent successfully!');
    console.log('TX Hash:', txHash);

    // Check if it appears in mempool
    console.log('\nChecking mempool...');
    await new Promise(resolve => setTimeout(resolve, 2000));

    const mempoolResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
      method: 'getrawmempool',
      params: []
    });

    if (mempoolResult.status === 200) {
      const txs = mempoolResult.data.result || [];
      const inMempool = txs.includes(txHash);
      console.log(`Transaction in mempool: ${inMempool ? 'YES' : 'NO'}`);

      if (inMempool) {
        console.log('🎉 SUCCESS! Transaction with comment is in mempool and should be broadcast!');
      } else {
        console.log('❌ Transaction not in mempool - broadcast may have failed');
      }
    }
  } else {
    console.log('❌ Send failed:', result.data);
  }
}

if (require.main === module) {
  sendWithComment().catch(console.error);
}