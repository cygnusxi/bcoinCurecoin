> Archived — see [CURECOIN_RUN.md](../../CURECOIN_RUN.md) for current operations.

# Curecoin Quick Start Guide

## Introduction

This is a modified version of bcoin that supports Curecoin, a Peercoin-based cryptocurrency with transaction timestamps (nTime field).

## Installation

```bash
# Clone the repository
git clone <your-curecoin-bcoin-fork>
cd bcoin-master

# Install dependencies
npm install
```

## Basic Usage

### 1. Creating a Curecoin Transaction

```javascript
const bcoin = require('./lib/bcoin');
const TX = bcoin.TX;

// Create a transaction with timestamp and optional comment
const tx = new TX({
  version: 1,
  time: Math.floor(Date.now() / 1000),  // Current Unix timestamp
  comment: 'Payment for services',      // Optional comment
  locktime: 0
});

// Add inputs and outputs as needed
const input = new bcoin.Input();
input.prevout = new bcoin.Outpoint();
tx.inputs.push(input);

const output = new bcoin.Output();
output.value = 50 * 100000000;  // 50 CURE
output.script = bcoin.Script.fromAddress('CYourCurecoinAddress');
tx.outputs.push(output);

console.log('Transaction Hash:', tx.rhash());
console.log('Transaction Time:', tx.time);
```

### 2. Using the Curecoin Network

```javascript
const bcoin = require('./lib/bcoin');
const Network = bcoin.Network;

// Get Curecoin network configuration
const network = Network.get('curecoin');

console.log('Network Type:', network.type);
console.log('Magic Number:', '0x' + network.magic.toString(16));
console.log('P2P Port:', network.port);
console.log('RPC Port:', network.rpcPort);
console.log('Genesis Time:', network.genesis.time);
```

### 3. Running a Curecoin Node

```javascript
const bcoin = require('./lib/bcoin');
const FullNode = bcoin.FullNode;

const node = new FullNode({
  network: 'curecoin',
  port: 9911,
  httpPort: 9912,
  walletPort: 9913,
  memory: false,
  workers: true,
  listen: true,
  loader: require
});

(async () => {
  await node.ensure();
  await node.open();
  await node.connect();
  
  node.startSync();
  
  console.log('Curecoin node started!');
  console.log('Chain height:', node.chain.height);
})();
```

### 4. Creating a Wallet

```javascript
const bcoin = require('./lib/bcoin');
const WalletDB = bcoin.WalletDB;

const wdb = new WalletDB({
  network: 'curecoin',
  memory: false
});

(async () => {
  await wdb.open();
  
  const wallet = await wdb.create({
    id: 'primary'
  });
  
  const address = await wallet.receiveAddress();
  console.log('Curecoin Address:', address.toString(network));
  
  await wdb.close();
})();
```

### 5. Serializing and Deserializing Transactions

```javascript
const bcoin = require('./lib/bcoin');
const TX = bcoin.TX;

// Create a transaction
const tx1 = new TX({
  version: 1,
  time: 1398151422,
  locktime: 0
});

// Serialize to hex
const hex = tx1.toRaw().toString('hex');
console.log('Serialized:', hex);

// Deserialize from hex
const tx2 = TX.fromRaw(hex, 'hex');
console.log('Deserialized time:', tx2.time);
console.log('Match:', tx1.hash().equals(tx2.hash()));
```

## Command Line Usage

### Start a Curecoin Node

```bash
./bin/bcoin --network=curecoin --daemon
```

### Connect to RPC

```bash
./bin/bcoin-cli --network=curecoin info
```

### Create a Wallet

```bash
./bin/bwallet --network=curecoin create primary
```

### Get Wallet Address

```bash
./bin/bwallet --network=curecoin address
```

### Send Curecoin

```bash
./bin/bwallet --network=curecoin send CRecipientAddress 10.0
```

## Configuration File

Create a `curecoin.conf` file:

