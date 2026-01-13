'use strict';

const bcoin = require('./lib/bcoin');
const Network = bcoin.Network;

// 1. Get the pre-configured Curecoin network
const cure = Network.get('curecoin');

// --- THE FIX: Force Protocol Version 60009 ---
// This tells bcoin to omit the modern "Relay" flag from the handshake,
// preventing the peer from banning us for "malformed packets".
cure.src = 60009; 
// ---------------------------------------------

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
cure.genesis = genesis.toRaw();
cure.genesisBlock = genesis.toRaw().toString('hex');

console.log('--- GENESIS CHECK ---');
console.log('Calculated:', genesis.hash().toString('hex'));
console.log('Expected:  ', '00000ce427729d5393dbf9f464e7a1d2c039e393e881f93448516b1530b688fc');
console.log('---------------------');

// 4. Start Node
const node = new bcoin.SPVNode({
  network: 'curecoin', 
  db: 'leveldb',
  prefix: './data',
  memory: false,
  workers: true,
  logLevel: 'debug' // Debug mode on to watch the handshake
});

(async () => {
  try {
    const fs = require('fs');
    if (!fs.existsSync('./data/curecoin/spvchain')) {
        fs.mkdirSync('./data/curecoin/spvchain', { recursive: true });
    }

    await node.open();
    await node.connect();
    
    node.on('peer connect', (peer) => {
      console.log(`Connected to peer: ${peer.hostname()}`);
    });

    node.on('packet', (packet) => {
      // Log when we receive a Verack (Handshake complete!)
      if (packet.type === 'verack' || packet.cmd === 'verack') {
        console.log('✅ HANDSHAKE COMPLETE! Received verack.');
      }
    });

  } catch (e) {
    console.error('Startup error:', e.stack);
  }
})();