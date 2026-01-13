'use strict';

const bcoin = require('./lib/bcoin');
const Network = bcoin.Network;

// 1. Get the pre-configured Curecoin network
const cure = Network.get('curecoin');

// 2. Build Custom Genesis Block (Override the default)
const genesis = new bcoin.Block();
genesis.version = 1;
genesis.time = 1398151422;
genesis.bits = 0x1e0fffff;
genesis.nonce = 25338;
genesis.prevBlock = Buffer.alloc(32, 0);

const tx = new bcoin.TX();
// REQUIRED: This relies on your Cursor AI patch to lib/primitives/tx.js!
tx.time = 1398151422; 
tx.comment = 'text:curecoin genesis block'; 

const input = new bcoin.Input();
input.prevout.hash = Buffer.alloc(32, 0);
input.prevout.index = 0xffffffff;

const script = new bcoin.Script();
script.pushInt(486604799); // Bits (0x1e0fffff)
script.pushInt(9999);      // Nonce
script.pushData(Buffer.from('This Blind Man Can Show You How To Look On The Bright Side.', 'ascii'));
script.compile(); // CRITICAL: Compile the script before using it
input.script = script;

tx.inputs.push(input);

const output = new bcoin.Output();
output.value = 0;
output.script = new bcoin.Script();
output.script.compile(); // Compile empty script too
tx.outputs.push(output);

tx.refresh();
genesis.txs.push(tx);

// Calculate and set the merkle root
genesis.merkleRoot = genesis.createMerkleRoot();

genesis.refresh();

// 3. Override the network's genesis block with our custom one
// IMPORTANT: Update the hash in the genesis object (needed for validation)
cure.genesis.hash = genesis.hash();
// genesisBlock must be a hex string for storage
cure.genesisBlock = genesis.toRaw().toString('hex');

console.log('--- GENESIS CHECK ---');
console.log('Calculated (display order):', genesis.hash().reverse().toString('hex'));
console.log('Expected:                  ', '00000ce427729d5393dbf9f464e7a1d2c039e393e881f93448516b1530b688fc');
console.log('Match:', genesis.hash().reverse().toString('hex') === '00000ce427729d5393dbf9f464e7a1d2c039e393e881f93448516b1530b688fc' ? '✅ YES' : '❌ NO');
console.log('---------------------');

// 4. Start FULL Node (SPV requires BIP37 which Curecoin doesn't support)
const path = require('path');
const node = new bcoin.FullNode({
  network: 'curecoin',
  db: 'leveldb',
  prefix: path.resolve(__dirname, 'data'),
  memory: false,
  workers: true,
  logLevel: 'info',  // Reduce noise to see validation errors
  checkpoints: true,   // Enable checkpoints for proper sync
  // Curecoin uses protocol version 60009 (does NOT support BIP37 relay field)
  version: 60009,
  // Match the official Curecoin client user agent (from packet capture)
  agent: '/Curecoin:2.2.0.7/',
  // CRITICAL: Announce as full node (services: 1) - Curecoin rejects SPV nodes!
  services: 1,
  // Curecoin does NOT support BIP37 (bloom filters) - disable it
  bip37: false,
  // Add working peers as backups
  nodes: [
    '138.197.211.36:9911',
    '62.171.183.244:9911',
    '160.32.81.244:9911',
    '195.240.83.199',
    '75.49.198.211',
    '195.240.83.199'
  ]
});

console.log('Node pool options version:', node.pool ? node.pool.options.version : 'pool not initialized yet');

(async () => {
  try {
    const fs = require('fs');
    const dataPath = path.resolve(__dirname, 'data', 'curecoin');
    const blocksPath = path.resolve(dataPath, 'blocks');
    if (!fs.existsSync(blocksPath)) {
        fs.mkdirSync(blocksPath, { recursive: true });
    }

    await node.open();
    
    console.log('After node.open(), pool version:', node.pool.options.version);
    
    await node.connect();
    
    // Explicitly start sync (this might not be automatic for full nodes)
    await node.startSync();
    console.log('✅ Sync started! Waiting for blocks...');
    
    // Enhanced debugging for sync progress
    node.chain.on('connect', (entry, block) => {
      console.log(`🎉 BLOCK CONNECTED! Height=${entry.height} Hash=${entry.hash.toString('hex').slice(0, 16)}...`);
    });

    node.chain.on('disconnect', (entry, block) => {
      console.log(`⚠️  BLOCK DISCONNECTED: Height=${entry.height}`);
    });
    
    node.chain.on('block', (block, entry) => {
      console.log(`📥 Block received for validation: Height=${entry ? entry.height : '?'}`);
    });
    
    node.chain.on('error', (err) => {
      console.error(`❌ Chain error:`, err.message);
    });

    node.on('peer connect', (peer) => {
      console.log(`🔗 Peer connected: ${peer.hostname()}`);
    });

    node.pool.on('peer close', (peer) => {
      console.log(`❌ Peer disconnected: ${peer.hostname()}`);
      if (peer.error && peer.error()) {
        const err = peer.error();
        console.log(`   Error: ${err.message || err}`);
        if (err.stack) console.log(err.stack);
      }
    });

    // Debug: Watch for getheaders/getblocks messages
    node.pool.on('packet', (packet, peer) => {
      if (packet.cmd === 'getheaders' || packet.cmd === 'getblocks') {
        console.log(`📤 Sending ${packet.cmd} to ${peer.hostname()}`);
      }
      if (packet.cmd === 'headers' || packet.cmd === 'inv' || packet.cmd === 'block') {
        console.log(`📥 Received ${packet.cmd} from ${peer.hostname()} (${packet.items ? packet.items.length : 1} items)`);
      }
    });

    // Log sync status every 10 seconds
    setInterval(() => {
      const height = node.chain.height;
      const progress = node.chain.getProgress();
      console.log(`📊 SYNC STATUS: Height=${height} Progress=${(progress * 100).toFixed(2)}% Peers=${node.pool.peers.size()}`);
    }, 10000);

  } catch (e) {
    console.error('Startup error:', e.stack);
  }
  
  // Catch unhandled errors
  process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
    if (reason && reason.stack) {
      console.error(reason.stack);
    }
  });
  
  process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
    if (error.stack) {
      console.error(error.stack);
    }
  });
  
  // Add error handling to the node's socket layer
  node.pool.on('error', (err) => {
    console.error('Pool error:', err);
    if (err.stack) {
      console.error(err.stack);
    }
  });
})();