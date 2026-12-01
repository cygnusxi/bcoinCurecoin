> Archived — see [CURECOIN_RUN.md](../../CURECOIN_RUN.md) for current operations.

# Curecoin Transaction Comment Field Implementation

## Overview

Added support for the Curecoin/Peercoin transaction comment field (`strTxComment`), which allows transactions to include an optional ASCII string comment.

## Changes Made

### 1. Transaction Class Updates (`lib/primitives/tx.js`)

#### Constructor
Added comment field initialization:
```javascript
this.comment = '';
```

#### fromOptions()
Added comment parameter support with validation:
```javascript
if (options.comment != null) {
  assert(typeof options.comment === 'string', 'Comment must be a string.');
  this.comment = options.comment;
}
```

#### inject()
Added comment field copying for cloning:
```javascript
this.comment = tx.comment;
```

### 2. Serialization

#### writeNormal() and writeWitness()
Added comment serialization after nTime field:
```javascript
bw.writeU32(this.time);

if (this.comment.length > 0) {
  bw.writeVarString(this.comment, 'ascii');
}
```

The comment is only serialized if it's non-empty, keeping transactions without comments smaller.

### 3. Deserialization

#### fromLegacyReader() and fromWitnessReader()
Added comment deserialization with safe error handling:
```javascript
this.time = br.readU32();

if (br.left() > 0) {
  try {
    this.comment = br.readVarString('ascii');
  } catch (e) {
    // If reading comment fails, just leave it empty
    this.comment = '';
  }
}
```

The try-catch ensures backward compatibility with transactions that don't have comments.

### 4. Size Calculations

#### getNormalSizes() and getWitnessSizes()
Updated to include comment size when present:
```javascript
if (this.comment.length > 0) {
  base += encoding.sizeVarString(this.comment, 'ascii');
}
```

### 5. JSON Serialization

#### format() and getJSON()
Added comment to JSON output:
```javascript
comment: this.comment
```

#### fromJSON()
Added comment parsing with validation:
```javascript
if (json.comment != null) {
  assert(typeof json.comment === 'string', 'Comment must be a string.');
  this.comment = json.comment;
}
```

### 6. Genesis Block Script

Updated `scripts/generate-curecoin-genesis.js` to include the genesis block comment:
```javascript
tx.comment = 'text:curecoin genesis block';
```

### 7. Test Suite

Added comprehensive tests in `test/curecoin-test.js`:
- Transaction creation with comment
- Serialization/deserialization with comment
- JSON conversion with comment
- Transaction cloning with comment

## Transaction Format

### Complete Curecoin Transaction Structure

```
[version:4]
[input_count:varint]
[inputs]
[output_count:varint]
[outputs]
[locktime:4]
[time:4]
[comment:varstring]  // Optional, only if length > 0
```

### VarString Format

The comment is stored as a variable-length string:
```
[length:varint][data:length bytes]
```

For example, the comment "text:curecoin genesis block" would be serialized as:
- Length varint: 0x1b (27 bytes)
- Data: "text:curecoin genesis block" (27 ASCII bytes)

## Usage Examples

### Creating a Transaction with Comment

```javascript
const TX = require('./lib/primitives/tx');

const tx = new TX({
  version: 1,
  time: Math.floor(Date.now() / 1000),
  comment: 'Payment for services',
  locktime: 0
});
```

### Creating a Transaction without Comment

```javascript
const tx = new TX({
  version: 1,
  time: Math.floor(Date.now() / 1000),
  locktime: 0
  // comment is optional and defaults to ''
});
```

### Serialization Size Impact

- Empty comment: 0 additional bytes (not serialized)
- Comment with N characters: 1-9 bytes (varint length) + N bytes (ASCII data)

Example sizes:
- "test": 1 byte (varint 0x04) + 4 bytes = 5 bytes total
- "text:curecoin genesis block": 1 byte (varint 0x1b) + 27 bytes = 28 bytes total

## Genesis Block

The Curecoin genesis block coinbase transaction includes the comment:
```
"text:curecoin genesis block"
```

This is part of the transaction hash calculation and must be included to match the expected genesis block hash:
```
00000ce427729d5393dbf9f464e7a1d2c039e393e881f93448516b1530b688fc
```

## Backward Compatibility

The implementation is backward compatible:

1. **Reading old transactions**: Transactions without comments are handled gracefully by checking if bytes remain after reading nTime
2. **Writing new transactions**: Comments are only serialized if non-empty
3. **Default behavior**: The comment field defaults to an empty string

## Testing

Run the comment-specific tests:
```bash
npm run test-file test/curecoin-test.js
```

The test suite includes:
- Transaction creation with and without comments
- Serialization round-trip testing
- JSON conversion
- Transaction cloning
- Size calculation verification

## Technical Notes

### Character Encoding
Comments are stored as ASCII strings. Non-ASCII characters may cause issues and should be avoided.

### Maximum Length
While there's no hard-coded limit in this implementation, Curecoin/Peercoin typically limits comments to reasonable sizes (usually < 256 bytes) to prevent blockchain bloat.

### Hash Calculation
The comment field is included in the transaction hash calculation, so changing the comment changes the transaction hash.

### Memory Considerations
Empty comments use minimal memory (empty string), and the field is only serialized when non-empty, keeping the blockchain efficient.

## Comparison with Bitcoin

| Feature | Bitcoin | Curecoin |
|---------|---------|----------|
| Version | 4 bytes | 4 bytes |
| Inputs | Variable | Variable |
| Outputs | Variable | Variable |
| Locktime | 4 bytes | 4 bytes |
| Time | ❌ None | ✅ 4 bytes |
| Comment | ❌ None | ✅ Variable (optional) |

## Future Enhancements

Potential improvements:
1. **Comment validation**: Add length limits and character validation
2. **UTF-8 support**: Consider supporting UTF-8 encoding for international characters
3. **Comment indexing**: Add database indexing for comment search functionality
4. **RPC methods**: Add RPC methods to query transactions by comment content

## References

- Peercoin transaction format: https://docs.peercoin.net/
- Curecoin source code: https://github.com/cygnusxi/CurecoinSource
- VarString encoding: Bitcoin protocol documentation

---

**Implementation Date**: January 2026  
**Status**: ✅ Complete  
**Tested**: ✅ Yes
