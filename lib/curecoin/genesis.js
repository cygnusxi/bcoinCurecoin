'use strict';

/**
 * Curecoin mainnet genesis construction and network application.
 */

const bcoin = require('../bcoin');

const Block = bcoin.Block;
const TX = bcoin.TX;
const Input = bcoin.Input;
const Output = bcoin.Output;
const Script = bcoin.Script;

const MAINNET_GENESIS_DISPLAY =
  '00000ce427729d5393dbf9f464e7a1d2c039e393e881f93448516b1530b688fc';

const GENESIS_TIME = 1398151422;
const GENESIS_BITS = 0x1e0fffff;
const GENESIS_NONCE = 25338;
const GENESIS_COMMENT = 'text:curecoin genesis block';
const COINBASE_MOTTO =
  'This Blind Man Can Show You How To Look On The Bright Side.';

/**
 * Build the Curecoin mainnet genesis block (header + coinbase).
 * @returns {Block}
 */
function buildMainnetGenesisBlock() {
  const genesis = new Block();
  genesis.version = 1;
  genesis.time = GENESIS_TIME;
  genesis.bits = GENESIS_BITS;
  genesis.nonce = GENESIS_NONCE;
  genesis.prevBlock = Buffer.alloc(32, 0);

  const tx = new TX();
  tx.version = 1;
  tx.time = GENESIS_TIME;
  tx.locktime = 0;
  tx.comment = GENESIS_COMMENT;

  const input = new Input();
  input.prevout.hash = Buffer.alloc(32, 0);
  input.prevout.index = 0xffffffff;
  input.sequence = 0xffffffff;

  const script = new Script();
  script.pushInt(486604799);
  script.pushInt(9999);
  script.pushData(Buffer.from(COINBASE_MOTTO, 'ascii'));
  script.compile();
  input.script = script;

  tx.inputs.push(input);

  const output = new Output();
  output.value = 0;
  output.script = new Script();
  output.script.compile();
  tx.outputs.push(output);

  tx.refresh();
  genesis.txs.push(tx);

  genesis.merkleRoot = genesis.createMerkleRoot();
  genesis.refresh();

  return genesis;
}

/**
 * Display-order block hash (explorer style).
 * @param {Block} block
 * @returns {string}
 */
function displayBlockHash(block) {
  return block.hash().reverse().toString('hex');
}

/**
 * Validate genesis, optionally apply to network, exit on failure.
 * @param {Object} cure - Network instance from Network.get('curecoin')
 * @param {Object} [options]
 * @param {Object} [options.telemetry] - createTelemetry().emit
 * @param {boolean} [options.exitOnFail=true]
 * @returns {{ ok: boolean, genesis: Block, calculated: string }}
 */
function applyGenesisToNetwork(cure, options = {}) {
  const { telemetry } = options;
  const exitOnFail = options.exitOnFail !== false;

  const genesis = buildMainnetGenesisBlock();
  const calculated = displayBlockHash(genesis);
  const ok = calculated === MAINNET_GENESIS_DISPLAY;

  console.log('--- GENESIS CHECK ---');
  console.log('Calculated (display order):', calculated);
  console.log('Expected:                  ', MAINNET_GENESIS_DISPLAY);
  console.log('Match:', ok ? '✅ YES' : '❌ NO');
  console.log('---------------------');

  if (telemetry) {
    telemetry.emit({
      event: 'genesis_check',
      ok,
      calculated,
      expected: MAINNET_GENESIS_DISPLAY
    });
  }

  if (ok) {
    cure.genesis.hash = genesis.hash();
    cure.genesisBlock = genesis.toRaw().toString('hex');
  } else if (exitOnFail) {
    console.error(
      'Refusing to overwrite network genesis — fix coinbase or use networks.js defaults.'
    );
    process.exit(1);
  }

  return { ok, genesis, calculated };
}

exports.MAINNET_GENESIS_DISPLAY = MAINNET_GENESIS_DISPLAY;
exports.buildMainnetGenesisBlock = buildMainnetGenesisBlock;
exports.displayBlockHash = displayBlockHash;
exports.applyGenesisToNetwork = applyGenesisToNetwork;