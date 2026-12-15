#!/usr/bin/env node

/**
 * Debug broadcast mechanism
 * This script helps diagnose why transactions aren't being broadcast to peers
 */

const http = require('http');
const https = require('https');

const WALLET_URL = 'http://127.0.0.1:9913';  // Wallet HTTP API
const NODE_URL = 'http://127.0.0.1:9912';    // Node HTTP API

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
  console.log('=== BROADCAST DEBUG TOOL ===\n');

  // Check node status
  console.log('1. Checking node connectivity...');
  const nodeInfo = await rpc(NODE_URL, 'GET', '/');
  if (nodeInfo.status !== 200) {
    console.log('❌ Cannot connect to node at', NODE_URL);
    return;
  }
  console.log('✅ Node is running');

  // Check wallet connectivity
  console.log('\n2. Checking wallet connectivity...');
  const walletInfo = await rpc(WALLET_URL, 'GET', '/');
  if (walletInfo.status !== 200) {
    console.log('❌ Cannot connect to wallet at', WALLET_URL);
    return;
  }
  console.log('✅ Wallet is running');

  // Get peer information via RPC
  console.log('\n3. Checking peers...');
  const peers = await rpc(NODE_URL, 'POST', '/', {
    method: 'getpeerinfo',
    params: []
  });
  if (peers.status !== 200) {
    console.log('❌ Cannot get peer info:', peers.data);
    return;
  }

  const peerList = peers.data.result || [];
  console.log(`Found ${peerList.length} peers:`);

  let connectedPeers = 0;
  let outboundPeers = 0;
  let inboundPeers = 0;

  for (const peer of peerList) {
    const state = 'connected'; // If it's in the list, it's connected
    const type = peer.inbound ? 'inbound' : 'outbound';
    const addr = peer.addr || 'unknown';

    console.log(`  - ${addr} (${type}, ${state})`);

    connectedPeers++;
    if (peer.inbound) inboundPeers++;
    else outboundPeers++;
  }

  console.log(`\nConnected peers: ${connectedPeers} (${outboundPeers} outbound, ${inboundPeers} inbound)`);

  if (connectedPeers === 0) {
    console.log('❌ No connected peers! Cannot broadcast transactions.');
    return;
  }

  // Check mempool via RPC
  console.log('\n4. Checking mempool...');
  const mempool = await rpc(NODE_URL, 'POST', '/', {
    method: 'getrawmempool',
    params: []
  });
  if (mempool.status !== 200) {
    console.log('❌ Cannot get mempool info:', mempool.data);
    return;
  }

  const mempoolTxs = mempool.data.result || [];
  console.log(`Mempool has ${mempoolTxs.length} transactions`);

  // Get wallet balance
  console.log('\n5. Checking wallet balance...');
  const balance = await rpc(WALLET_URL, 'GET', '/wallet/primary/balance');
  if (balance.status !== 200) {
    console.log('❌ Cannot get wallet balance:', balance.data);
    return;
  }

  const confirmed = balance.data.confirmed || 0;
  const unconfirmed = balance.data.unconfirmed || 0;
  const total = confirmed + unconfirmed;

  console.log(`Balance: ${(total / 1000000).toFixed(6)} CURE (${(confirmed / 1000000).toFixed(6)} confirmed, ${(unconfirmed / 1000000).toFixed(6)} unconfirmed)`);

  if (total < 10000) { // Less than 0.00001 CURE
    console.log('❌ Insufficient balance for transaction testing');
    return;
  }

  // Create a test transaction
  console.log('\n6. Creating test transaction...');

  const testAddress = 'BLPEZjoL9kFeEDeLcdNVNHY5szi2N2q8gN'; // Use a known address
  const testAmount = 10000; // 0.00001 CURE

  const txData = {
    outputs: [{
      address: testAddress,
      value: testAmount
    }],
    rate: 10000  // High fee rate
  };

  const createResult = await rpc(WALLET_URL, 'POST', '/wallet/primary/create', txData);
  if (createResult.status !== 200) {
    console.log('❌ Cannot create transaction:', createResult.data);
    return;
  }

  console.log('Create result:', JSON.stringify(createResult.data, null, 2));

  const txHex = createResult.data.tx || createResult.data.hex;
  const txHash = createResult.data.hash;

  console.log('✅ Transaction created');
  console.log(`   TX Hash: ${txHash}`);
  console.log(`   TX Hex: ${txHex.substring(0, 64)}...`);

  // Sign the transaction
  console.log('\n7. Signing transaction...');
  const signData = {
    tx: txHex,
    passphrase: ''
  };

  const signResult = await rpc(WALLET_URL, 'POST', '/wallet/primary/sign', signData);
  if (signResult.status !== 200) {
    console.log('❌ Cannot sign transaction:', signResult.data);
    return;
  }

  console.log('Sign result:', JSON.stringify(signResult.data, null, 2));

  const signedTxHex = signResult.data.tx || signResult.data.hex;
  console.log('✅ Transaction signed');

  // Try broadcasting via node's /broadcast endpoint
  console.log('\n8. Broadcasting via node /broadcast endpoint...');
  const broadcastData = {
    tx: signedTxHex  // The endpoint expects hex string, not buffer
  };

  const broadcastResult = await rpc(NODE_URL, 'POST', '/broadcast', broadcastData);
  if (broadcastResult.status === 200) {
    console.log('✅ Transaction broadcast via /broadcast endpoint');
  } else {
    console.log('❌ Broadcast via /broadcast failed:', broadcastResult.data);
  }

  // Check if transaction is now in mempool
  console.log('\n9. Checking if transaction is in mempool...');
  await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second

  const mempoolAfter = await rpc(NODE_URL, 'POST', '/', {
    method: 'getrawmempool',
    params: []
  });
  if (mempoolAfter.status === 200) {
    const mempoolTxsAfter = mempoolAfter.data.result || [];
    const txInMempool = mempoolTxsAfter.includes(txHash);
    if (txInMempool) {
      console.log('✅ Transaction is in local mempool');
    } else {
      console.log('❌ Transaction is NOT in local mempool');
    }
  }

  // Try the wallet send method
  console.log('\n10. Testing wallet /send endpoint...');
  const sendResult = await rpc(WALLET_URL, 'POST', '/wallet/primary/send', txData);
  if (sendResult.status === 200) {
    const walletTxHash = sendResult.data.hash;
    console.log('✅ Wallet send succeeded');
    console.log(`   TX Hash: ${walletTxHash}`);

    // Check if wallet transaction is in mempool
    console.log('\n11. Checking if wallet transaction is in mempool...');
    await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds

    const mempoolAfterSend = await rpc(NODE_URL, 'POST', '/', {
      method: 'getrawmempool',
      params: []
    });
    if (mempoolAfterSend.status === 200) {
      const mempoolTxsAfterSend = mempoolAfterSend.data.result || [];
      const walletTxInMempool = mempoolTxsAfterSend.includes(walletTxHash);
      if (walletTxInMempool) {
        console.log('✅ Wallet transaction is in local mempool (broadcast successful!)');
      } else {
        console.log('❌ Wallet transaction is NOT in local mempool (broadcast failed)');
      }
    }
  } else {
    console.log('❌ Wallet send failed:', sendResult.data);
  }

  console.log('\n=== DEBUG COMPLETE ===');
  console.log('\nNext steps:');
  console.log('1. Run a packet capture while running this script');
  console.log('2. Look for "inv" messages containing the transaction hash');
  console.log('3. Check if any peers acknowledge receipt with "getdata"');
  console.log('4. Verify the transaction appears on a blockchain explorer');
}

if (require.main === module) {
  debugBroadcast().catch(console.error);
}