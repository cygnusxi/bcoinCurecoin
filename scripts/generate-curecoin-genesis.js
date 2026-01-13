#!/usr/bin/env node

'use strict';

/**
 * Generate Curecoin Genesis Block
 * This script creates the genesis block for Curecoin with the proper
 * coinbase transaction containing nTime field.
 */

const TX = require('../lib/primitives/tx');
const Block = require('../lib/primitives/block');
const Script = require('../lib/script/script');
const Input = require('../lib/primitives/input');
const Output = require('../lib/primitives/output');
const Outpoint = require('../lib/primitives/outpoint');
const {opcodes} = require('../lib/script/common');

// Curecoin Genesis Block Parameters
const GENESIS_VERSION = 1;
const GENESIS_TIME = 1398151422;
const GENESIS_BITS = 0x1e0fffff;
const GENESIS_NONCE = 25338;

// Genesis Coinbase Script Data
const BITS_COMPACT = 486604799; // 0x1d00ffff
const EXTRA_NONCE = 9999;
const COINBASE_TEXT = 'This Blind Man Can Show You How To Look On The Bright Side.';

// Create the coinbase transaction
function createGenesisCoinbase() {
  const tx = new TX();
  
  tx.version = 1;
  tx.time = GENESIS_TIME;
  tx.comment = 'text:curecoin genesis block';
  
  // Create coinbase input
  const input = new Input();
  input.prevout = new Outpoint();
  
  // Build the scriptSig: bits (4 bytes) + nonce (2 bytes) + text
  const bw = require('bufio').write(4 + 2 + 1 + COINBASE_TEXT.length);
  bw.writeU32LE(BITS_COMPACT);
  bw.writeU16LE(EXTRA_NONCE);
  bw.writeU8(COINBASE_TEXT.length);
  bw.writeString(COINBASE_TEXT, 'ascii');
  
  input.script = Script.fromRaw(bw.render());
  input.sequence = 0xffffffff;
  
  tx.inputs.push(input);
  
  // Create coinbase output (50 coins)
  const output = new Output();
  output.value = 50 * 100000000; // 50 coins in satoshis
  
  // Standard P2PKH output script
  // Using a placeholder public key (should be replaced with actual key)
  const pubkey = Buffer.alloc(65, 0x04);
  const script = new Script();
  script.pushData(pubkey);
  script.push(opcodes.OP_CHECKSIG);
  script.compile();
  
  output.script = script;
  
  tx.outputs.push(output);
  
  tx.locktime = 0;
  
  return tx;
}

// Create the genesis block
function createGenesisBlock() {
  const block = new Block();
  
  block.version = GENESIS_VERSION;
  block.prevBlock = Buffer.alloc(32, 0x00);
  block.time = GENESIS_TIME;
  block.bits = GENESIS_BITS;
  block.nonce = GENESIS_NONCE;
  
  // Add coinbase transaction
  const coinbase = createGenesisCoinbase();
  block.txs.push(coinbase);
  
  // Calculate merkle root
  block.merkleRoot = block.createMerkleRoot();
  
  return block;
}

// Main execution
const genesisBlock = createGenesisBlock();

console.log('Curecoin Genesis Block:');
console.log('=======================');
console.log('');
console.log('Block Hash:', genesisBlock.rhash());
console.log('Merkle Root:', genesisBlock.merkleRoot.toString('hex'));
console.log('Version:', genesisBlock.version);
console.log('Time:', genesisBlock.time);
console.log('Bits:', '0x' + genesisBlock.bits.toString(16));
console.log('Nonce:', genesisBlock.nonce);
console.log('');
console.log('Coinbase Transaction:');
console.log('  Version:', genesisBlock.txs[0].version);
console.log('  Time:', genesisBlock.txs[0].time);
console.log('  Comment:', genesisBlock.txs[0].comment);
console.log('  Hash:', genesisBlock.txs[0].rhash());
console.log('');
console.log('Serialized Block (hex):');
console.log(genesisBlock.toRaw().toString('hex'));
console.log('');
console.log('Block size:', genesisBlock.getSize(), 'bytes');
