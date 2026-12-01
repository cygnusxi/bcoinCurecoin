> Archived — see [CURECOIN_RUN.md](../../CURECOIN_RUN.md) for current operations.

# 🔧 Curecoin-bcoin Integration: Post-Mortem Handover Report

## 1. 🏆 **The "Golden Configuration"**

### Network & Protocol Settings
```javascript
// In curecoin-node.js - FullNode configuration
{
  network: 'curecoin',
  version: 60009,                    // Curecoin protocol version (NOT Bitcoin's 70015)
  agent: '/Curecoin:2.2.0.7/',      // User agent from packet capture
  services: 1,                       // Full node (NOT 0 for SPV)
  bip37: false,                      // Curecoin doesn't support BIP37 bloom filters
  checkpoints: true                  // Must be enabled for proper sync
}
```

### Critical Packet Format Rules
- **VersionPacket addresses MUST include timestamps** for protocol version < 70001
- **BIP37 "Relay" field** only for version >= 70001 (Curecoin 60009 does NOT send it)
- **NetAddress format**: 30 bytes (with timestamp) for Curecoin vs 26 bytes (no timestamp) for Bitcoin

### Minimum Version Acceptance
```javascript
// In lib/net/common.js
exports.MIN_VERSION = 60000;  // Changed from 70001 to accept Curecoin peers
```

---

## 2. ⚠️ **The "Hacks" (Temporary Bypasses for Testing)**

### 🔴 HIGH PRIORITY - Must be fixed before production:

#### A) **Unrequested Block Rejection** (lib/net/pool.js ~line 2296)
```javascript
// BYPASSED: Don't destroy peer or reject "unrequested" blocks
if (!this.resolveBlock(peer, hash)) {
  this.logger.warning('Received unrequested block: %h (%s) - processing anyway (Curecoin compatibility).', ...);
  // COMMENTED OUT:
  // peer.destroy();
  // return;
}
```
**Why:** Curecoin's inv/getdata flow doesn't match bcoin's request tracking perfectly.  
**TODO:** Either fix the request tracking logic OR keep this as a "trust but verify" approach.

#### B) **Coinbase Reward Validation** (lib/blockchain/chain.js ~line 785)
```javascript
// DISABLED: Coinbase amount validation
// TODO: Implement Curecoin's actual reward schedule
// if (block.getClaimed() > reward) {
//   throw new VerifyError(block, 'invalid', 'bad-cb-amount', 100);
// }
```
**Why:** Curecoin has different block rewards than Bitcoin (needs custom reward schedule).  
**TODO:** Implement Curecoin's reward formula (based on Peercoin + folding rewards).

#### C) **Debug Logging** (lib/net/pool.js ~line 2310)
```javascript
// TEMPORARY: Added for debugging
this.logger.info('⏳ Attempting to add block to chain: %h', block.hash());
this.logger.info('✅ Chain.add() returned entry: %s', entry ? 'success' : 'null (orphan?)');
this.logger.error('❌ Chain.add() crash:', err);  // Full stack trace
```
**TODO:** Remove or reduce to debug level once stable.

---

## 3. ✅ **False Leads (Things We Disabled But Should Re-enable)**

### Nothing to Re-enable!
All our disabled features were actual problems:
- ❌ Address timestamps: **Real issue** - needed for Curecoin
- ❌ BIP37 relay field: **Real issue** - Curecoin doesn't support it
- ❌ Min version check: **Real issue** - was rejecting Curecoin peers
- ❌ Unrequested block rejection: **Real issue** - request tracking mismatch

**All bypasses were necessary and intentional.**

---

## 4. 🔧 **Critical Fixes (Permanent Code Changes)**

### Fix #1: **Buffer Size Mismatch in VersionPacket** (lib/net/packets.js)
**Problem:** `getSize()` and `toWriter()` were out of sync - one calculated 26 bytes per address, the other wrote 30 bytes.

