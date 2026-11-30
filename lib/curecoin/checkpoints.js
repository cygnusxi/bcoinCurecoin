'use strict';

/**
 * Curecoin checkpoint helpers (display hex -> internal Buffer, merge into network).
 */

/** Display-order block hashes (explorer / cure2.js). */
const CHECKPOINTS_DISPLAY = {
  1: '000000002f4984003de245a1666d8a8271ddf4236cf190bb9a2595dc4e7d4696',
  1170000: 'c29686c1166350c35b0d25e40d5ee614dd03056e2b9738e3f5803e79f01ed83a'
};

/**
 * bcoin headers-first sync only runs up to this height, then switches to getblocks.
 * Higher entries in CHECKPOINTS_DISPLAY are verify-only (checkpointMap).
 */
const HEADER_LAST_CHECKPOINT = 1;

/**
 * Convert explorer/display block hash hex to internal hash buffer (bcoin convention).
 * @param {string} displayHex
 * @returns {Buffer}
 */
function hashFromDisplay(displayHex) {
  return Buffer.from(displayHex, 'hex').reverse();
}

function cmpCheckpoint(a, b) {
  return a.height - b.height;
}

/**
 * Merge extra checkpoints into curecoin network and rebuild sorted checkpoint list.
 * @param {Object} cure - Network instance
 */
function applyExtraCheckpoints(cure) {
  if (!cure.checkpointMap)
    cure.checkpointMap = {};

  for (const key of Object.keys(CHECKPOINTS_DISPLAY)) {
    const height = Number(key);
    const display = CHECKPOINTS_DISPLAY[key];
    cure.checkpointMap[height] = hashFromDisplay(display);
  }

  cure.lastCheckpoint = HEADER_LAST_CHECKPOINT;

  cure.checkpoints = [];
  for (const h of Object.keys(cure.checkpointMap)) {
    const height = Number(h);
    if (height > HEADER_LAST_CHECKPOINT)
      continue;
    const hash = cure.checkpointMap[height];
    cure.checkpoints.push({ hash, height });
  }
  cure.checkpoints.sort(cmpCheckpoint);
}

exports.CHECKPOINTS_DISPLAY = CHECKPOINTS_DISPLAY;
exports.HEADER_LAST_CHECKPOINT = HEADER_LAST_CHECKPOINT;
exports.hashFromDisplay = hashFromDisplay;
exports.applyExtraCheckpoints = applyExtraCheckpoints;