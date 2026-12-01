'use strict';

const path = require('path');
const fs = require('fs');
const bcoin = require('../lib/bcoin');
const TX = require('../lib/primitives/tx');
const Script = require('../lib/script/script');

const hexPath = process.argv[2] || path.join(
  __dirname,
  '../logs/tx-0fb56c86c13c6cb564493d915441e8833417bbb9c6f3664909e00fef85164f04.hex'
);
const dataDir = process.env.CURE_DATA_PREFIX || 'data-cure4';
const dataPrefix = path.resolve(__dirname, '..', dataDir);

async function main() {
  const hex = fs.readFileSync(hexPath, 'utf8').trim();
  const tx = TX.fromRaw(Buffer.from(hex, 'hex'));

  const node = new bcoin.FullNode({
    network: 'curecoin',
    db: 'leveldb',
    prefix: dataPrefix,
    memory: false,
    workers: false,
    listen: false,
    web: false,
    wallet: false,
    logLevel: 'error',
    indexTX: false,
    indexAddress: false
  });

  await node.open();
  try {
    const view = await node.mempool.getCoinView(tx);
    const flags = Script.flags.STANDARD_VERIFY_FLAGS;
    const mand = Script.flags.MANDATORY_VERIFY_FLAGS;

    const prev = tx.inputs[0].prevout;
    const coin = view.getOutput(prev);
    console.log('prevout', prev.hash.toString('hex'), prev.index);
    console.log('coin', coin ? coin.value : null, coin && coin.script.toString('hex'));
    console.log('flags', flags, 'mandatory', mand);
    console.log('verify standard', tx.verify(view, flags));
    console.log('verify mandatory', tx.verify(view, mand));

    try {
      await node.mempool.insertTX(tx, -1);
      console.log('mempool insert: OK');
    } catch (e) {
      console.log('mempool insert:', e.message);
    }
  } finally {
    await node.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});