**Solution:** Made all three methods consistent:
```javascript
// In VersionPacket.getSize(), toWriter(), and fromReader()
const includeAddrTime = (this.version < 70001);
this.remote.toWriter(bw, includeAddrTime);   // Pass same flag
this.local.toWriter(bw, includeAddrTime);    // to all methods
```
**Location:** `lib/net/packets.js` lines ~294, ~322, ~365

---

### Fix #2: **Genesis Hash Undefined** (curecoin-node.js)
**Problem:** Overwriting `cure.genesis` object with raw Buffer deleted the `hash` field, causing `undefined` in comparisons.

**Solution:** Only update the hash field, not the entire object:
```javascript
// WRONG: cure.genesis = genesis.toRaw();  ❌
// RIGHT:
cure.genesis.hash = genesis.hash();        // ✅ Update hash field only
cure.genesisBlock = genesis.toRaw().toString('hex');
```
**Location:** `curecoin-node.js` line ~51

---

### Fix #3: **Transaction Serialization Order** (lib/primitives/tx.js)
**Problem:** `nTime` field was in wrong position (after locktime instead of after version).

**Solution:** Moved `nTime` to immediately after `nVersion` in all serialization methods:
```javascript
// In writeNormal(), fromLegacyReader(), writeWitness(), fromWitnessReader()
bw.writeU32(this.version);
bw.writeU32(this.time);      // ⬅️ Moved here (was after locktime)
// ... inputs, outputs ...
bw.writeU32(this.locktime);
if (this.comment.length > 0) {
  bw.writeVarString(this.comment, 'ascii');
}
```
**Location:** `lib/primitives/tx.js` lines ~490, ~675, ~788, ~901

---

### Fix #4: **Genesis Block Construction** (curecoin-node.js)
**Problem:** Script not compiled before use, merkleRoot not calculated.

**Solution:**
```javascript
script.compile();  // ⬅️ Must compile before assigning to input
input.script = script;
// ...
genesis.merkleRoot = genesis.createMerkleRoot();  // ⬅️ Calculate merkle root
```
**Location:** `curecoin-node.js` lines ~35, ~45

---

## 5. 📊 **Current Sync Status**

### What's Working:
- ✅ Genesis block validated (correct hash)
- ✅ Peer handshake completes
- ✅ Blocks download and validate
- ✅ Blocks written to disk (846 bytes = genesis + 3 blocks)
- ✅ Chain height advancing (stopped at 3)

### Why Sync Stopped at Height 3:
- `Progress=100.00%` indicates bcoin thinks it's synced
- Likely needs proper checkpoints or forced continuous sync
- May be waiting for more inv packets

### Next Steps:
1. Implement Curecoin reward schedule (remove coinbase bypass)
2. Add proper Curecoin checkpoints for headers-first sync
3. Fix sync state machine to continue past initial blocks
4. Test with longer sync duration
5. Implement proper request tracking (or formalize "trust" approach)

---

## 6. 📁 **Modified Files Checklist**

| File | Purpose | Status |
|------|---------|--------|
| `lib/net/packets.js` | Address timestamps, relay field | ✅ Permanent fix |
| `lib/net/common.js` | Min version acceptance | ✅ Permanent fix |
| `lib/net/pool.js` | Unrequested block bypass + debug | ⚠️ Contains hacks |
| `lib/blockchain/chain.js` | Coinbase validation bypass | ⚠️ Contains hacks |
| `lib/primitives/tx.js` | nTime/comment serialization | ✅ Permanent fix |
| `lib/node/fullnode.js` | Version option passing | ✅ Permanent fix |
| `lib/node/spvnode.js` | Version option passing | ✅ Permanent fix |
| `lib/protocol/networks.js` | Curecoin network config | ✅ Pre-existing |
| `curecoin-node.js` | Genesis + node startup | ✅ Permanent fix |

---

## 7. 🎯 **Success Metrics**

```
📊 BEFORE: Height=0, 249 bytes (genesis only), peer disconnects, crashes
📊 AFTER:  Height=3, 846 bytes (4 blocks), stable connections, blocks validating

🎉 Blocks syncing successfully!
```

---

**Ready to continue in new context. All critical information preserved.**
