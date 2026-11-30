#!/usr/bin/env node

/**
 * Compare our wallet transaction with the C++ client transaction
 */

const http = require('http');
const https = require('https');

const WALLET_URL = 'http://127.0.0.1:9913';

// The exact transaction hex from the C++ client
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

function parseTxHex(hex) {
  let offset = 0;

  function readBytes(count) {
    const result = hex.slice(offset, offset + count * 2);
    offset += count * 2;
    return result;
  }

  function readUint32LE() {
    const bytes = readBytes(4);
    return parseInt(bytes.match(/../g).reverse().join(''), 16);
  }

  function readVarInt() {
    const firstByte = readBytes(1);
    const first = parseInt(firstByte, 16);
    if (first < 0xfd) return first;
    if (first === 0xfd) return parseInt(readBytes(2).match(/../g).reverse().join(''), 16);
    if (first === 0xfe) return readUint32LE();
    // 0xff would be 8 bytes, but that's rare
    return readUint32LE() * 0x100000000 + readUint32LE();
  }

  console.log('Parsing transaction...');
  const version = readUint32LE();
  console.log(`Read version: ${version} at offset ${offset}`);

  const timestamp = readUint32LE();
  console.log(`Read timestamp: ${timestamp} at offset ${offset}`);

  const inputCount = readVarInt();
  console.log(`Read inputCount: ${inputCount} at offset ${offset}`);

  // Skip inputs for now (complex parsing)
  for (let i = 0; i < inputCount; i++) {
    // Skip prev tx hash (32 bytes)
    readBytes(32);
    // Skip prev index (4 bytes)
    readBytes(4);
    // Skip script (varint length + script)
    const scriptLen = readVarInt();
    readBytes(scriptLen);
    // Skip sequence (4 bytes)
    readBytes(4);
  }
  console.log(`After inputs, offset: ${offset}`);

  const outputCount = readVarInt();
  console.log(`Read outputCount: ${outputCount} at offset ${offset}`);

  return {
    version,
    timestamp,
    inputCount,
    outputCount,
    totalSize: hex.length / 2
  };
}

async function compareTransactions() {
  console.log('=== TRANSACTION COMPARISON ===\n');

  console.log('C++ Client Transaction:');
  const cppInfo = parseTxHex(cppTxHex);
  console.log(`  Version: ${cppInfo.version}`);
  console.log(`  Timestamp: ${cppInfo.timestamp} (${new Date(cppInfo.timestamp * 1000).toISOString()})`);
  console.log(`  Inputs: ${cppInfo.inputCount}`);
  console.log(`  Outputs: ${cppInfo.outputCount}`);
  console.log(`  Size: ${cppInfo.totalSize} bytes`);
  console.log();

  // Generate our wallet transaction
  console.log('Generating our wallet transaction...');
  const txData = {
    outputs: [{
      address: 'BLPEZjoL9kFeEDeLcdNVNHY5szi2N2q8gN',
      value: 10000
    }],
    rate: 10000
  };

  const createResult = await rpc(WALLET_URL, 'POST', '/wallet/primary/create', txData);
  if (createResult.status !== 200) {
    console.log('❌ Create failed:', createResult.data);
    return;
  }

  const txHex = createResult.data.hex;
  console.log('✅ Transaction created');

  // Sign it
  const signResult = await rpc(WALLET_URL, 'POST', '/wallet/primary/sign', { tx: txHex });
  if (signResult.status !== 200) {
    console.log('❌ Sign failed:', signResult.data);
    return;
  }

  const signedTxHex = signResult.data.hex;
  console.log('✅ Transaction signed');

  console.log('\nOur Wallet Transaction:');
  const ourInfo = parseTxHex(signedTxHex);
  console.log(`  Version: ${ourInfo.version}`);
  console.log(`  Timestamp: ${ourInfo.timestamp} (${new Date(ourInfo.timestamp * 1000).toISOString()})`);
  console.log(`  Inputs: ${ourInfo.inputCount}`);
  console.log(`  Outputs: ${ourInfo.outputCount}`);
  console.log(`  Size: ${ourInfo.totalSize} bytes`);
  console.log();

  console.log('Comparison:');
  console.log(`  Version match: ${cppInfo.version === ourInfo.version ? '✅' : '❌'} (${cppInfo.version} vs ${ourInfo.version})`);
  console.log(`  Timestamp: C++ ${cppInfo.timestamp}, Ours ${ourInfo.timestamp}`);
  console.log(`  Input count: C++ ${cppInfo.inputCount}, Ours ${ourInfo.inputCount}`);
  console.log(`  Output count: C++ ${cppInfo.outputCount}, Ours ${ourInfo.outputCount}`);
  console.log(`  Size: C++ ${cppInfo.totalSize}, Ours ${ourInfo.totalSize}`);

  // Test our transaction via RPC
  console.log('\nTesting our transaction via RPC...');
  const NODE_URL = 'http://127.0.0.1:9912';
  const testResult = await rpc(NODE_URL, 'POST', '/', {
    method: 'sendrawtransaction',
    params: [signedTxHex]
  });

  if (testResult.status === 200) {
    console.log('✅ Our transaction accepted by RPC');
    const txHash = testResult.data.result;
    console.log('TX Hash:', txHash);

    // Check if it appears in mempool
    await new Promise(resolve => setTimeout(resolve, 1000));
    const mempoolResult = await rpc(NODE_URL, 'POST', '/', {
      method: 'getrawmempool',
      params: []
    });

    if (mempoolResult.status === 200) {
      const txs = mempoolResult.data.result || [];
      const inMempool = txs.includes(txHash);
      console.log(`In mempool: ${inMempool ? 'YES' : 'NO'}`);
    }
  } else {
    console.log('❌ Our transaction rejected by RPC');
    console.log('Error:', testResult.data.error);
  }

  // Test wallet send method
  console.log('\nTesting wallet send method...');
  const sendResult = await rpc(WALLET_URL, 'POST', '/wallet/primary/send', txData);

  if (sendResult.status === 200) {
    console.log('✅ Wallet send succeeded');
    const walletTxHash = sendResult.data.hash;
    console.log('Wallet TX Hash:', walletTxHash);

    // Check if wallet transaction appears in mempool
    await new Promise(resolve => setTimeout(resolve, 1000));
    const mempoolResult2 = await rpc(NODE_URL, 'POST', '/', {
      method: 'getrawmempool',
      params: []
    });

    if (mempoolResult2.status === 200) {
      const txs = mempoolResult2.data.result || [];
      const inMempool = txs.includes(walletTxHash);
      console.log(`Wallet TX in mempool: ${inMempool ? 'YES' : 'NO'}`);
    }
  } else {
    console.log('❌ Wallet send failed');
    console.log('Error:', sendResult.data);
  }
}

if (require.main === module) {
  compareTransactions().catch(console.error);
}