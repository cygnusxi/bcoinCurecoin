/* eslint-env mocha */
/* eslint prefer-arrow-callback: "off" */

'use strict';

const assert = require('bsert');
const {
  buildMainnetGenesisBlock,
  displayBlockHash,
  MAINNET_GENESIS_DISPLAY
} = require('../lib/curecoin/genesis');
const {
  applyExtraCheckpoints,
  CHECKPOINTS_DISPLAY,
  HEADER_LAST_CHECKPOINT
} = require('../lib/curecoin/checkpoints');
const Network = require('../lib/protocol/network');

describe('Curecoin genesis', function() {
  it('mainnet genesis block hash matches official display hash', () => {
    const block = buildMainnetGenesisBlock();
    const display = displayBlockHash(block);
    assert.strictEqual(display, MAINNET_GENESIS_DISPLAY);
  });

  it('mainnet genesis serializes as full block (not header-only stub)', () => {
    const block = buildMainnetGenesisBlock();
    const raw = block.toRaw();
    assert(raw.length > 80, 'genesis block must include coinbase transaction bytes');
    assert(block.txs.length >= 1);
    assert.strictEqual(block.txs[0].comment, 'text:curecoin genesis block');
  });
});

describe('Curecoin checkpoints', function() {
  it('keeps header sync cap at block 1 but verifies block 1170000', () => {
    const cure = Network.get('curecoin');
    applyExtraCheckpoints(cure);

    assert.strictEqual(cure.lastCheckpoint, HEADER_LAST_CHECKPOINT);
    assert(cure.checkpointMap[1170000]);
    assert.strictEqual(cure.checkpoints.length, 1);
    assert.strictEqual(cure.checkpoints[0].height, 1);
    assert.strictEqual(
      cure.checkpoints[0].hash.reverse().toString('hex'),
      CHECKPOINTS_DISPLAY[1]
    );
  });
});