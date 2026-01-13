'use strict';

const bcoin = require('./lib/bcoin');
const Network = bcoin.Network;

// 1. Setup the Curecoin Network Object manually
const curecoinParams = {
  type: 'curecoin',
  alias: 'cure',
  magic: 0xe5e9e8e4,
  port: 9911,
  rpcPort: 9912,
  addressPrefix: { pubkeyhash: 28, scripthash: 5 },
  keyPrefix: { xpubkey: 0x0488b21e, xprivkey: 0x0488ade4, coinType: 28 },
  seeds: ['138.197.211.36', 'seed.peercoin.net', 'seed2.peercoin.net'],
  
  // --- THE FIX: Add these empty arrays ---
  deploys: [],
  checkpoints: [],
  // ---------------------------------------

  // POW Settings
  pow: {
    targetSpacing: 4 * 60,
    targetTimespan: 4 * 60 * 60,
    limit: null // Set below to avoid BN errors
  }
};

// 2. Register the Network
Network.networks.curecoin = new Network(curecoinParams);
const cure = Network.networks.curecoin;

// 3. Fix the Big Number (Steal from mainnet to ensure type safety)
const main = Network.get('main');
const BN = main.pow.limit.constructor;
cure.pow.limit = new BN('00000000ffffffffffffffffffffffffffffffffffffffffffffffffffffffff', 'hex');

// 4. Build Genesis Block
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
script.pushInt(486604799); // Bits
script.pushInt(9999);      // Nonce (Matches C++ source)
script.pushData(Buffer.from('This Blind Man Can Show You How To Look On The Bright Side.', 'ascii'));
input.script = script;

tx.inputs.push(input);

const output = new bcoin.Output();
output.value = 0;
output.script = new bcoin.Script();
tx.outputs.push(output);

tx.refresh();
genesis.txs.push(tx);
genesis.refresh();

// Inject Genesis into Network
cure.genesis = genesis.toRaw();
cure.genesisBlock = genesis;

console.log('--- GENESIS CHECK ---');
console.log('Calculated:', genesis.hash().toString('hex'));
console.log('Expected:  ', '00000ce427729d5393dbf9f464e7a1d2c039e393e881f93448516b1530b688fc');
console.log('---------------------');

// 5. Start Node
const node = new bcoin.SPVNode({
  network: 'curecoin',
  db: 'leveldb',
  prefix: './data',
  memory: false,
  workers: true,
  logLevel: 'info'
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

  } catch (e) {
    console.error('Startup error:', e.stack);
  }
})();