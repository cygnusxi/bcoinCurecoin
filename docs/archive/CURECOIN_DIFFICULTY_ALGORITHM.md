> Archived — see [CURECOIN_RUN.md](../../CURECOIN_RUN.md) for current operations.

# Curecoin Difficulty Retargeting Algorithm

**Status:** Not implemented (documented for future enhancement)  
**Priority:** Medium (node works without it, but would improve security)  
**Complexity:** Medium (~100-150 lines of code)

---

## Current Approach

The node currently **skips difficulty validation** (`bad-diffbits` check) and relies on:
1. POW hash validation (block hash < target) - **ACTIVE**
2. Network consensus (longest valid chain)

This is **safe enough for production** but not ideal for maximum security.

---

## Curecoin's Algorithm

Curecoin uses **Peercoin-style exponential moving average** retargeting:

- Adjusts difficulty **every block** (not every N blocks like Bitcoin)
- Separate difficulty limits for PoW and PoS
- Uses last 2 blocks of the same type (PoW or PoS)
- Exponential moving average toward target block spacing

### C++ Source Code

```cpp
unsigned int static GetNextTargetRequired(const CBlockIndex* pindexLast, bool fProofOfStake)
{
    CBigNum bnTargetLimit = bnProofOfWorkLimit;

    if(fProofOfStake)
    {
        // Proof-of-Stake blocks has own target limit since nVersion=3 supermajority on mainNet
        if(fTestNet)
            bnTargetLimit = bnProofOfStakeLimit;
        else
        {
            if(pindexLast->nHeight + 1 > 15000)
                bnTargetLimit = bnProofOfStakeLimit;
            else if(pindexLast->nHeight + 1 > 14060)
                bnTargetLimit = bnProofOfStakeHardLimit;
        }
    }

    if (pindexLast == NULL)
        return bnTargetLimit.GetCompact(); // genesis block

    const CBlockIndex* pindexPrev = GetLastBlockIndex(pindexLast, fProofOfStake);
    if (pindexPrev->pprev == NULL)
        return bnTargetLimit.GetCompact(); // first block
    const CBlockIndex* pindexPrevPrev = GetLastBlockIndex(pindexPrev->pprev, fProofOfStake);
    if (pindexPrevPrev->pprev == NULL)
        return bnTargetLimit.GetCompact(); // second block

    int64 nActualSpacing = pindexPrev->GetBlockTime() - pindexPrevPrev->GetBlockTime();

    // ppcoin: target change every block
    // ppcoin: retarget with exponential moving toward target spacing
    CBigNum bnNew;
    bnNew.SetCompact(pindexPrev->nBits);
    
    // After hardfork: 4 minute PoS target
    if (pindexLast->nHeight > (int)HF_BLOCK) 
        nStakeTargetSpacing = 4 * 60; // 4 minute target enforced
    
    int64 nTargetSpacing = fProofOfStake 
        ? nStakeTargetSpacing 
        : std::min(nTargetSpacingWorkMax, (int64) nStakeTargetSpacing * (1 + pindexLast->nHeight - pindexPrev->nHeight));
    
    int64 nInterval = nTargetTimespan / nTargetSpacing;
    
    // Exponential moving average formula
    bnNew *= ((nInterval - 1) * nTargetSpacing + nActualSpacing + nActualSpacing);
    bnNew /= ((nInterval + 1) * nTargetSpacing);

    if (bnNew > bnTargetLimit)
        bnNew = bnTargetLimit;

    return bnNew.GetCompact();
}
```

### Constants

```cpp
static CBigNum bnProofOfWorkLimit(~uint256(0) >> 20);      // PoW difficulty limit
static CBigNum bnProofOfStakeLimit(~uint256(0) >> 24);      // PoS difficulty limit
static CBigNum bnProofOfStakeHardLimit(~uint256(0) >> 30);  // PoS hard limit (pre-15000)

unsigned int nStakeTargetSpacing = 1 * 600; // 600 seconds (10 min) block spacing
const int64 nTargetTimespan = 7 * 24 * 60 * 60; // 1 week
const unsigned int HF_BLOCK = 257322; // Hardfork block
```

---

## Implementation Plan (Future)

### 1. Add Helper Function: `getLastBlockIndex()`

```javascript
/**
 * Get the last block index of a specific type (PoW or PoS)
 * @param {ChainEntry} entry - Current entry
 * @param {Boolean} fProofOfStake - Looking for PoS block?
 * @returns {ChainEntry}
 */
async getLastBlockIndex(entry, fProofOfStake) {
  while (entry && entry.height > 0) {
    // Determine if entry is PoS or PoW
    // PoS blocks have coinstake transaction as tx[0] or tx[1]
    const block = await this.getBlock(entry.hash);
    const isPoS = this.isProofOfStake(block);
    
    if (isPoS === fProofOfStake)
      return entry;
    
    entry = await this.getPrevious(entry);
  }
  
  return entry;
}
```

### 2. Add Helper Function: `isProofOfStake()`

