#!/usr/bin/env node
'use strict';

/**
 * Parse Curecoin transaction hex (version, nTime, vin, vout, locktime, comment).
 * Usage:
 *   node scripts/parse-tx-hex.js <hex>
 *   node scripts/parse-tx-hex.js --compare <hexA> <hexB>
 */

const TX = require('../lib/primitives/tx');
const consensus = require('../lib/protocol/consensus');

function cure(value) {
  return (value / consensus.COIN).toFixed(6);
}

function summarize(hex, label) {
  const tx = TX.fromRaw(hex, 'hex');
  const raw = tx.toRaw();

  const out = {
    label: label || 'tx',
    hashDisplay: tx.rhash(),
    hashInternal: tx.hash('hex'),
    version: tx.version,
    nTime: tx.time,
    locktime: tx.locktime,
    comment: tx.comment,
    vin: tx.inputs.length,
    vout: tx.outputs.length,
    size: raw.length,
    outputs: tx.outputs.map((o, i) => ({
      index: i,
      value: o.value,
      cure: cure(o.value),
      address: o.getAddress() ? o.getAddress().toString() : null
    }))
  };

  return { tx, out, hex: raw.toString('hex') };
}

function printSummary(s) {
  const o = s.out;
  console.log(`\n=== ${o.label} ===`);
  console.log(`hash (display):  ${o.hashDisplay}`);
  console.log(`hash (internal): ${o.hashInternal}`);
  console.log(`version:         ${o.version}`);
  console.log(`nTime:           ${o.nTime} (${new Date(o.nTime * 1000).toISOString()})`);
  console.log(`locktime:        ${o.locktime}`);
  console.log(`comment:         ${JSON.stringify(o.comment)} (len=${(o.comment || '').length})`);
  console.log(`vin / vout:      ${o.vin} / ${o.vout}`);
  console.log(`size:            ${o.size} bytes`);
  for (const out of o.outputs) {
    console.log(`  out[${out.index}] ${out.cure} CURE  ${out.address || 'non-standard'}`);
  }
  console.log(`raw hex:\n${s.hex}`);
}

function compare(a, b) {
  const sa = summarize(a, 'A');
  const sb = summarize(b, 'B');

  printSummary(sa);
  printSummary(sb);

  const fields = [
    ['version', sa.out.version, sb.out.version],
    ['nTime', sa.out.nTime, sb.out.nTime],
    ['locktime', sa.out.locktime, sb.out.locktime],
    ['comment', sa.out.comment, sb.out.comment],
    ['vin', sa.out.vin, sb.out.vin],
    ['vout', sa.out.vout, sb.out.vout],
    ['size', sa.out.size, sb.out.size],
    ['hex equal', sa.hex === sb.hex, sa.hex === sb.hex]
  ];

  console.log('\n=== Compare ===');
  for (const [name, va, vb] of fields) {
    const same = va === vb;
    console.log(`${same ? '  ' : '!!'} ${name}: ${va} vs ${vb}`);
  }

  if (sa.hex !== sb.hex) {
  const minLen = Math.min(sa.hex.length, sb.hex.length);
    let firstDiff = -1;
    for (let i = 0; i < minLen; i += 2) {
      if (sa.hex.slice(i, i + 2) !== sb.hex.slice(i, i + 2)) {
        firstDiff = i / 2;
        break;
      }
    }
    if (firstDiff >= 0)
      console.log(`First byte offset diff: ${firstDiff} (hex offset ${firstDiff * 2})`);
    else if (sa.hex.length !== sb.hex.length)
      console.log(`Length diff: ${sa.out.size} vs ${sb.out.size} bytes`);
  }
}

function main() {
  const argv = process.argv.slice(2);

  if (argv[0] === '--compare' && argv.length >= 3) {
    compare(argv[1].trim(), argv[2].trim());
    return;
  }

  if (argv.length < 1 || argv[0] === '-h' || argv[0] === '--help') {
    console.log('Usage: node scripts/parse-tx-hex.js <hex>');
    console.log('       node scripts/parse-tx-hex.js --compare <hexA> <hexB>');
    process.exit(argv.length < 1 ? 1 : 0);
  }

  printSummary(summarize(argv.join('').replace(/\s/g, ''), 'tx'));
}

main();