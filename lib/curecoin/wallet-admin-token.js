'use strict';

const fs = require('fs');
const path = require('path');

const FILENAME = '.wallet-admin-token';

function tokenFilePath(dataPrefix) {
  return path.resolve(dataPrefix, FILENAME);
}

function writeWalletAdminToken(dataPrefix, tokenHex) {
  const file = tokenFilePath(dataPrefix);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${tokenHex.trim()}\n`, { encoding: 'utf8', mode: 0o600 });
}

function readWalletAdminToken(dataPrefix) {
  const fromEnv = process.env.CURE_WALLET_ADMIN_TOKEN;
  if (fromEnv && fromEnv.trim())
    return fromEnv.trim();

  if (!dataPrefix)
    return null;

  const file = tokenFilePath(dataPrefix);
  if (!fs.existsSync(file))
    return null;

  return fs.readFileSync(file, 'utf8').trim();
}

function appendWalletToken(reqPath, tokenHex) {
  if (!tokenHex)
    return reqPath;
  const sep = reqPath.includes('?') ? '&' : '?';
  return `${reqPath}${sep}token=${encodeURIComponent(tokenHex)}`;
}

exports.FILENAME = FILENAME;
exports.writeWalletAdminToken = writeWalletAdminToken;
exports.readWalletAdminToken = readWalletAdminToken;
exports.appendWalletToken = appendWalletToken;