```ini
# Curecoin Configuration
network: curecoin
prefix: ~/.curecoin

# Network
port: 9911
host: 0.0.0.0
public-host: your-ip-address
public-port: 9911

# HTTP
http-port: 9912
api-key: your-api-key
cors: true

# Wallet
wallet-port: 9913
wallet-auth: true

# Mining (if applicable)
coinbase-address: CYourCurecoinAddress

# Logging
log-level: info
log-file: true
```

Use the configuration:

```bash
./bin/bcoin --config=curecoin.conf
```

## API Examples

### HTTP API - Get Transaction

```bash
curl http://localhost:9912/tx/[txid]
```

### HTTP API - Broadcast Transaction

```bash
curl -X POST http://localhost:9912/broadcast \
  -H "Content-Type: application/json" \
  -d '{"tx": "hex-encoded-transaction"}'
```

### Wallet API - Get Balance

```bash
curl http://localhost:9913/wallet/primary/balance
```

## Important Differences from Bitcoin

### 1. Transaction Format
Curecoin transactions include a `time` field (32-bit Unix timestamp) and optional `comment` field after the locktime:
- Bitcoin: `[version][inputs][outputs][locktime]`
- Curecoin: `[version][inputs][outputs][locktime][time][comment]`

### 2. Address Prefixes
Curecoin addresses start with 'C' (pubkeyhash prefix: 0x1c)

### 3. Network Magic
Curecoin uses magic number `0xe5e9e8e4` for network packets

### 4. Ports
- P2P: 9911
- RPC: 9912
- Wallet: 9913

### 5. Block Time
Target block time is 10 minutes, with 7-day difficulty retargeting

## Testing

Run the Curecoin test suite:

```bash
npm run test-file test/curecoin-test.js
```

Run all tests:

```bash
npm test
```

## Debugging

Enable debug logging:

```javascript
const node = new FullNode({
  network: 'curecoin',
  logLevel: 'debug',
  logConsole: true
});
```

Or via command line:

```bash
./bin/bcoin --network=curecoin --log-level=debug
```

## Common Issues

### Issue: "Network not found"
**Solution**: Make sure you're using `network: 'curecoin'` (lowercase)

### Issue: Transaction hash mismatch
**Solution**: Ensure the `time` field is set correctly. It should be a Unix timestamp.

### Issue: Cannot connect to peers
**Solution**: Check that port 9911 is open and accessible. Verify DNS seeds are reachable.

### Issue: Invalid address format
**Solution**: Curecoin addresses start with 'C'. Make sure you're using Curecoin addresses, not Bitcoin addresses.

## Advanced Topics

### Custom Genesis Block

If you need to modify the genesis block:

1. Edit `lib/protocol/networks.js`
2. Update the `curecoin.genesis` object
3. Recalculate the merkle root using the genesis generation script
4. Update the genesis block hash

### Proof-of-Stake Support

The current implementation includes the nTime field required for PoS, but full PoS validation is not yet implemented. To add PoS support:

1. Implement coinstake transaction validation
2. Add block signature verification
3. Implement stake modifier calculations
4. Add PoS difficulty adjustment

### Mining

To mine Curecoin blocks:

```javascript
const miner = new bcoin.Miner({
  chain: node.chain,
  network: 'curecoin',
  coinbaseAddress: 'CYourCurecoinAddress'
});

await miner.open();
await miner.cpu.start();
```

## Resources

- **Curecoin Source**: https://github.com/cygnusxi/CurecoinSource
- **bcoin Documentation**: https://bcoin.io/api-docs/
- **Peercoin Protocol**: https://docs.peercoin.net/
- **Implementation Details**: See `CURECOIN_MODIFICATIONS.md`

## Support

For issues specific to this fork:
1. Check the `CURECOIN_MODIFICATIONS.md` documentation
2. Review the test suite in `test/curecoin-test.js`
3. Examine the genesis generation script in `scripts/generate-curecoin-genesis.js`

For general bcoin issues:
- bcoin GitHub: https://github.com/bcoin-org/bcoin
- bcoin Slack: https://bcoin-slack.herokuapp.com/

## License

This fork maintains the MIT license of the original bcoin project.

---

**Happy Curecoin Development!** 🚀
