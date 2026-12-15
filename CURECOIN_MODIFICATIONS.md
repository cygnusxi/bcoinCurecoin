# Curecoin Fork Modifications

This document describes the modifications made to the bcoin library to support Curecoin, which is based on Peercoin and includes a transaction timestamp (nTime) field.

## Overview

Curecoin uses a slightly different transaction structure than Bitcoin, including a 32-bit timestamp field (`nTime`) in each transaction. This is a Peercoin-derived feature that allows transactions to have timestamps for Proof-of-Stake (PoS) calculations.

## Changes Made

### 1. Transaction (TX) Class Modifications

**File:** `lib/primitives/tx.js`

#### Added nTime Field

- **Constructor**: Added `this.time = 0;` to initialize the timestamp field
- **fromOptions()**: Added support for `options.time` parameter with validation
- **inject()**: Added `this.time = tx.time;` to copy timestamp when cloning transactions

#### Added Comment Field

- **Constructor**: Added `this.comment = '';` to initialize the transaction comment
- **fromOptions()**: Added support for `options.comment` parameter with validation
- **inject()**: Added `this.comment = tx.comment;` to copy comment when cloning transactions

#### Serialization Updates

Legacy Curecoin wire order (matches Core `CTransaction`): `nVersion`, `nTime`, `vin`, `vout`, `nLockTime`, `strTxComment`.

- **writeNormal()** / **writeWitness()**: `nTime` after version; `strTxComment` as `writeVarString` **after** locktime.
- **fromLegacyReader()**: reads fields in the same order; legacy on-chain txs may end immediately after locktime (no comment byte) — mempool relay reserializes with an empty comment when needed.

**Comment wire and sighash (mainnet requirement)**  
Curecoin Core **always** serializes `strTxComment` on the network (`serialize.h`: empty string → `WriteCompactSize(0)` = one byte `0x00`). `SignatureHash` includes the full transaction template with the comment field the same way. Local signing, mempool acceptance, and P2P relay must use that format; omitting the empty comment produced valid local verification but **rejected or ignored txs on the public network**. Implementation: always `writeVarString(this.comment || '', 'ascii')` in `writeNormal`, `getNormalSizes`, and legacy sighash (`signatureHashV0` / `hashSize`).

#### Size Calculations

- **getNormalSizes()** / **getWitnessSizes()**: +4 for `nTime` after version; +`sizeVarString(comment || '')` after locktime (including empty comment).

#### JSON Serialization

- **format()**: Added `time: this.time` and `comment: this.comment` to the output object
- **getJSON()**: Added `time: this.time` and `comment: this.comment` to the JSON output
- **fromJSON()**: Added support for parsing `json.time` and `json.comment` with validation

### 2. Network Configuration

**File:** `lib/protocol/networks.js`

#### Network Types

Added `'curecoin'` to the `network.types` array.

#### Curecoin Network Configuration

Created a complete network configuration for Curecoin with the following parameters:

```javascript
curecoin.type = 'curecoin';
curecoin.magic = 0xe5e9e8e4;
curecoin.port = 9911;
curecoin.rpcPort = 9912;
curecoin.walletPort = 9913;
```

#### Genesis Block Parameters

```javascript
curecoin.genesis = {
  version: 1,
  hash: b('fc88b630151b4834f981e393e339c0d2a1e764f4f9db93539d7227e427ce0000'),
  prevBlock: b('0000000000000000000000000000000000000000000000000000000000000000'),
  merkleRoot: b('0000000000000000000000000000000000000000000000000000000000000000'),
  time: 1398151422,
  bits: 0x1e0fffff,
  nonce: 25338,
  height: 0
};
```

#### Proof-of-Work Parameters

```javascript
curecoin.pow = {
  limit: new BN('00000fffffffffffffffffffffffffffffffffffffffffffffffffffffffffff', 'hex'),
  bits: 0x1e0fffff,
  targetTimespan: 7 * 24 * 60 * 60,  // 1 week
  targetSpacing: 10 * 60,             // 10 minutes
  retargetInterval: 1008,             // 1 week of blocks
  targetReset: false,
  noRetargeting: false
};
```

#### Address Prefixes

Curecoin uses different address prefixes:

```javascript
curecoin.addressPrefix = {
  pubkeyhash: 0x1c,  // Curecoin addresses start with 'C'
  scripthash: 0x05,
  bech32: 'cure'
};
```

### 3. Genesis Block Generation Script

**File:** `scripts/generate-curecoin-genesis.js`

