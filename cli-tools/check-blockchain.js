#!/usr/bin/env node

const http = require('http');

function rpc(baseUrl, method, endpoint, data = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, baseUrl);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method.toUpperCase(),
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

async function checkBlockchain() {
  console.log('=== CHECKING BLOCKCHAIN STATE ===\n');

  // Get current blockchain info
  const infoResult = await rpc('http://127.0.0.1:9912', 'GET', '/');

  if (infoResult.status === 200) {
    const info = infoResult.data;
    console.log('Current height:', info.chain.height);
    console.log('Current tip:', info.chain.tip);
    console.log('Progress:', info.chain.progress);
  }

  // Check if our transaction block still exists
  const blockHashResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
    method: 'getblockhash',
    params: [1171481]
  });

  if (blockHashResult.status === 200) {
    const blockHash = blockHashResult.data.result;
    console.log('\nBlock 1171481 hash:', blockHash);

    // Get block details
    const blockResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
      method: 'getblock',
      params: [blockHash, true] // true for verbose
    });

    if (blockResult.status === 200) {
      const block = blockResult.data.result;
      console.log('Block height:', block.height);
      console.log('Block transactions:', block.tx.length);

      // Check if our transaction is in this block
      const ourTx = '4ff1e1677bc7b244479483af4ba0ab9ee3fc3d070326a52db9a5d9f6e2297e58';
      const txInBlock = block.tx.includes(ourTx);
      console.log(`Our transaction in block: ${txInBlock}`);

      if (txInBlock) {
        console.log('✅ Our transaction is in the current blockchain!');
      } else {
        console.log('❌ Our transaction is not in the current blockchain');
      }
    }
  } else {
    console.log('Block 1171481 not found - may have been orphaned');
  }

  // Check recent blocks
  console.log('\nChecking recent blocks...');
  const currentHeight = infoResult.data?.chain?.height || 1171480;

  for (let height = currentHeight; height > currentHeight - 5; height--) {
    const hashResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
      method: 'getblockhash',
      params: [height]
    });

    if (hashResult.status === 200) {
      const blockResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
        method: 'getblock',
        params: [hashResult.data.result, false] // false for just tx hashes
      });

      if (blockResult.status === 200) {
        const block = blockResult.data.result;
        console.log(`Block ${height}: ${block.tx.length} transactions`);
      }
    }
  }
}

if (require.main === module) {
  checkBlockchain().catch(console.error);
}