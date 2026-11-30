'use strict';

const fs = require('fs');
const path = require('path');

function isTxLogEnabled() {
  return process.env.CURE_LOG_TX === '1';
}

function resolveTxLogFile() {
  if (process.env.CURE_TX_LOG_FILE)
    return path.resolve(process.env.CURE_TX_LOG_FILE);

  return path.resolve(__dirname, '..', '..', 'logs', 'curecoin-tx.jsonl');
}

function ensureLogDir(logFile) {
  const dir = path.dirname(logFile);
  if (!fs.existsSync(dir))
    fs.mkdirSync(dir, { recursive: true });
}

/**
 * Log a signed transaction payload for wire-format debugging.
 * Enable with CURE_LOG_TX=1
 * @param {string} event - e.g. wallet_send, node_relay
 * @param {module:primitives.TX} tx
 * @param {Object} [extra]
 */
function logTxEvent(event, tx, extra = {}) {
  if (!isTxLogEnabled())
    return;

  const raw = tx.toRaw();
  const hex = raw.toString('hex');

  const record = {
    ts: new Date().toISOString(),
    event,
    hashDisplay: tx.rhash(),
    hashInternal: tx.hash('hex'),
    version: tx.version,
    nTime: tx.time,
    locktime: tx.locktime,
    comment: tx.comment || '',
    commentLen: (tx.comment || '').length,
    vin: tx.inputs.length,
    vout: tx.outputs.length,
    size: raw.length,
    hex,
    ...extra
  };

  const logFile = resolveTxLogFile();
  const line = JSON.stringify(record);

  try {
    ensureLogDir(logFile);
    fs.appendFileSync(logFile, line + '\n', 'utf8');
  } catch (e) {
    process.stderr.write(
      `CURE_TX_JSON={"event":"tx_log_error","message":${JSON.stringify(e.message)}}\n`
    );
  }

  process.stderr.write(`CURE_TX_JSON=${line}\n`);
}

exports.isTxLogEnabled = isTxLogEnabled;
exports.logTxEvent = logTxEvent;