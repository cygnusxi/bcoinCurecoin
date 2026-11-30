#!/usr/bin/env node

/**
 * Analyze the C++ client transaction structure
 */

// Extract the raw transaction hex from the packet capture
const rawPayload = "e4e8e9e5747800000000000000000000db040000d21fd88001000000a8106a690830235c6ab87cea5fc4c7d9a8304d4e020198fb25caabbc2fe80eb33538bfe01d010000006c49304602210089772bad32b6b8ad62316ecc65dac1b98bc4b106730e121682e759730c0dec0b0221008c9e8fdcfda3e77fdcac26695ea451a7d34cca109eae7b23620a468f21777e9f0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdffffffff307047bde7e343d62797c56322e1f8aef6ea9117b503aaf8978de29cf45d2c5a010000006c493046022100eac1fea96df68ff1b33ca912e634c29503323e1c03dd3048f8050e2cfbb93a6d022100a846a082a856e08dee7e1f5b906417804493f90481e7de61a4ec5a832dd6e05a0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdffffffff76feb899df1f064a9675c6185100a0549eb5206be32cea22abd21ff7aafb96c7010000006a47304402202c68261eab9fadede087ba64e100f45a912ae55568d711595423a1ca353cdb7f0220365bef281eace85239740e8dea3e285689eb4f67c0d123052027e88e3c1a49fa0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdffffffffbb8f164ac1451a9540a18395ae542a8c8ea64455fabeb6799e36bdb34ef23b3f010000004847304402200e578042900d8110e1ca964ac058971ed2af4838fb2aa4d69d0d4f0b5fbbc24c02201718afbc362fc4972b51cc329a8fe6c6dc620bc345432e96a076d26217806fa501ffffffffd4d11dfc8efb23c9522c1649c5289ff4161be0dc6b2362240b6f57b0e0dc0491010000006b4830450221009073d2e07fead9c419f122ae2cf5fde0753ce3ecc1b22a21ac41f9766256089d02205d5d596bebe218340c4de416e6af894887a6dd9b6ad1b8e63e75e4612d38dd0a0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdfffffffff5596624997305c11d0169a7cbd1662b70950c21c9b1de3eaff4f138656aac2a010000006b483045022007eb5021549be1d6c1e9e3fcc9581d3e97d6892241c5b605dc4cb3fa3954c14c022100e929bf0d0e28c1b258f4979e2e4d627b67bf18e09a3104b69f016cbccb3ec32d0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdfffffffff975bb485470dad6c3d1d1452000851bfab5bc065390e646d4a6b05a59265eca010000006b483045022100c459182060cb2b68ea1547cff422c3d683bd09f90808ad619c8a0edcb3b82a5f02205011539bac3a30d36665bfb21523bdabaf2d1e4353c9d2bbb744778d65eba7890121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdfffffffffec275ef63e407de20aa6781746c3154d1d31bd7e95f2018024cc92c62d6b26b010000006a47304402203984faef0b49ea862d6b57f74aff8238a27b4fd2b5298e0e1e89bc1753fdf04102205188210fb1cb82eac7521ee1e0863fdd578ada6f083a6c389e2f9784f80bcf3b0121033f239a3c379a9014cf394c295eacbc4ee3c94bdbd7a58d4769877024eb7124fdffffffff0211270000000000001976a91406148a5c15c634e136141e65788b5486318ea18688ac40787d01000000001976a914dbe16dc8f8f3aacb1caae7aafae696b69306645088ac000000000b746578743a66696e646d65";

// Remove the Bitcoin protocol header (first 24 bytes: magic + command + length + checksum)
const txHex = rawPayload.slice(48); // Skip 24 bytes * 2 hex chars per byte = 48 hex chars

console.log('=== C++ CLIENT TRANSACTION ANALYSIS ===\n');
console.log('Raw payload length:', rawPayload.length / 2, 'bytes');
console.log('Transaction hex length:', txHex.length / 2, 'bytes');
console.log('Transaction hex:');
console.log(txHex);
console.log();

// Let's parse the transaction structure manually
function parseTxHex(hex) {
  let offset = 0;

  function readBytes(count) {
    const result = hex.slice(offset, offset + count * 2);
    offset += count * 2;
    return result;
  }

  function readUint32LE() {
    const bytes = readBytes(4);
    return parseInt(bytes.match(/../g).reverse().join(''), 16);
  }

  function readVarInt() {
    const first = parseInt(readBytes(1), 16);
    if (first < 0xfd) return first;
    if (first === 0xfd) return readUint32LE() & 0xffff;
    if (first === 0xfe) return readUint32LE();
    return readUint32LE() * 0x100000000 + readUint32LE();
  }

  console.log('Parsing transaction structure:');

  // Version
  const version = readUint32LE();
  console.log(`Version: ${version}`);

  // Timestamp (Curecoin specific)
  const timestamp = readUint32LE();
  console.log(`Timestamp: ${timestamp} (${new Date(timestamp * 1000).toISOString()})`);

  // Input count
  const inputCount = readVarInt();
  console.log(`Input count: ${inputCount}`);

  // Parse inputs
  for (let i = 0; i < inputCount; i++) {
    console.log(`\nInput ${i}:`);
    const prevTx = readBytes(32);
    console.log(`  Prev TX: ${prevTx}`);
    const prevIndex = readUint32LE();
    console.log(`  Prev Index: ${prevIndex}`);

    // Script length
    const scriptLen = readVarInt();
    console.log(`  Script length: ${scriptLen}`);
    const script = readBytes(scriptLen);
    console.log(`  Script: ${script}`);

    const sequence = readUint32LE();
    console.log(`  Sequence: ${sequence}`);
  }

  // Output count
  const outputCount = readVarInt();
  console.log(`\nOutput count: ${outputCount}`);

  // Parse outputs
  for (let i = 0; i < outputCount; i++) {
    console.log(`\nOutput ${i}:`);
    const value = readUint32LE() + readUint32LE() * 0x100000000;
    console.log(`  Value: ${value} satoshis (${(value / 1000000).toFixed(6)} CURE)`);

    const scriptLen = readVarInt();
    console.log(`  Script length: ${scriptLen}`);
    const script = readBytes(scriptLen);
    console.log(`  Script: ${script}`);
  }

  // Locktime
  const locktime = readUint32LE();
  console.log(`\nLocktime: ${locktime}`);

  console.log(`\nRemaining bytes: ${(hex.length - offset) / 2}`);
  if (offset < hex.length) {
    console.log('Remaining data:', hex.slice(offset));
  }
}

parseTxHex(txHex);