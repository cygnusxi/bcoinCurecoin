#!/usr/bin/env node

/**
 * Simplified Curecoin Send Tool
 * Uses the new CurecoinWallet class for reliable transactions
 */

const CurecoinWallet = require('./lib/wallet/curecoin-wallet');
const path = require('path');

async function sendCoins(toAddress, amountCure) {
  console.log('=== SIMPLIFIED CURECOIN SEND TOOL ===');
  console.log(`Sending ${amountCure} CURE to ${toAddress}`);
  console.log();

  const wallet = new CurecoinWallet({
    network: 'curecoin',
    prefix: path.resolve(__dirname, 'data')
  });

  try {
    // Open wallet
    console.log('Opening wallet...');
    await wallet.open();

    // Check balance
    console.log('Checking balance...');
    const balance = await wallet.getBalance();
    const confirmed = balance.confirmed / 1000000;
    const unconfirmed = balance.unconfirmed / 1000000;
    const total = confirmed + unconfirmed;

    console.log('Current Balance:');
    console.log(`  Confirmed:   ${confirmed.toFixed(6)} CURE`);
    console.log(`  Unconfirmed: ${unconfirmed.toFixed(6)} CURE`);
    console.log(`  Total:       ${total.toFixed(6)} CURE`);
    console.log();

    if (total < amountCure) {
      console.log('❌ Insufficient balance!');
      return false;
    }

    // Convert to satoshis
    const amountSatoshis = Math.floor(amountCure * 1000000);

    console.log('Creating and sending transaction...');

    // Send using simplified wallet
    const tx = await wallet.send([{
      address: toAddress,
      value: amountSatoshis
    }], {
      rate: 10000
    });

    console.log('✅ Transaction sent successfully!');
    console.log(`   TX Hash: ${tx.txid()}`);
    console.log(`   Explorer: https://chainz.cryptoid.info/cure/tx.dws?${tx.txid()}.htm`);

    return true;

  } catch (error) {
    console.log(`❌ Send failed: ${error.message}`);
    return false;
  } finally {
    // Close wallet
    try {
      await wallet.close();
    } catch (e) {
      // Ignore close errors
    }
  }
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length !== 2) {
    console.log('Usage: node send-curecoin-simple.js <address> <amount>');
    console.log('Example: node send-curecoin-simple.js BLPEZjoL9kFeEDeLcdNVNHY5szi2N2q8gN 0.002');
    process.exit(1);
  }

  const toAddress = args[0];
  const amountStr = args[1];

  // Validate address format
  if (!toAddress.startsWith('B')) {
    console.log("❌ Address must start with 'B' for Curecoin");
    process.exit(1);
  }

  const amount = parseFloat(amountStr);
  if (isNaN(amount) || amount <= 0) {
    console.log('❌ Amount must be a positive number');
    process.exit(1);
  }

  const success = await sendCoins(toAddress, amount);
  if (success) {
    console.log('\n✅ Send completed successfully!');
  } else {
    console.log('\n❌ Send failed.');
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch(console.error);
}