#!/usr/bin/env node

/**
 * Reset/delete corrupted wallet database
 */

const fs = require('fs');
const path = require('path');

const WALLET_PATH = path.join(__dirname, 'data', 'curecoin', 'wallet');

function resetWallet() {
  console.log('=== WALLET RESET TOOL ===\n');

  console.log(`Wallet path: ${WALLET_PATH}`);

  // Check if wallet path exists
  if (!fs.existsSync(WALLET_PATH)) {
    console.log('❌ Wallet path does not exist');
    return;
  }

  // Check if node is running (we shouldn't delete while it's running)
  console.log('Checking if node is running...');
  try {
    const { execSync } = require('child_process');
    const result = execSync('Get-Process node -ErrorAction SilentlyContinue', { encoding: 'utf8' });
    if (result.includes('node')) {
      console.log('⚠️  Node is running! Please stop the node before resetting wallet.');
      console.log('Run: Stop-Process -Name node -Force');
      return;
    }
  } catch (e) {
    // Node is not running, continue
  }

  console.log('✅ Node is not running, safe to reset wallet');

  // List wallet files
  try {
    const files = fs.readdirSync(WALLET_PATH);
    console.log(`\nWallet contains ${files.length} files:`);
    files.forEach(file => {
      const filePath = path.join(WALLET_PATH, file);
      const stats = fs.statSync(filePath);
      console.log(`  ${file} (${(stats.size / 1024).toFixed(1)} KB)`);
    });
  } catch (e) {
    console.log('Error reading wallet directory:', e.message);
  }

  // Ask for confirmation
  console.log('\n⚠️  This will DELETE all wallet data!');
  console.log('Make sure you have backups of your private keys!');
  console.log('The wallet will be recreated empty when you restart the node.');

  // For automated use, just proceed
  console.log('\nDeleting wallet...');

  try {
    // Remove wallet directory
    fs.rmSync(WALLET_PATH, { recursive: true, force: true });
    console.log('✅ Wallet deleted successfully');

    // Recreate empty directory
    fs.mkdirSync(WALLET_PATH, { recursive: true });
    console.log('✅ Wallet directory recreated');

  } catch (e) {
    console.log('❌ Error deleting wallet:', e.message);
    return;
  }

  console.log('\n=== WALLET RESET COMPLETE ===');
  console.log('Restart the node to recreate the wallet');
}

if (require.main === module) {
  resetWallet();
}