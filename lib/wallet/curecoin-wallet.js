/**
 * Simplified Curecoin Wallet
 * Hybrid approach: Keep bcoin networking but simplify wallet operations
 */

const { WalletDB } = require('./walletdb');
const { Wallet } = require('./wallet');
const TX = require('../primitives/tx');
const Output = require('../primitives/output');
const { Address } = require('../primitives/address');

class CurecoinWallet {
  constructor(options = {}) {
    this.wdb = new WalletDB({
      ...options,
      // Simplified options for Curecoin
      witness: false,
      verify: false, // Skip complex verification
    });

    this.network = options.network || require('../protocol/network').get('curecoin');
  }

  async open() {
    await this.wdb.open();
  }

  async close() {
    await this.wdb.close();
  }

  /**
   * Create or get primary wallet
   */
  async ensureWallet() {
    let wallet;
    try {
      wallet = await this.wdb.get('primary');
    } catch (e) {
      // Create new wallet
      wallet = await this.wdb.create({
        id: 'primary',
        witness: false,
        accountKey: null // Generate new key
      });
    }
    return wallet;
  }

  /**
   * Send Curecoin transaction (simplified)
   */
  async send(outputs, options = {}) {
    const wallet = await this.ensureWallet();

    // Convert simple format to MTX format
    const mtx = await wallet.createTX({
      outputs: outputs.map(out => ({
        address: Address.fromString(out.address, this.network),
        value: out.value
      })),
      rate: options.rate || 10000
    });

    // Sign and send
    await wallet.sign(mtx);

    if (!mtx.isSigned()) {
      throw new Error('Transaction could not be signed');
    }

    const tx = mtx.toTX();

    // Relay directly to avoid wallet API complexities
    await this.wdb.client.sendTX(tx);

    return tx;
  }

  /**
   * Get balance
   */
  async getBalance() {
    const wallet = await this.ensureWallet();
    return await wallet.getBalance();
  }

  /**
   * Get receive address
   */
  async getReceiveAddress() {
    const wallet = await this.ensureWallet();
    const account = await wallet.getAccount(0);
    return account.receiveAddress;
  }

  /**
   * Simplified transaction history
   */
  async getHistory() {
    const wallet = await this.ensureWallet();
    return await wallet.getHistory();
  }
}

module.exports = CurecoinWallet;