'use strict';

/**
 * Compare bcoinCurecoin network/tx constants with Curecoin Core sources.
 * Default Core path: ../CurecoinSource/src (sibling of this repo).
 *
 * Usage: node scripts/compare-curecore.js [path/to/CurecoinSource/src]
 */

const fs = require('fs');
const path = require('path');
const Network = require('../lib/protocol/network').get('curecoin');
const Script = require('../lib/script/script');
const policy = require('../lib/protocol/policy');

const coreSrc = process.argv[2]
  || path.resolve(__dirname, '../../CurecoinSource/src');

function wireMagicToU32(bytes) {
  return (bytes[0] & 0xff)
    | ((bytes[1] & 0xff) << 8)
    | ((bytes[2] & 0xff) << 16)
    | ((bytes[3] & 0xff) << 24) >>> 0;
}

function fmtU32(n) {
  return '0x' + (n >>> 0).toString(16).padStart(8, '0');
}

function readCore() {
  const util = fs.readFileSync(path.join(coreSrc, 'util.h'), 'utf8');
  const mainH = fs.readFileSync(path.join(coreSrc, 'main.h'), 'utf8');
  const mainCpp = fs.readFileSync(path.join(coreSrc, 'main.cpp'), 'utf8');

  const coin = /COIN\s*=\s*(\d+)/.exec(util);
  const minFee = /MIN_TX_FEE\s*=\s*([^;]+);/.exec(mainH);

  // Mainnet definition (not testnet assignments inside SelectParams).
  const magic = /unsigned char pchMessageStart\[4\]\s*=\s*\{\s*(0x[0-9a-fA-F]+),\s*(0x[0-9a-fA-F]+),\s*(0x[0-9a-fA-F]+),\s*(0x[0-9a-fA-F]+)\s*\}/.exec(mainCpp);

  let magicBytes = null;
  let magicU32 = null;
  if (magic) {
    magicBytes = [
      parseInt(magic[1], 16),
      parseInt(magic[2], 16),
      parseInt(magic[3], 16),
      parseInt(magic[4], 16)
    ];
    magicU32 = wireMagicToU32(magicBytes);
  }

  return {
    COIN: coin ? Number(coin[1]) : null,
    MIN_TX_FEE_expr: minFee ? minFee[1].trim() : null,
    magicBytes,
    magicU32
  };
}

function main() {
  if (!fs.existsSync(coreSrc)) {
    console.error('Core src not found:', coreSrc);
    console.error('Clone CurecoinSource next to bcoinCurecoin or pass a path.');
    process.exit(1);
  }

  const core = readCore();
  const coreMinFee = core.COIN ? Math.floor(0.0001 * core.COIN) : null;
  const localMagic = Network.magic >>> 0;

  const rows = [
    {
      field: 'COIN (base units)',
      core: core.COIN,
      local: 1000000,
      ok: core.COIN === 1000000,
      note: 'send-curecoin uses amount*1e6'
    },
    {
      field: 'MIN_RELAY (mempool)',
      core: coreMinFee,
      local: Network.minRelay,
      ok: coreMinFee === Network.minRelay,
      note: 'networks.js minRelay (used by mempool)'
    },
    {
      field: 'P2P magic (LE uint32)',
      core: core.magicU32 != null ? fmtU32(core.magicU32) : null,
      local: fmtU32(localMagic),
      ok: fmtU32(core.magicU32) === fmtU32(localMagic),
      note: core.magicBytes
        ? `wire bytes [${core.magicBytes.map(b => '0x' + b.toString(16)).join(', ')}]`
        : 'parse error'
    },
    {
      field: 'P2P port',
      core: 9911,
      local: Network.port,
      ok: Network.port === 9911,
      note: 'mainnet'
    },
    {
      field: 'RPC port',
      core: 9912,
      local: Network.rpcPort,
      ok: Network.rpcPort === 9912,
      note: 'curenode http'
    },
    {
      field: 'policy.MIN_RELAY (global)',
      core: coreMinFee,
      local: policy.MIN_RELAY,
      ok: null,
      note: policy.MIN_RELAY !== Network.minRelay
        ? 'mempool uses network.minRelay, not this default'
        : 'same'
    },
    {
      field: 'STANDARD_VERIFY_FLAGS',
      core: '(Core policy flags)',
      local: String(Script.flags.STANDARD_VERIFY_FLAGS),
      ok: null,
      note: 'bcoin bitmask; not 1:1 with Core enum'
    }
  ];

  console.log('Core source:', coreSrc);
  console.log('');
  console.log('Field\tCore\tLocal\tStatus\tNote');
  for (const r of rows) {
    const status = r.ok === true ? 'OK' : (r.ok === false ? 'DIFF' : 'INFO');
    console.log(`${r.field}\t${r.core}\t${r.local}\t[${status}]\t${r.note}`);
  }

  console.log('\nCTransaction wire order (Core main.h IMPLEMENT_SERIALIZE):');
  console.log('  nVersion, nTime, vin, vout, nLockTime, strTxComment');
  console.log('Local writeNormal (lib/primitives/tx.js): same order; empty strTxComment = compactSize 0.');
  console.log('Legacy sighash: nVersion, nTime, …, locktime; strTxComment (empty=varint 0); hashType.');
}

main();