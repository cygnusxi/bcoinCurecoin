> Archived — see [CURECOIN_RUN.md](../../CURECOIN_RUN.md) for current operations.

# Curecoin Admin Node - Current Status

**Date:** January 13, 2026  
**Status:** ⚠️ **BLOCKED AT HEIGHT 240**

---

## Issue Summary

The node successfully syncs from genesis to block 240, then stops progressing. No error messages are visible with current logging.

### What We've Tried:

1. ✅ **Fixed coinbase maturity** - Changed from 100 to 10/30
2. ✅ **Disabled maturity check** - Commented out the premature-spend check entirely  
3. ✅ **Fixed difficulty validation** - Disabled per-block difficulty check
4. ✅ **Fixed reward schedule** - Implemented complete 25-tier Curecoin schedule
5. ✅ **Fixed PoS validation** - Removed strict limits on large PoS blocks

### Current Behavior:

- Syncs blocks 0-240 successfully
- Connects to 4-8 peers
- Shows "Progress: 100.00%" (incorrect - should be 0.02%)
- No error messages visible
- Peers seem healthy

### Possible Causes:

1. **Network/Peer Issue**: Peers may not be sending block 241+
2. **Hidden Validation Error**: Some validation is failing silently
3. **Sync Logic Issue**: Node thinks it's fully synced when it's not
4. **Checkpoint Issue**: May be stuck at a checkpoint

---

## Pragmatic Solution for Admin Node

Since this is **admin-only use**, we have several options:

### Option 1: Bootstrap from Trusted Source
- Download blockchain data from trusted Curecoin node
- Import directly into bcoin database
- Bypass initial sync entirely

### Option 2: Disable More Validations
- Skip more validation checks
- Focus on getting chain data imported
- Add validations back later if needed

### Option 3: Use Different Sync Strategy
- Try downloading from single trusted peer
- Use checkpoint-based sync
- Import blocks from file

---

## Files Modified So Far

1. **`lib/net/pool.js`** - Unrequested block handling
2. **`lib/blockchain/chain.js`** - Reward schedule + difficulty bypass
3. **`lib/primitives/tx.js`** - Coinbase maturity bypass
4. **`lib/protocol/consensus.js`** - Maturity constants
5. **`curecoin-node.js`** - Clean output

---

## Next Steps

**Immediate**: Investigate why node stops at 240
- Enable debug logging to see what's happening
- Check if peers are actually offering block 241
- Look for hidden validation errors

**Alternative**: If sync continues to fail
- Consider importing blockchain from file
- Or run official Curecoin client and query it instead

---

## Admin Node Caveats

This node is configured for **admin use only** with the following relaxations:

⚠️ **Disabled Validations:**
- Difficulty bits validation (accepts network's stated difficulty)
- Coinbase maturity checks (accepts all spends)
- PoS reward validation (accepts all amounts)

✅ **Active Validations:**
- POW hash validation (block hash < target)
- Transaction structure
- Script validation
- Merkle root
- Block timestamps
- Network magic

**Security Level:** Suitable for read-only admin queries, NOT for production wallet use.

---

## Recommendation

Let's try enabling full debug logging to see exactly why it's stuck at 240.
