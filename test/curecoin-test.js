/* eslint-env mocha */
/* eslint prefer-arrow-callback: "off" */

'use strict';

const assert = require('bsert');
const TX = require('../lib/primitives/tx');
const Input = require('../lib/primitives/input');
const Output = require('../lib/primitives/output');
const Outpoint = require('../lib/primitives/outpoint');
const Script = require('../lib/script/script');
const Network = require('../lib/protocol/network');
const bio = require('bufio');

describe('Curecoin', function() {
  describe('Transaction nTime Field', function() {
    it('should create transaction with nTime field', () => {
      const tx = new TX({
        version: 1,
        time: 1398151422
      });

      assert.strictEqual(tx.version, 1);
      assert.strictEqual(tx.time, 1398151422);
      assert.strictEqual(tx.locktime, 0);
      assert.strictEqual(tx.comment, '');
    });

    it('should create transaction with comment field', () => {
      const tx = new TX({
        version: 1,
        time: 1398151422,
        comment: 'text:curecoin genesis block'
      });

      assert.strictEqual(tx.version, 1);
      assert.strictEqual(tx.time, 1398151422);
      assert.strictEqual(tx.comment, 'text:curecoin genesis block');
    });

    it('should serialize and deserialize transaction with nTime', () => {
      const tx = new TX();
      tx.version = 1;
      tx.time = 1398151422;
      tx.locktime = 0;

      // Add a simple coinbase input
      const input = new Input();
      input.prevout = new Outpoint();
      input.script = Script.fromString('OP_0');
      tx.inputs.push(input);

      // Add a simple output
      const output = new Output();
      output.value = 50 * 100000000;
      output.script = Script.fromString('OP_TRUE');
      tx.outputs.push(output);

      // Serialize
      const raw = tx.toRaw();
      assert(Buffer.isBuffer(raw));

      // Deserialize
      const tx2 = TX.fromRaw(raw);
      assert.strictEqual(tx2.version, tx.version);
      assert.strictEqual(tx2.time, tx.time);
      assert.strictEqual(tx2.locktime, tx.locktime);
      assert.strictEqual(tx2.inputs.length, 1);
      assert.strictEqual(tx2.outputs.length, 1);
    });

    it('should serialize and deserialize transaction with comment', () => {
      const tx = new TX();
      tx.version = 1;
      tx.time = 1398151422;
      tx.locktime = 0;
      tx.comment = 'text:curecoin genesis block';

      // Add a simple coinbase input
      const input = new Input();
      input.prevout = new Outpoint();
      input.script = Script.fromString('OP_0');
      tx.inputs.push(input);

      // Add a simple output
      const output = new Output();
      output.value = 50 * 100000000;
      output.script = Script.fromString('OP_TRUE');
      tx.outputs.push(output);

      // Serialize
      const raw = tx.toRaw();
      assert(Buffer.isBuffer(raw));

      // Deserialize
      const tx2 = TX.fromRaw(raw);
      assert.strictEqual(tx2.version, tx.version);
      assert.strictEqual(tx2.time, tx.time);
      assert.strictEqual(tx2.comment, tx.comment);
      assert.strictEqual(tx2.locktime, tx.locktime);
      assert.strictEqual(tx2.inputs.length, 1);
      assert.strictEqual(tx2.outputs.length, 1);
    });

    it('should include nTime in JSON output', () => {
      const tx = new TX({
        version: 1,
        time: 1398151422,
        locktime: 0
      });

      const json = tx.toJSON();
      assert.strictEqual(json.version, 1);
      assert.strictEqual(json.time, 1398151422);
      assert.strictEqual(json.locktime, 0);
    });

    it('should include comment in JSON output', () => {
      const tx = new TX({
        version: 1,
        time: 1398151422,
        locktime: 0,
        comment: 'test comment'
      });

      const json = tx.toJSON();
      assert.strictEqual(json.version, 1);
      assert.strictEqual(json.time, 1398151422);
      assert.strictEqual(json.comment, 'test comment');
      assert.strictEqual(json.locktime, 0);
    });

    it('should parse nTime from JSON', () => {
      const json = {
        version: 1,
        time: 1398151422,
        locktime: 0,
        inputs: [],
        outputs: []
      };

      const tx = TX.fromJSON(json);
      assert.strictEqual(tx.version, 1);
      assert.strictEqual(tx.time, 1398151422);
      assert.strictEqual(tx.locktime, 0);
    });

    it('should parse comment from JSON', () => {
      const json = {
        version: 1,
        time: 1398151422,
        locktime: 0,
        comment: 'test comment',
        inputs: [],
        outputs: []
      };

      const tx = TX.fromJSON(json);
      assert.strictEqual(tx.version, 1);
      assert.strictEqual(tx.time, 1398151422);
      assert.strictEqual(tx.comment, 'test comment');
      assert.strictEqual(tx.locktime, 0);
    });

    it('should clone transaction with nTime', () => {
      const tx1 = new TX({
        version: 1,
        time: 1398151422,
        locktime: 100
      });

      const tx2 = tx1.clone();
      assert.strictEqual(tx2.version, tx1.version);
      assert.strictEqual(tx2.time, tx1.time);
      assert.strictEqual(tx2.locktime, tx1.locktime);
    });

    it('should clone transaction with comment', () => {
      const tx1 = new TX({
        version: 1,
        time: 1398151422,
        locktime: 100,
        comment: 'test comment'
      });

      const tx2 = tx1.clone();
      assert.strictEqual(tx2.version, tx1.version);
      assert.strictEqual(tx2.time, tx1.time);
      assert.strictEqual(tx2.comment, tx1.comment);
      assert.strictEqual(tx2.locktime, tx1.locktime);
    });

    it('should calculate correct size with nTime field', () => {
      const tx = new TX();
      tx.version = 1;
      tx.time = 1398151422;
      tx.locktime = 0;

      // Add a simple coinbase input
      const input = new Input();
      input.prevout = new Outpoint();
      input.script = Script.fromString('OP_0');
      tx.inputs.push(input);

      // Add a simple output
      const output = new Output();
      output.value = 50 * 100000000;
      output.script = Script.fromString('OP_TRUE');
      tx.outputs.push(output);

      const size = tx.getSize();
      const raw = tx.toRaw();
      
      // Size should match the actual serialized length
      assert.strictEqual(size, raw.length);
      
      // Verify the size includes the nTime field (4 bytes)
      // Base size: version(4) + varint(1) + input + varint(1) + output + locktime(4) + time(4)
      assert(size > 0);
    });

    it('should handle nTime in witness transactions', () => {
      const tx = new TX();
      tx.version = 1;
      tx.time = 1398151422;
      tx.locktime = 0;

      // Add input with witness data
      const input = new Input();
      input.prevout = new Outpoint();
      input.script = Script.fromString('OP_0');
      input.witness.push(Buffer.from('test', 'ascii'));
      tx.inputs.push(input);

      // Add output
      const output = new Output();
      output.value = 50 * 100000000;
      output.script = Script.fromString('OP_TRUE');
      tx.outputs.push(output);

      // Serialize with witness
      const raw = tx.toRaw();
      assert(Buffer.isBuffer(raw));

      // Deserialize
      const tx2 = TX.fromRaw(raw);
      assert.strictEqual(tx2.time, tx.time);
      assert(tx2.hasWitness());
    });
  });

  describe('Curecoin Network', function() {
    it('should load curecoin network configuration', () => {
      const network = Network.get('curecoin');
      
      assert.strictEqual(network.type, 'curecoin');
      assert.strictEqual(network.magic, 0xe5e9e8e4);
      assert.strictEqual(network.port, 9911);
      assert.strictEqual(network.rpcPort, 9912);
      assert.strictEqual(network.walletPort, 9913);
    });

    it('should have correct genesis block parameters', () => {
      const network = Network.get('curecoin');
      
      assert.strictEqual(network.genesis.version, 1);
      assert.strictEqual(network.genesis.time, 1398151422);
      assert.strictEqual(network.genesis.bits, 0x1e0fffff);
      assert.strictEqual(network.genesis.nonce, 25338);
      assert.strictEqual(network.genesis.height, 0);
    });

    it('should have correct PoW parameters', () => {
      const network = Network.get('curecoin');
      
      assert.strictEqual(network.pow.bits, 0x1e0fffff);
      assert.strictEqual(network.pow.targetTimespan, 7 * 24 * 60 * 60);
      assert.strictEqual(network.pow.targetSpacing, 10 * 60);
      assert.strictEqual(network.pow.retargetInterval, 1008);
      assert.strictEqual(network.pow.targetReset, false);
      assert.strictEqual(network.pow.noRetargeting, false);
    });

    it('should have correct address prefixes', () => {
      const network = Network.get('curecoin');
      
      assert.strictEqual(network.addressPrefix.pubkeyhash, 0x1c);
      assert.strictEqual(network.addressPrefix.scripthash, 0x05);
      assert.strictEqual(network.addressPrefix.bech32, 'cure');
    });

    it('should have correct key prefixes', () => {
      const network = Network.get('curecoin');
      
      assert.strictEqual(network.keyPrefix.privkey, 0x80);
      assert.strictEqual(network.keyPrefix.xpubkey, 0x0488b21e);
      assert.strictEqual(network.keyPrefix.xprivkey, 0x0488ade4);
      assert.strictEqual(network.keyPrefix.xpubkey58, 'xpub');
      assert.strictEqual(network.keyPrefix.xprivkey58, 'xprv');
    });
  });

  describe('Transaction Serialization Format', function() {
    it('should serialize nTime after locktime', () => {
      const tx = new TX();
      tx.version = 0x01020304;
      tx.time = 0x05060708;
      tx.locktime = 0x090a0b0c;

      // Add minimal input and output
      const input = new Input();
      input.prevout = new Outpoint();
      input.script = Script.fromString('OP_0');
      tx.inputs.push(input);

      const output = new Output();
      output.value = 1000;
      output.script = Script.fromString('OP_TRUE');
      tx.outputs.push(output);

      const raw = tx.toRaw();
      const br = bio.read(raw);

      // Read version
      const version = br.readU32();
      assert.strictEqual(version, 0x01020304);

      // Skip inputs
      const inCount = br.readVarint();
      assert.strictEqual(inCount, 1);
      for (let i = 0; i < inCount; i++) {
        br.readBytes(36); // prevout
        const scriptLen = br.readVarint();
        br.readBytes(scriptLen); // script
        br.readU32(); // sequence
      }

      // Skip outputs
      const outCount = br.readVarint();
      assert.strictEqual(outCount, 1);
      for (let i = 0; i < outCount; i++) {
        br.readI64(); // value
        const scriptLen = br.readVarint();
        br.readBytes(scriptLen); // script
      }

      // Read locktime
      const locktime = br.readU32();
      assert.strictEqual(locktime, 0x090a0b0c);

      // Read nTime (should be after locktime)
      const time = br.readU32();
      assert.strictEqual(time, 0x05060708);
    });
  });
});
