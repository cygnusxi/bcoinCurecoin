'use strict';

const fs = require('fs');
const path = require('path');

/**
 * JSONL telemetry for Curecoin node runners (parse-friendly troubleshooting).
 * Enable with CURE_LOG_JSON=1
 * Optional CURE_LOG_FILE (default: logs/curecoin-events.jsonl)
 */

function isEnabled() {
  return process.env.CURE_LOG_JSON === '1';
}

function resolveLogFile() {
  if (process.env.CURE_LOG_FILE)
    return path.resolve(process.env.CURE_LOG_FILE);

  return path.resolve(__dirname, '..', '..', 'logs', 'curecoin-events.jsonl');
}

/**
 * @param {Object} [options]
 * @param {string} [options.script='curenode']
 * @returns {{ emit: function(Object): void, enabled: boolean }}
 */
function createTelemetry(options = {}) {
  const script = options.script || 'curenode';
  const enabled = isEnabled();
  const logFile = enabled ? resolveLogFile() : null;

  if (enabled) {
    const dir = path.dirname(logFile);
    if (!fs.existsSync(dir))
      fs.mkdirSync(dir, { recursive: true });
  }

  function emit(payload) {
    if (!enabled)
      return;

    const record = {
      ts: new Date().toISOString(),
      script,
      ...payload
    };

    const line = JSON.stringify(record);

    try {
      fs.appendFileSync(logFile, line + '\n', 'utf8');
    } catch (e) {
      process.stderr.write(`CURE_JSON={"event":"telemetry_error","message":${JSON.stringify(e.message)}}\n`);
    }

    process.stderr.write(`CURE_JSON=${line}\n`);
  }

  return { emit, enabled, logFile };
}

exports.createTelemetry = createTelemetry;
exports.isEnabled = isEnabled;