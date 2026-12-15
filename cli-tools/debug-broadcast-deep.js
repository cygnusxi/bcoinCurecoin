#!/usr/bin/env node

/**
 * Deep debugging of broadcast mechanism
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

async function debugBroadcast() {
  console.log('=== DEEP BROADCAST DEBUG ===\n');

  // Check if we can manually add a transaction to mempool via RPC
  console.log('1. Testing direct mempool addition...');

  // First create a transaction
  const createResult = await rpc('http://127.0.0.1:9913', 'POST', '/wallet/primary/create', {
    outputs: [{
      address: 'BLPEZjoL9kFeEDeLcdNVNHY5szi2N2q8gN',
      value: 10000
    }],
    comment: 'debug test',
    rate: 10000
  });

  if (createResult.status !== 200) {
    console.log('❌ Create failed');
    return;
  }

  const txHex = createResult.data.hex;
  console.log('✅ Transaction created');

  // Sign it
  const signResult = await rpc('http://127.0.0.1:9913', 'POST', '/wallet/primary/sign', {
    tx: txHex
  });

  if (signResult.status !== 200) {
    console.log('❌ Sign failed');
    return;
  }

  const signedTxHex = signResult.data.hex;
  console.log('✅ Transaction signed');

  // Try to send it via sendrawtransaction (this should add to mempool and broadcast)
  console.log('\n2. Testing sendrawtransaction...');
  const sendResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
    method: 'sendrawtransaction',
    params: [signedTxHex]
  });

  console.log('sendrawtransaction result:', JSON.stringify(sendResult, null, 2));

  if (sendResult.status === 200) {
    console.log('✅ sendrawtransaction succeeded');

    // Check mempool immediately
    console.log('\n3. Checking mempool immediately...');
    const mempoolResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
      method: 'getrawmempool',
      params: []
    });

    if (mempoolResult.status === 200) {
      const txs = mempoolResult.data.result || [];
      console.log(`Mempool has ${txs.length} transactions`);

      if (sendResult.data.result) {
        const txHash = sendResult.data.result;
        const inMempool = txs.includes(txHash);
        console.log(`Our transaction (${txHash.substring(0, 16)}...) in mempool: ${inMempool ? 'YES' : 'NO'}`);
      }
    }

    // Check peer info to see if broadcast happened
    console.log('\n4. Checking peer connections...');
    const peerResult = await rpc('http://127.0.0.1:9912', 'POST', '/', {
      method: 'getpeerinfo',
      params: []
    });

    if (peerResult.status === 200 && peerResult.data.result) {
      const peers = peerResult.data.result;
      console.log(`Connected to ${peers.length} peers`);

      // Check if any peers have recent activity
      let activePeers = 0;
      for (const peer of peers) {
        const lastSend = peer.lastsend || 0;
        const lastRecv = peer.lastrecv || 0;
        const now = Math.floor(Date.now() / 1000);
        if (now - lastSend < 60 || now - lastRecv < 60) {
          activePeers++;
        }
      }
      console.log(`${activePeers} peers have activity in last minute`);
    }

    // Test the wallet send method
    console.log('\n5. Testing wallet send method...');
    const walletSendResult = await rpc('http://127.0.0.1:9913', 'POST', '/wallet/primary/send', {
      outputs: [{
        address: 'BLPEZjoL9kFeEDeLcdNVNHY5szi2N2q8gN',
        value: 20000
      }],
      comment: 'wallet send test',
      rate: 10000
    });

    console.log('Wallet send result:', walletSendResult.status === 200 ? 'SUCCESS' : 'FAILED');

    if (walletSendResult.status === 200 && walletSendResult.data.hash) {
      const walletTxHash = walletSendResult.data.hash;
      console.log(`Wallet TX: ${walletTxHash.substring(0, 16)}...`);

      // Check mempool again
      await new Promise(resolve => setTimeout(resolve, 1000));
      const mempoolAfterWallet = await rpc('http://127.0.0.1:9912', 'POST', '/', {
        method: 'getrawmempool',
        params: []
      });

      if (mempoolAfterWallet.status === 200) {
        const txs = mempoolAfterWallet.data.result || [];
        const inMempool = txs.includes(walletTxHash);
        console.log(`Wallet transaction in mempool: ${inMempool ? 'YES' : 'NO'}`);
      }
    }

  } else {
    console.log('❌ sendrawtransaction failed');
    console.log('Error:', sendResult.data.error);
  }

  console.log('\n=== DEBUG COMPLETE ===');
}

if (require.main === module) {
  debugBroadcast().catch(console.error);
}