Created a helper script to generate the Curecoin genesis block with the proper coinbase transaction containing:

- **bits**: 486604799 (0x1d00ffff)
- **nonce**: 9999
- **text**: "This Blind Man Can Show You How To Look On The Bright Side."
- **nTime**: 1398151422 (matching the block timestamp)

## Transaction Format

### Bitcoin Transaction Format

```
[version:4][inputs][outputs][locktime:4]
```

### Curecoin Transaction Format (with nTime and Comment)

```
[version:4][inputs][outputs][locktime:4][time:4][comment:varstring]
```

The nTime field adds 4 bytes to every transaction. The comment field is optional and stored as a variable-length string (varstring), which includes a varint length prefix followed by the ASCII string data.

## Usage

### Creating a Curecoin Transaction

```javascript
const TX = require('./lib/primitives/tx');

const tx = new TX({
  version: 1,
  inputs: [...],
  outputs: [...],
  locktime: 0,
  time: Math.floor(Date.now() / 1000),  // Current Unix timestamp
  comment: 'Optional transaction comment'  // Optional comment field
});
```

### Using the Curecoin Network

```javascript
const Network = require('./lib/protocol/network');

const network = Network.get('curecoin');
console.log('Curecoin port:', network.port);  // 9911
console.log('Magic:', network.magic.toString(16));  // e5e9e8e4
```

## Compatibility Notes

### Backward Compatibility

- The changes add a new field to transactions but maintain backward compatibility with Bitcoin-style transactions
- The nTime field defaults to 0 for transactions that don't specify it
- All existing bcoin functionality remains intact

### Peercoin Compatibility

- The nTime field is serialized after locktime, matching the Peercoin protocol
- This allows for proper Proof-of-Stake calculations based on transaction timestamps
- The field is included in both witness and non-witness serialization formats

### Block Validation

The block header structure remains the same as Bitcoin. Only the transaction format is modified.

## Testing

To test the modifications:

1. Create a Curecoin transaction with a timestamp
2. Serialize and deserialize to verify the nTime field is preserved
3. Calculate transaction hashes to ensure they match expected values
4. Verify the genesis block hash matches: `00000ce427729d5393dbf9f464e7a1d2c039e393e881f93448516b1530b688fc`

## Chain validation (alpha)

The Curecoin port **intentionally relaxes** parts of bcoin’s chain verification so the node can sync **live mainnet** before all Curecoin-specific rules are implemented. **Do not** describe this build as fully validating relative to Curecoin Core.

| Location | What happens |
|----------|----------------|
| [`lib/blockchain/chain.js`](lib/blockchain/chain.js) `verify()` / bits (~510–520) | Per-block `bits` from peers may differ from bcoin’s Bitcoin retarget; node **does not** reject on mismatch. PoW **hash vs. target** still applies elsewhere in verification. |
| Same file, `verifyInputs()` (~855–1004) | Builds coin view, checks spends/fees/sigops for many paths, but **does not** run `tx.verifyAsync` / script execution — **all block scripts are trusted** once the block is connected. |
| Same file, reward branch (~933–976) | **PoW** coinbase capped before hardfork height **257322**; **PoS / post-hardfork** uses relaxed checks (see `LARGE_POS_THRESHOLD` debug logging). |

User-facing summary: [README.md — Consensus validation](README.md#consensus-validation-not-core-parity) and [CURECOIN_RUN.md — Consensus validation](CURECOIN_RUN.md#consensus-validation-alpha).

## Future Enhancements

Potential future enhancements for full Curecoin support:

1. **Proof-of-Stake Support**: Implement PoS block validation and minting
2. **Signature Verification**: Update signature hash calculations to include nTime
3. **Block Signature**: Add support for the block signature field used in PoS blocks
4. **Checkpoint System**: Implement Curecoin-specific checkpoints
5. **Difficulty Adjustment**: Verify the difficulty adjustment algorithm matches Curecoin's implementation

## References

- [Curecoin GitHub](https://github.com/cygnusxi/CurecoinSource)
- [Peercoin Protocol](https://docs.peercoin.net/)
- [bcoin Documentation](https://bcoin.io/api-docs/)

## Notes

- The BN (Big Number) class is imported from `bcrypto/lib/bn.js` to ensure compatibility
- All timestamp values are Unix timestamps (seconds since epoch)
- The magic number 0xe5e9e8e4 is Curecoin-specific and used for network packet identification
- Port 9911 is the default P2P port for Curecoin mainnet
