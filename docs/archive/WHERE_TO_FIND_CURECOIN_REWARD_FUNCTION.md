> Archived — see [CURECOIN_RUN.md](../../CURECOIN_RUN.md) for current operations.

# 🔍 Where to Find Curecoin Reward Function

## Quick Guide to Finding the C++ Reward Code

### Most Likely Locations:

#### 1. **main.cpp** or **main.h**
```bash
# Look for functions like:
GetProofOfWorkReward()
GetBlockValue()
GetBlockReward()
GetSubsidy()
```

#### 2. **kernel.cpp** or **kernel.h**
```bash
# Peercoin-based coins often put PoS/PoW logic here
GetProofOfStakeReward()
GetProofOfWorkReward()
```

#### 3. **validation.cpp** or **validation.h**
```bash
# Some coins put consensus rules here
CheckReward()
GetBlockReward()
```

---

## What to Search For

### In GitHub or Source Files:

```bash
# Search terms (in order of likelihood):
1. "GetProofOfWorkReward"
2. "GetBlockValue"
3. "nSubsidy"
4. "COIN_YEAR_REWARD"
5. "MAX_MINT_PROOF_OF_WORK"
6. "GetBlockReward"
```

---

## Example Patterns to Look For

### Bitcoin-Style Halving:
```cpp
int64_t GetBlockValue(int nHeight, int64_t nFees)
{
    int64_t nSubsidy = 50 * COIN;
    
    // Halving every 210,000 blocks
    nSubsidy >>= (nHeight / 210000);
    
    return nSubsidy + nFees;
}
```

### Peercoin-Style Continuous Decay:
```cpp
int64_t GetProofOfWorkReward(int64_t nCoinAge)
{
    int64_t nSubsidy = nCoinAge * COIN_YEAR_REWARD * 33 / (365 * 33 + 8);
    return nSubsidy;
}
```

### Hybrid (Both PoW and PoS):
```cpp
int64_t GetProofOfWorkReward(int nHeight)
{
    int64_t nSubsidy = 10 * COIN;
    
    if (nHeight < 100000)
        nSubsidy = 20 * COIN; // Early bonus
    
    // Decrease over time
    nSubsidy >>= (nHeight / 1000000);
    
    return nSubsidy;
}

int64_t GetProofOfStakeReward(int64_t nCoinAge, int nHeight)
{
    // Separate PoS reward calculation
    return nCoinAge * 0.05; // 5% annual
}
```

---

## Constants to Look For

```cpp
// These define the reward schedule
static const int64_t COIN = 100000000;          // 1 CURE in satoshis
static const int64_t MAX_MINT_PROOF_OF_WORK = ?;
static const int64_t COIN_YEAR_REWARD = ?;
static const int nSubsidyHalvingInterval = ?;

// Or in a params/chainparams file:
consensus.nSubsidyHalvingInterval = ?;
consensus.initialReward = ?;
```

---

## File Structure (Common Locations)

```
curecoin/
├── src/
│   ├── main.cpp              ← START HERE
│   ├── main.h
│   ├── kernel.cpp            ← THEN HERE
│   ├── kernel.h
│   ├── validation.cpp
│   ├── validation.h
│   ├── chainparams.cpp       ← Check for constants
│   └── consensus/
│       └── params.h          ← Check for constants
```

---

## If You Can't Find It:

### Option 1: Check Curecoin Documentation
- Look for "Block Reward Schedule" in docs
- Check the whitepaper
- Look at block explorers (they show actual rewards)

### Option 2: Use a Block Explorer
Visit a Curecoin block explorer and check:
- Block 0 (genesis) reward
- Block 1 reward (first real block)
- Block 1000 reward
- Block 100000 reward

This will show you the actual reward pattern.

### Option 3: Ask the Curecoin Community
- Discord / Telegram / Reddit
- "What is the block reward schedule?"
- "What is the initial PoW reward?"

---

## Once You Find It:

**Just paste the entire function in your response, like this:**

```cpp
int64_t GetProofOfWorkReward(int nHeight, int64_t nFees)
{
    // Paste the FULL function here
    // Including all logic, if-statements, constants, etc.
    return nSubsidy + nFees;
}
```

**Or provide these specific values:**
```
Initial Reward: ___ CURE
Halving Interval: ___ blocks
Genesis Reward: ___ CURE
Any special rules: (e.g., "first 10000 blocks have double reward")
```

---

## GitHub Search Examples

If Curecoin is on GitHub (e.g., `github.com/cygnusxi/CurecoinSource`):

```
# In the GitHub search bar:
repo:cygnusxi/CurecoinSource GetProofOfWorkReward
repo:cygnusxi/CurecoinSource GetBlockValue
repo:cygnusxi/CurecoinSource nSubsidy
repo:cygnusxi/CurecoinSource "COIN * " path:*.cpp
```

---

**That's it! Once you provide the function or values, I'll complete the implementation. 🚀**
