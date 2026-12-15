#!/usr/bin/env node

/**
 * Test comment field creation and signing without requiring balance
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

async function testCommentCreation() {
  console.log('=== TESTING COMMENT FIELD CREATION ===\n');

  // Test 1: Create transaction with comment
  console.log('1. Creating transaction with comment...');
  const createData = {
    outputs: [{
      address: 'BLPEZjoL9kFeEDeLcdNVNHY5szi2N2q8gN',
      value: 10000
    }],
    comment: 'test comment from bcoin'
  };

  const createResult = await rpc('http://127.0.0.1:9913', 'POST', '/wallet/primary/create', createData);

  if (createResult.status === 200) {
    console.log('✅ Transaction created with comment');
    const tx = createResult.data;
    console.log(`TX hash: ${tx.hash}`);
    console.log(`Hex length: ${tx.hex.length / 2} bytes`);

    // Check if comment is in hex
    const commentHex = Buffer.from('test comment from bcoin').toString('hex');
    if (tx.hex.includes(commentHex)) {
      console.log('✅ Comment found in transaction hex');
    } else {
      console.log('❌ Comment not found in transaction hex');
      console.log('Expected comment hex:', commentHex);
      console.log('Transaction hex ends with:', tx.hex.slice(-50));
    }

    // Test 2: Sign the transaction
    console.log('\n2. Signing transaction...');
    const signResult = await rpc('http://127.0.0.1:9913', 'POST', '/wallet/primary/sign', {
      tx: tx.hex
    });

    if (signResult.status === 200) {
      console.log('✅ Transaction signed successfully');
      const signedTx = signResult.data;
      console.log(`Signed TX hash: ${signedTx.hash}`);

      // Test 3: Test sendrawtransaction
      console.log('\n3. Testing sendrawtransaction...');
      const sendResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
        method: 'sendrawtransaction',
        params: [signedTx.hex]
      });

      if (sendResult.status === 200) {
        console.log('✅ sendrawtransaction accepted the transaction');
        console.log('TXID:', sendResult.data.result);

        // Check mempool
        console.log('\n4. Checking mempool...');
        const mempoolResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
          method: 'getrawmempool',
          params: []
        });

        if (mempoolResult.status === 200) {
          const txs = mempoolResult.data.result || [];
          const txid = sendResult.data.result;
          if (txs.includes(txid)) {
            console.log('✅ Transaction is in mempool!');
            console.log('🎉 COMMENT FIELD WORKING! Transaction with comment successfully created, signed, and added to mempool!');
          } else {
            console.log('❌ Transaction not in mempool (but accepted by sendrawtransaction)');
            console.log('This suggests the transaction is valid but may be rejected during mempool processing');
          }
        }
      } else {
        console.log('❌ sendrawtransaction rejected the transaction');
        console.log('Error:', sendResult.data.error);
      }
    } else {
      console.log('❌ Transaction signing failed');
      console.log('Error:', signResult.data);
    }
  } else {
    console.log('❌ Transaction creation failed');
    console.log('Error:', createResult.data);
  }
}

if (require.main === module) {
  testCommentCreation().catch(console.error);
}