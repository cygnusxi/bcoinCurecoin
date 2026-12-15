#!/usr/bin/env node

/**
 * Test submitting the exact transaction from the C++ client
 */

const http = require('http');
const https = require('https');

const NODE_URL = 'http://127.0.0.1:9912';

// The exact transaction hex from the C++ client (without protocol header)
const cppTxHex = "01000000a8106a690830235c6ab87cea5fc4c7d9a8304d4e020198fb25caabbc2fe80eb33538bfe01d010000006c49304602210089772bad32b6b8ad62316ecc65dac1b98bc4b106730e121682e759730c0dec0b0221008c9e8fdcfda3e77fdcac26695ea451a7d34cca109eae7b23620a468f21777e9f0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdffffffff307047bde7e343d62797c56322e1f8aef6ea9117b503aaf8978de29cf45d2c5a010000006c493046022100eac1fea96df68ff1b33ca912e634c29503323e1c03dd3048f8050e2cfbb93a6d022100a846a082a856e08dee7e1f5b906417804493f90481e7de61a4ec5a832dd6e05a0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdffffffff76feb899df1f064a9675c6185100a0549eb5206be32cea22abd21ff7aafb96c7010000006a47304402202c68261eab9fadede087ba64e100f45a912ae55568d711595423a1ca353cdb7f0220365bef281eace85239740e8dea3e285689eb4f67c0d123052027e88e3c1a49fa0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdffffffffbb8f164ac1451a9540a18395ae542a8c8ea64455fabeb6799e36bdb34ef23b3f010000004847304402200e578042900d8110e1ca964ac058971ed2af4838fb2aa4d69d0d4f0b5fbbc24c02201718afbc362fc4972b51cc329a8fe6c6dc620bc345432e96a076d26217806fa501ffffffffd4d11dfc8efb23c9522c1649c5289ff4161be0dc6b2362240b6f57b0e0dc0491010000006b4830450221009073d2e07fead9c419f122ae2cf5fde0753ce3ecc1b22a21ac41f9766256089d02205d5d596bebe218340c4de416e6af894887a6dd9b6ad1b8e63e75e4612d38dd0a0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdfffffffff5596624997305c11d0169a7cbd1662b70950c21c9b1de3eaff4f138656aac2a010000006b483045022007eb5021549be1d6c1e9e3fcc9581d3e97d6892241c5b605dc4cb3fa3954c14c022100e929bf0d0e28c1b258f4979e2e4d627b67bf18e09a3104b69f016cbccb3ec32d0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdfffffffff975bb485470dad6c3d1d1452000851bfab5bc065390e646d4a6b05a59265eca010000006b483045022100c459182060cb2b68ea1547cff422c3d683bd09f90808ad619c8a0edcb3b82a5f02205011539bac3a30d36665bfb21523bdabaf2d1e4353c9d2bbb744778d65eba7890121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdfffffffffec275ef63e407de20aa6781746c3154d1d31bd7e95f2018024cc92c62d6b26b010000006a47304402203984faef0b49ea862d6b57f74aff8238a27b4fd2b5298e0e1e89bc1753fdf04102205188210fb1cb82eac7521ee1e0863fdd578ada6f083a6c389e2f9784f80bcf3b0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdffffffff0211270000000000001976a91406148a5c15c634e136141e65788b5486318ea18688ac40787d01000000001976a914dbe16dc8f8f3aacb1caae7aafae696b69306645088ac00000000";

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

async function testCppTransaction() {
  console.log('=== TESTING C++ CLIENT TRANSACTION ===\n');
  console.log('Transaction hash should be:', '???');
  console.log('Transaction hex length:', cppTxHex.length / 2, 'bytes');
  console.log();

  // Test via RPC sendrawtransaction
  console.log('Testing sendrawtransaction RPC...');
  const rpcResult = await rpc(NODE_URL, 'POST', '/', {
    method: 'sendrawtransaction',
    params: [cppTxHex]
  });

  console.log('RPC Result:', JSON.stringify(rpcResult, null, 2));

  if (rpcResult.status === 200 && rpcResult.data.result) {
    console.log('✅ C++ transaction accepted by RPC');
    console.log('TX Hash:', rpcResult.data.result);
  } else {
    console.log('❌ C++ transaction rejected by RPC');
    if (rpcResult.data.error) {
      console.log('Error:', rpcResult.data.error);
    }
  }

  // Check mempool
  console.log('\nChecking mempool...');
  const mempoolResult = await rpc(NODE_URL, 'POST', '/', {
    method: 'getrawmempool',
    params: []
  });

  if (mempoolResult.status === 200) {
    const txs = mempoolResult.data.result || [];
    console.log(`Mempool has ${txs.length} transactions`);
    if (rpcResult.status === 200 && rpcResult.data.result) {
      const txHash = rpcResult.data.result;
      const inMempool = txs.includes(txHash);
      console.log(`C++ transaction in mempool: ${inMempool ? 'YES' : 'NO'}`);

      if (!inMempool) {
        // Try to broadcast the C++ transaction again to see what happens
        console.log('\nTrying to broadcast C++ transaction again...');
        const rebroadcastResult = await rpc(NODE_URL, 'POST', '/', {
          method: 'sendrawtransaction',
          params: [cppTxHex]
        });

        console.log('Rebroadcast result:', JSON.stringify(rebroadcastResult, null, 2));
      }

      // Check if transaction is in blockchain
      console.log('\nChecking if transaction is in blockchain...');
      const txResult = await rpc(NODE_URL, 'POST', '/', {
        method: 'getrawtransaction',
        params: [txHash]
      });

      if (txResult.status === 200) {
        console.log('✅ Transaction found in blockchain');
      } else {
        console.log('❌ Transaction not found in blockchain');
        console.log('Error:', txResult.data.error);
      }
    }
  }
}

if (require.main === module) {
  testCppTransaction().catch(console.error);
}