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
// Note: genesisBlock must be a hex string, genesis must be a Buffer
cure.genesis = genesis.toRaw();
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
  logLevel: 'debug',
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
    
    node.on('peer connect', (peer) => {
      console.log(`Connected to peer: ${peer.hostname()}`);
    });

  } catch (e) {
    console.error('Startup error:', e.stack);
  }
})();