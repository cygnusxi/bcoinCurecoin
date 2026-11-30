'use strict';

const bcoin = require('./lib/bcoin');
const Network = bcoin.Network;
const walletPlugin = require('./lib/wallet/plugin');

// 1. Get the pre-configured Curecoin network
const cure = Network.get('curecoin');

// 2. Build Custom Genesis Block (Override the default)
const genesis = new bcoin.Block();
genesis.version = 1;
genesis.time = 1398151422;
genesis.bits = 0x1e0fffff;
genesis.nonce = 25338;
genesis.prevBlock = Buffer.alloc(32, 0);

// Create genesis transaction in original format (no time field)
// Create genesis transaction in standard format
const tx = new bcoin.TX();
// Genesis transaction uses standard time field
tx.time = 1398151422; 

const input = new bcoin.Input();
input.prevout.hash = Buffer.alloc(32, 0);
input.prevout.index = 0xffffffff;

const script = new bcoin.Script();
script.pushInt(486604799); // Bits (0x1e0fffff)
script.pushInt(9999);      // Nonce
script.pushData(Buffer.from('This Blind Man Can Show You How To Look On The Bright Side.', 'ascii'));
script.compile(); // CRITICAL: Compile the script before using it
input.script = script;

tx.inputs.push(input);

const output = new bcoin.Output();
output.value = 0;
output.script = new bcoin.Script();
output.script.compile(); // Compile empty script too
tx.outputs.push(output);

tx.refresh();
genesis.txs.push(tx);

// Calculate and set the merkle root
genesis.merkleRoot = genesis.createMerkleRoot();

genesis.refresh();

// 3. Override the network's genesis block with our custom one
// IMPORTANT: Update the hash in the genesis object (needed for validation)
cure.genesis.hash = genesis.hash();
// genesisBlock must be a hex string for storage
cure.genesisBlock = genesis.toRaw().toString('hex');

console.log('--- GENESIS CHECK ---');
const calculatedHash = genesis.hash().reverse().toString('hex');
const expectedHash = '00000ce427729d5393dbf9f464e7a1d2c039e393e881f93448516b1530b688fc';
console.log('Calculated (display order):', calculatedHash);
console.log('Expected:                  ', expectedHash);
console.log('Match:', calculatedHash === expectedHash ? '✅ YES' : '❌ NO');
console.log('---------------------');

// 4. Start FULL Node with Wallet (SPV requires BIP37 which Curecoin doesn't support)
const path = require('path');
const node = new bcoin.FullNode({
  network: 'curecoin',
  db: 'leveldb',
  prefix: path.resolve(__dirname, 'data'),
  memory: false,
  workers: true,
  workerSize: 8,       // Increase worker threads for parallel processing
  logLevel: 'error',  // Only show critical errors
  checkpoints: true,   // Enable checkpoints for proper sync
  // Curecoin uses protocol version 60009 (does NOT support BIP37 relay field)
  version: 60009,
  // Match the official Curecoin client user agent (from packet capture)
  agent: '/Curecoin:2.2.0.7/',
  // CRITICAL: Announce as full node (services: 1) - Curecoin rejects SPV nodes!
  services: 1,
  // Curecoin does NOT support BIP37 (bloom filters) - disable it
  bip37: false,
  // Performance optimizations for faster sync
  maxOutbound: 16,     // More outbound connections for faster block download
  maxInbound: 32,      // Allow more inbound connections
  cacheSize: 100,      // Increase cache size (MB) to reduce disk I/O
  // Add working peers as backups
  nodes: [
    '138.197.211.36:9911',
    '62.171.183.244:9911',
    '160.32.81.244:9911',
    '195.240.83.199',
    '75.49.198.211',
    '195.240.83.199'
  ],
  // Wallet configuration
  plugins: [walletPlugin],
  loader: require,
  wallet: true,
  walletAuth: false,      // Disable API key for easier local access
  walletHttpPort: 9913,   // Match Curecoin's default wallet port
  witness: false          // Disable SegWit - Curecoin uses legacy addresses only
});

