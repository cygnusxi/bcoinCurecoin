#!/usr/bin/env node

/**
 * Test comment field handling in transactions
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

async function testCommentField() {
  console.log('=== TESTING COMMENT FIELD HANDLING ===\n');

  // Check our successful transaction
  const txHash = '4ff1e1677bc7b244479483af4ba0ab9ee3fc3d070326a52db9a5d9f6e2297e58';

  console.log(`Checking transaction: ${txHash}`);

  // Get the raw transaction
  const rawResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
    method: 'getrawtransaction',
    params: [txHash, true] // true to get decoded format
  });

  if (rawResult.status === 200 && rawResult.data.result) {
    const tx = rawResult.data.result;
    console.log('Transaction version:', tx.version);
    console.log('Transaction time:', tx.time);
    console.log('Locktime:', tx.locktime);

    // Check if there's a comment field
    if (tx.comment !== undefined) {
      console.log('Comment field:', JSON.stringify(tx.comment));
    } else {
      console.log('No comment field found in decoded transaction');
    }

    // Check the raw hex
    const rawHexResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
      method: 'getrawtransaction',
      params: [txHash, false] // false to get hex
    });

    if (rawHexResult.status === 200 && rawHexResult.data.result) {
      const hex = rawHexResult.data.result;
      console.log('Raw hex length:', hex.length / 2, 'bytes');
      console.log('Raw hex ends with:', hex.slice(-20));

      // Check if there's data after locktime (comment)
      // Locktime is 4 bytes (8 hex chars) at the end
      const locktimeHex = hex.slice(-8);
      console.log('Locktime hex:', locktimeHex);

      if (hex.length > 8) {
        const potentialComment = hex.slice(-20);
        console.log('Potential comment data:', potentialComment);
      }
    }
  } else {
    console.log('Error getting transaction:', rawResult.data);
  }

  // Test creating a transaction with a comment
  console.log('\n=== TESTING COMMENT CREATION ===');

  const commentTxData = {
    outputs: [{
      address: 'BLPEZjoL9kFeEDeLcdNVNHY5szi2N2q8gN',
      value: 10000
    }],
    comment: 'test comment from bcoin',
    rate: 10000
  };

  console.log('Creating transaction with comment...');
  const createResult = await rpc('http://127.0.0.1:9913', 'POST', '/wallet/primary/create', commentTxData);

  if (createResult.status === 200) {
    console.log('✅ Transaction with comment created');
    const tx = createResult.data;
    console.log('TX hash:', tx.hash);
    console.log('TX hex length:', tx.hex.length / 2, 'bytes');

    // Check if comment is in the hex
    if (tx.hex.includes(Buffer.from('test comment from bcoin').toString('hex'))) {
      console.log('✅ Comment found in transaction hex');
    } else {
      console.log('❌ Comment not found in transaction hex');
    }
  } else {
    console.log('❌ Failed to create transaction with comment:', createResult.data);
  }
}

if (require.main === module) {
  testCommentField().catch(console.error);
}