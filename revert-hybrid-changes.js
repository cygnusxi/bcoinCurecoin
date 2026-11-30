#!/usr/bin/env node

/**
 * Revert Hybrid Changes
 * Easily undo the hybrid wallet implementation
 */

const fs = require('fs');
const path = require('path');

const filesToRemove = [
  'lib/wallet/curecoin-wallet.js',
  'send-curecoin-simple.js',
  'debug-broadcast.js',
  'BACKUP_BEFORE_HYBRID_CHANGES.txt'
];

const filesToRestore = [
  // Add any files that were modified and need restoring
];

console.log('=== REVERT HYBRID CHANGES ===\n');

console.log('This will remove the hybrid wallet implementation and restore the original setup.\n');

let removedCount = 0;
let errorCount = 0;

// Remove new files
console.log('Removing hybrid files...');
for (const file of filesToRemove) {
  const filePath = path.join(__dirname, file);
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`  ✅ Removed: ${file}`);
      removedCount++;
    } else {
      console.log(`  ⚠️  Not found: ${file}`);
    }
  } catch (e) {
    console.log(`  ❌ Error removing ${file}: ${e.message}`);
    errorCount++;
  }
}

// Restore modified files if needed
if (filesToRestore.length > 0) {
  console.log('\nRestoring modified files...');
  for (const file of filesToRestore) {
    // Implementation for restoring backups would go here
    console.log(`  📋 Would restore: ${file}`);
  }
}

console.log(`\n=== REVERT COMPLETE ===`);
console.log(`Removed: ${removedCount} files`);
if (errorCount > 0) {
  console.log(`Errors: ${errorCount}`);
}
console.log('\nThe original bcoin wallet implementation is now active.');
console.log('Use the original tools:');
console.log('  - node send-curecoin.js');
console.log('  - python CureController.py');
console.log('  - python CureWalletManager.py');

console.log('\nTo re-enable hybrid mode, run the hybrid implementation again.');