```javascript
/**
 * Check if block is Proof-of-Stake
 * @param {Block} block
 * @returns {Boolean}
 */
isProofOfStake(block) {
  // PoS blocks have a coinstake transaction
  // Coinstake tx has empty input script in first input
  // and spends an existing UTXO (not coinbase)
  
  if (block.txs.length < 2)
    return false;
  
  const tx = block.txs[1]; // Second tx in PoS block
  
  // Check if it's a coinstake transaction
  if (tx.inputs.length === 0)
    return false;
  
  // Coinstake has empty script in first input
  if (tx.inputs[0].script.raw.length !== 0)
    return false;
  
  return true;
}
```

### 3. Replace `getTarget()` Method

```javascript
async getTarget(time, prev) {
  const pow = this.network.pow;
  
  // Genesis
  if (!prev)
    return pow.bits;
  
  // Determine if next block should be PoS or PoW
  const fProofOfStake = this.shouldBeProofOfStake(prev);
  
  // Get difficulty limit
  let bnTargetLimit;
  if (fProofOfStake) {
    if (prev.height + 1 > 15000)
      bnTargetLimit = this.bnProofOfStakeLimit;
    else if (prev.height + 1 > 14060)
      bnTargetLimit = this.bnProofOfStakeHardLimit;
    else
      bnTargetLimit = this.bnProofOfStakeLimit;
  } else {
    bnTargetLimit = this.bnProofOfWorkLimit;
  }
  
  // Get last block of same type
  const pindexPrev = await this.getLastBlockIndex(prev, fProofOfStake);
  if (!pindexPrev.prevBlock || pindexPrev.height === 0)
    return bnTargetLimit.toCompact();
  
  const pindexPrevPrev = await this.getLastBlockIndex(
    await this.getPrevious(pindexPrev),
    fProofOfStake
  );
  if (!pindexPrevPrev.prevBlock || pindexPrevPrev.height === 0)
    return bnTargetLimit.toCompact();
  
  // Calculate actual spacing
  const nActualSpacing = pindexPrev.time - pindexPrevPrev.time;
  
  // Get target from previous block
  const bnNew = consensus.fromCompact(pindexPrev.bits);
  
  // Calculate target spacing
  const HF_BLOCK = 257322;
  let nStakeTargetSpacing = 10 * 60; // 10 minutes
  if (prev.height > HF_BLOCK)
    nStakeTargetSpacing = 4 * 60; // 4 minutes after hardfork
  
  const nTargetTimespan = 7 * 24 * 60 * 60; // 1 week
  const nTargetSpacingWorkMax = 12 * nStakeTargetSpacing; // 2 hours
  
  const nTargetSpacing = fProofOfStake
    ? nStakeTargetSpacing
    : Math.min(nTargetSpacingWorkMax, 
               nStakeTargetSpacing * (1 + prev.height - pindexPrev.height));
  
  const nInterval = Math.floor(nTargetTimespan / nTargetSpacing);
  
  // Exponential moving average
  bnNew.imuln((nInterval - 1) * nTargetSpacing + nActualSpacing + nActualSpacing);
  bnNew.idivn((nInterval + 1) * nTargetSpacing);
  
  // Clamp to limit
  if (bnNew.cmp(bnTargetLimit) > 0)
    bnNew = bnTargetLimit;
  
  return consensus.toCompact(bnNew);
}
```

### 4. Add Constants to Network Config

```javascript
// In lib/protocol/networks.js
curecoin.pow = {
  // ... existing ...
  
  // Curecoin-specific difficulty limits
  proofOfWorkLimit: new BN(
    '00000fffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
    'hex'
  ), // ~uint256(0) >> 20
  
  proofOfStakeLimit: new BN(
    '00000000ffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
    'hex'
  ), // ~uint256(0) >> 24
  
  proofOfStakeHardLimit: new BN(
    '0000000003ffffffffffffffffffffffffffffffffffffffffffffffffffffff',
    'hex'
  ), // ~uint256(0) >> 30
  
  stakeTargetSpacing: 10 * 60, // 10 minutes (4 min after HF)
  targetSpacingWorkMax: 2 * 60 * 60 // 2 hours
};
```

---

## Testing Plan

1. **Unit tests** - Test retargeting math with known values
2. **Historical validation** - Compare calculated difficulty with real blocks
3. **Edge cases** - Genesis, first blocks, hardfork boundary
4. **PoW/PoS transition** - Verify separate difficulty tracking

---

## Benefits of Implementation

✅ **Proper difficulty validation** - Reject blocks with incorrect difficulty  
✅ **Network security** - Don't rely solely on longest chain  
✅ **Attack prevention** - Detect difficulty manipulation  
✅ **Compliance** - Match official Curecoin client behavior  

---

## Current Mitigation

Without this implementation, the node still has:
- ✅ POW hash validation (prevents fake blocks)
- ✅ Transaction validation
- ✅ Reward validation (PoW era)
- ✅ Network consensus (follows majority)

**Risk Level:** Low to Medium
- Low for syncing with honest majority
- Medium if network has dishonest miners

---

## Estimated Implementation Time

- **Coding:** 2-3 hours
- **Testing:** 2-4 hours
- **Total:** 4-7 hours

---

## Priority

**Medium** - Should be implemented eventually, but not blocking production use.

**When to implement:**
1. After initial sync completes successfully
2. Before handling significant value
3. If network reliability is questionable
4. If you want to match official client behavior exactly

---

## References

- C++ source: `main.cpp` - `GetNextTargetRequired()`
- Similar implementation: Peercoin, Novacoin
- Algorithm style: Exponential moving average retargeting