console.log('Node pool options version:', node.pool ? node.pool.options.version : 'pool not initialized yet');

(async () => {
  try {
    const fs = require('fs');
    const dataPath = path.resolve(__dirname, 'data', 'curecoin');
    const blocksPath = path.resolve(dataPath, 'blocks');
    if (!fs.existsSync(blocksPath)) {
        fs.mkdirSync(blocksPath, { recursive: true });
    }

    await node.open();
    await node.connect();
    await node.startSync();
    
    console.log('✅ Node started! Beginning sync...\n');
    
    // Wait for wallet to be ready
    if (node.has('walletdb')) {
      console.log('💼 Wallet system enabled');
      console.log('   Wallet HTTP API: http://localhost:9913');
      console.log('   Use bcoin-cli or bwallet-cli to interact with wallet\n');
    }
    
    // Track state for clean output
    let lastHeight = 0;
    let lastPeerCount = 0;
    let blocksProcessed = 0;
    let lastHeightTimestamp = Date.now();
    
    // Block connected - show progress every 100 blocks
    node.chain.on('connect', (entry, block) => {
      blocksProcessed++;
      lastHeight = entry.height;
      lastHeightTimestamp = Date.now();
      
      // TEMP DEBUG: Show blocks around 240-250
      if (entry.height >= 235 && entry.height <= 250) {
        const progress = node.chain.getProgress();
        console.log(`📦 Block ${entry.height.toString().padStart(7)} | Progress: ${(progress * 100).toFixed(2)}% | Hash: ${entry.hash.toString('hex').slice(0, 16)}...`);
      }
      
      // Show milestone blocks - every 50 blocks for faster feedback
      if (entry.height % 50 === 0 || entry.height < 10 || entry.height === 257322) {
        const progress = node.chain.getProgress();
        console.log(`📦 Block ${entry.height.toString().padStart(7)} | Progress: ${(progress * 100).toFixed(2)}% | Hash: ${entry.hash.toString('hex').slice(0, 16)}...`);
      }
      
      // Show incremental progress every 10 blocks (no newline - updates in place)
      if (entry.height % 10 === 0 && entry.height % 50 !== 0) {
        process.stdout.write(`\r   ⏳ Syncing... Block ${entry.height.toString().padStart(7)} (${(entry.height / 1170410 * 100).toFixed(2)}%)     `);
      }
      
      // Special message at hardfork
      if (entry.height === 257322) {
        console.log('🔥 HARDFORK BLOCK REACHED! Transition from PoW to PoS');
      }
    });

    // Only log major chain errors (not duplicates or warnings)
    node.chain.on('error', (err) => {
      // Skip duplicate errors (harmless - blocks already in DB)
      if (err.message.includes('duplicate')) return;
      
      // TEMP DEBUG: Log ALL errors to see what's happening at 240-241
      console.error(`\n❌ CHAIN ERROR: ${err.message}\n`);
      
      // Log critical validation errors
      if (err.message.includes('bad-cb-amount') || 
          err.message.includes('bad-txns') ||
          err.message.includes('bad-blk')) {
        console.error(`\n❌ CRITICAL ERROR: ${err.message}\n`);
      }
    });
    
    // Suppress bcoin's internal warning logs for duplicates
    const originalWarn = node.logger.warning.bind(node.logger);
    node.logger.warning = function(...args) {
      const msg = args.join(' ');
      // Skip duplicate and stack trace warnings
      if (msg.includes('duplicate') || 
          msg.includes('Verification failure: duplicate') ||
          msg.includes('at Chain._add') ||
          msg.includes('at Chain.add') ||
          msg.includes('at async')) {
        return;
      }
      originalWarn(...args);
    };

    // Only log significant peer events (not every connect/disconnect)
    let peerLogTimer = null;
    const schedulePeerLog = () => {
      if (peerLogTimer) return;
      peerLogTimer = setTimeout(() => {
        const currentPeers = node.pool.peers.size();
        if (currentPeers !== lastPeerCount) {
          const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
          console.log(`[${timestamp}] 🌐 Peers: ${currentPeers}`);
          lastPeerCount = currentPeers;
        }
        peerLogTimer = null;
      }, 5000); // Batch peer changes every 5 seconds
    };
    
    node.on('peer connect', schedulePeerLog);
    node.pool.on('peer close', schedulePeerLog);

    // Log pool-level errors explicitly.
    node.pool.on('error', (err) => {
      console.error('Pool error:', err && err.message ? err.message : err);
      if (err && err.stack)
        console.error(err.stack);
    });

    // Comprehensive status every 15 seconds (more frequent updates)
    setInterval(() => {
      const height = node.chain.height;
      const progress = node.chain.getProgress();
      const peers = node.pool.peers.size();
      const mempool = node.mempool.map.size;
      const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
      const now = Date.now();
      
      // Clear the progress line if present
      process.stdout.write('\r' + ' '.repeat(80) + '\r');
      
      console.log(`\n━━━ SYNC STATUS [${timestamp}] ━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      console.log(`  Height:   ${height.toString().padStart(7)} / ~1,170,410 (${(height / 1170410 * 100).toFixed(2)}%)`);
      console.log(`  Peers:    ${peers}`);
      console.log(`  Mempool:  ${mempool} transactions`);
      if (blocksProcessed > 0) {
        const rate = blocksProcessed / 15;
        const blocksRemaining = 1170410 - height;
        const minutesRemaining = Math.floor(blocksRemaining / (rate * 60));
        const hoursRemaining = Math.floor(minutesRemaining / 60);
        const minsRemaining = minutesRemaining % 60;
        console.log(`  Rate:     ${rate.toFixed(1)} blocks/sec`);
        if (rate > 0 && blocksRemaining > 0) {
          console.log(`  ETA:      ~${hoursRemaining}h ${minsRemaining}m remaining`);
        }
        blocksProcessed = 0;
      }

      // If sync stalls, kick the pool to resync and dump pool state.
      if (!node.chain.synced && height === lastHeight) {
        const stallMs = now - lastHeightTimestamp;
        if (stallMs >= 120000) {
          console.log(`⚠️  Sync stalled at height ${height}. Forcing resync...`);
          let loader = node.pool.peers.load;
          const loaderHost = loader ? loader.hostname() : 'none';
          const blockQueue = node.pool.blockMap ? node.pool.blockMap.size : 0;
          const orphanCount = node.chain.orphanMap ? node.chain.orphanMap.size : 0;
          console.log(`    Loader: ${loaderHost} | Pending blocks: ${blockQueue} | Orphans: ${orphanCount}`);

          if (!loader) {
            // Try to promote an existing outbound peer as loader.
            for (let peer = node.pool.peers.head(); peer; peer = peer.next) {
              if (peer.outbound && !peer.destroyed) {
                console.log(`    Promoting loader peer: ${peer.hostname()}`);
                if (typeof node.pool.setLoader === 'function')
                  node.pool.setLoader(peer);
                loader = peer;
                break;
              }
            }
            // If none are available, try to add a new loader.
            if (!loader && typeof node.pool.addLoader === 'function') {
              console.log('    No outbound peers available; adding loader peer...');
              node.pool.addLoader();
            }
          }

          if (node.pool && typeof node.pool.fillOutbound === 'function')
            node.pool.fillOutbound();
          if (node.pool && typeof node.pool.forceSync === 'function') {
            node.pool.forceSync();
          }
          lastHeightTimestamp = now;
        }
      } else if (height !== lastHeight) {
        lastHeight = height;
        lastHeightTimestamp = now;
      }
      console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);
    }, 15000);

  } catch (e) {
    console.error('Startup error:', e.stack);
  }
  
  // Catch unhandled errors
  process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
    if (reason && reason.stack) {
      console.error(reason.stack);
    }
  });
  
  process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
    if (error.stack) {
      console.error(error.stack);
    }
  });
  
  // Add error handling to the node's socket layer
  node.pool.on('error', (err) => {
    console.error('Pool error:', err);
    if (err.stack) {
      console.error(err.stack);
    }
  });
})();