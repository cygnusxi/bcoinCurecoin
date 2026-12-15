"""
Curecoin Master Script
Comprehensive, user-friendly tool for managing Curecoin wallets and operations
Built on bcoin HTTP API with enhanced features and Flask-ready architecture

Features:
- Wallet management (create, list, backup, import, delete)
- Transaction operations (send, validate addresses, fee estimation)
- Node monitoring and status
- CLI interface with subcommands
- Structured data output for web integration
- Comprehensive error handling and validation
- Curecoin-specific decimal handling (6 decimal places)

Usage:
    python CureMaster.py wallet list
    python CureMaster.py wallet create mywallet
    python CureMaster.py send Babc123... 1.5
    python CureMaster.py validate Babc123...
    python CureMaster.py node status

Environment Variables:
    CURECOIN_WALLET_URL - Wallet server URL (default: http://127.0.0.1:9913)
    CURECOIN_API_KEY - API key for authentication (default: x)
"""
import requests
import json
import sys
import argparse
from datetime import datetime
import os
from typing import Dict, List, Optional, Tuple, Union

class Config:
    """Configuration class for Curecoin Master"""

    def __init__(self):
        self.DEFAULT_WALLET_URL = 'http://127.0.0.1:9913'
        self.DEFAULT_API_KEY = 'x'
        self.CURECOIN_DECIMALS = 6  # Curecoin uses 6 decimal places
        self.MAX_AMOUNT = 1000000  # Maximum transaction amount
        self.DEFAULT_FEE_RATE = 200  # Default fee rate in sat/byte

    def get_wallet_url(self) -> str:
        return os.getenv('CURECOIN_WALLET_URL', self.DEFAULT_WALLET_URL)

    def get_api_key(self) -> str:
        return os.getenv('CURECOIN_API_KEY', self.DEFAULT_API_KEY)

# Global configuration instance
config = Config()

class CureMaster:
    """Main Curecoin management class"""

    def __init__(self, wallet_url=None, api_key=None):
        self.config = config
        self.wallet_url = wallet_url or self.config.get_wallet_url()
        self.api_key = api_key or self.config.get_api_key()
        self.session = requests.Session()
        self.session.auth = ('x', self.api_key)
        self.session.headers.update({'Content-Type': 'application/json'})

    def format_amount(self, satoshis: int) -> str:
        """Format satoshis to CURE with proper decimal places"""
        return ".6f"

    def parse_amount(self, amount_str: str) -> int:
        """Parse CURE amount string to satoshis"""
        try:
            amount = float(amount_str)
            return int(amount * (10 ** self.config.CURECOIN_DECIMALS))
        except (ValueError, TypeError):
            raise ValueError(f"Invalid amount: {amount_str}")

    def validate_amount(self, amount: float) -> bool:
        """Validate transaction amount"""
        return 0 < amount <= self.config.MAX_AMOUNT

    def rpc(self, method, endpoint, data=None, silent=False):
        """Make HTTP request to wallet API"""
        url = f"{self.wallet_url}{endpoint}"

        try:
            if not silent:
                print(f"   → {method} {endpoint}")

            if method == 'GET':
                response = self.session.get(url)
            elif method == 'POST':
                response = self.session.post(url, json=data)
            elif method == 'PUT':
                response = self.session.put(url, json=data)
            elif method == 'DELETE':
                response = self.session.delete(url)

            return response.json(), response.status_code
        except requests.exceptions.ConnectionError:
            return {"error": "Cannot connect to wallet server"}, 0
        except Exception as e:
            return {"error": str(e)}, 0

    def check_connection(self):
        """Check if wallet server is accessible"""
        _, status = self.rpc('GET', '/', silent=True)
        return status == 200

    def list_wallets(self) -> List[Dict]:
        """List all wallets - returns structured data"""
        result, status = self.rpc('GET', '/wallet', silent=True)
        if status == 200:
            wallets = result
            wallet_list = []
            if wallets:
                for wallet_id in wallets:
                    wallet, _ = self.rpc('GET', f'/wallet/{wallet_id}', silent=True)
                    balance, _ = self.rpc('GET', f'/wallet/{wallet_id}/balance', silent=True)

                    wallet_info = {
                        'id': wallet_id,
                        'wid': wallet.get('wid'),
                        'watchOnly': wallet.get('watchOnly', False),
                        'balance': {
                            'confirmed': balance.get('confirmed', 0) / 1e6 if balance else 0,
                            'unconfirmed': balance.get('unconfirmed', 0) / 1e6 if balance else 0
                        }
                    }
                    wallet_list.append(wallet_info)

                    # Console output for CLI
                    print(f"\n  • {wallet_id}")
                    print(f"    WID: {wallet.get('wid')}")
                    print(f"    Watch Only: {wallet.get('watchOnly', False)}")
                    if balance:
                        confirmed = balance.get('confirmed', 0) / 1e6
                        print(f"    Balance: {confirmed:.8f} CURE")
            else:
                print("  No wallets found")
            return wallet_list
        else:
            print(f"  ❌ Error: {result}")
            return []

    def wallet_info(self, wallet_id='primary'):
        """Get detailed wallet information"""
        print(f"\n=== WALLET INFO: {wallet_id} ===")

        wallet, status = self.rpc('GET', f'/wallet/{wallet_id}')
        if status != 200:
            print(f"❌ Wallet not found: {wallet}")
            return

        print(f"\nGeneral:")
        print(f"  WID: {wallet.get('wid')}")
        print(f"  Watch Only: {wallet.get('watchOnly', False)}")

        # Get balance
        balance, status = self.rpc('GET', f'/wallet/{wallet_id}/balance', silent=True)
        if status == 200:
            print(f"\nBalance:")
            print(f"  Confirmed:   {balance.get('confirmed', 0) / 1e6:.6f} CURE")
            print(f"  Unconfirmed: {balance.get('unconfirmed', 0) / 1e6:.6f} CURE")
            print(f"  Total:       {(balance.get('confirmed', 0) + balance.get('unconfirmed', 0)) / 1e6:.6f} CURE")

        # Get account info
        account, status = self.rpc('GET', f'/wallet/{wallet_id}/account/default', silent=True)
        if status == 200:
            print(f"\nDefault Account:")
            print(f"  Receive Address: {account.get('receiveAddress')}")
            print(f"  Receive Depth: {account.get('receiveDepth', 0)}")
            print(f"  Change Depth: {account.get('changeDepth', 0)}")

    def get_new_address(self, wallet_id='primary', account='default'):
        """Generate a new receive address"""
        print(f"\n=== NEW ADDRESS: {wallet_id}/{account} ===")

        result, status = self.rpc('POST', f'/wallet/{wallet_id}/address', {
            'account': account
        })

        if status == 200:
            address = result.get('address')
            print(f"\n  📬 New Address: {address}")
            if address and address.startswith('B'):
                print("     ✅ Valid Curecoin address")
            return address
        else:
            print(f"  ❌ Error: {result}")
            return None

    def list_transactions(self, wallet_id='primary', limit=10):
        """List recent transactions"""
        print(f"\n=== TRANSACTIONS: {wallet_id} (last {limit}) ===")

        result, status = self.rpc('GET', f'/wallet/{wallet_id}/tx/history?limit={limit}', silent=True)

        if status == 200:
            txs = result
            if txs:
                for tx in txs:
                    print(f"\n  TX: {tx.get('hash', 'Unknown')[:16]}...")
                    print(f"     Height: {tx.get('height', 'Unconfirmed')}")
                    print(f"     Confirmations: {tx.get('confirmations', 0)}")
                    print(f"     Time: {tx.get('time', 'Unknown')}")
            else:
                print("  No transactions found")
        else:
            print(f"  ❌ Error: {result}")

    def send_coins(self, wallet_id='primary', to_address='', amount=0.0, passphrase='', fee_rate=200):
        """Send coins (requires unlocked wallet)"""
        print(f"\n=== SEND COINS: {wallet_id} ===")

        # Input validation
        if not to_address or not isinstance(to_address, str):
            print("❌ Invalid recipient address")
            return

        if not self.validate_address(to_address):
            print("❌ Invalid Curecoin address format")
            return

        try:
            amount = float(amount)
        except (ValueError, TypeError):
            print("❌ Invalid amount - must be a number")
            return

        if amount <= 0:
            print("❌ Amount must be greater than 0")
            return

        if amount > 1000000:  # Reasonable upper limit
            print("❌ Amount too large (max 1,000,000 CURE)")
            return

        try:
            fee_rate = int(fee_rate)
        except (ValueError, TypeError):
            print("❌ Invalid fee rate - must be a number")
            fee_rate = 200

        if fee_rate < 1 or fee_rate > 10000:
            print("⚠️  Fee rate seems unusual, using default 200 sat/byte")
            fee_rate = 200

        # Check balance first
        balance, status = self.rpc('GET', f'/wallet/{wallet_id}/balance')
        if status != 200:
            print(f"❌ Cannot check balance: {balance}")
            return

        available = balance.get('confirmed', 0) + balance.get('unconfirmed', 0)
        if available < (amount * 1e6):
            print("❌ Insufficient balance!")
            print(f"   Available: {available / 1e6:.6f} CURE")
            print(f"   Requested: {amount} CURE")
            return

        # Convert amount to satoshis
        amount_satoshis = int(amount * 1e6)

        data = {
            'outputs': [{
                'address': to_address,
                'value': amount_satoshis
            }],
            'rate': fee_rate  # Fee rate
        }

        if passphrase:
            data['passphrase'] = passphrase

        print(f"  Sending {amount} CURE to {to_address}")
        print(f"  Available balance: {available / 1e6:.6f} CURE")
        print(f"  Fee rate: {fee_rate} sat/byte")

        # Try the simple send first
        print("  Attempting simple send...")
        send_result, status = self.rpc('POST', f'/wallet/{wallet_id}/send', data)

        if status == 200:
            print("  ✅ Transaction sent successfully!")
            print(f"     TX Hash: {send_result.get('hash')}")
            return send_result
        else:
            print("  ⚠️  Simple send failed, trying step-by-step...")
            print("  Creating transaction...")
            tx_data, status = self.rpc('POST', f'/wallet/{wallet_id}/create', data)

            if status != 200:
                print(f"❌ Error creating transaction: {tx_data}")
                return None

            print("  Signing and broadcasting...")
            sign_result, status = self.rpc('POST', f'/wallet/{wallet_id}/sign', {
                'tx': tx_data.get('hex'),
                'passphrase': passphrase if passphrase else None,
                'broadcast': True  # Sign and broadcast in one step
            })

            if status == 200:
                print("  ✅ Transaction sent successfully!")
                print(f"     TX Hash: {sign_result.get('hash')}")
                return sign_result
            else:
                print(f"  ❌ Error in step-by-step send: {sign_result}")
                return None

    def create_wallet(self, wallet_id, passphrase=''):
        """Create a new wallet"""
        print(f"\n=== CREATE WALLET: {wallet_id} ===")

        data = {
            'witness': False,      # CRITICAL: Curecoin does NOT support SegWit
            'watchOnly': False
        }

        if passphrase:
            data['passphrase'] = passphrase

        result, status = self.rpc('PUT', f'/wallet/{wallet_id}', data)

        if status == 200:
            print(f"  ✅ Wallet '{wallet_id}' created!")
            print(f"     WID: {result.get('wid')}")

            # Get first address
            account, _ = self.rpc('GET', f'/wallet/{wallet_id}/account/default', silent=True)
            if account:
                print(f"     Address: {account.get('receiveAddress')}")
            return result
        else:
            print(f"  ❌ Error: {result}")
            return None

    def wallet_backup(self, wallet_id='primary', passphrase=''):
        """Backup wallet (export master key)"""
        print(f"\n=== WALLET BACKUP: {wallet_id} ===")

        data = {}
        if passphrase:
            data['passphrase'] = passphrase

        result, status = self.rpc('GET', f'/wallet/{wallet_id}/master', silent=True)

        if status == 200:
            print("  ✅ Wallet backup data retrieved")
            print("  ⚠️  WARNING: Save this information securely!")
            print("  ⚠️  Never share your private keys or seed phrases!")
            print(f"\n  Encrypted: {result.get('encrypted', 'Unknown')}")
            print(f"  Key: {result.get('key', 'Not available')}")
            return result
        else:
            print(f"  ❌ Error: {result}")
            return None

    def import_wallet(self, wallet_id, master_key, passphrase=''):
        """Import wallet from master key"""
        print(f"\n=== IMPORT WALLET: {wallet_id} ===")

        data = {
            'witness': False,
            'watchOnly': False,
            'key': master_key
        }

        if passphrase:
            data['passphrase'] = passphrase

        result, status = self.rpc('PUT', f'/wallet/{wallet_id}', data)

        if status == 200:
            print(f"  ✅ Wallet '{wallet_id}' imported!")
            print(f"     WID: {result.get('wid')}")
            return result
        else:
            print(f"  ❌ Error: {result}")
            return None

    def delete_wallet(self, wallet_id):
        """Delete a wallet (dangerous operation)"""
        print(f"\n=== DELETE WALLET: {wallet_id} ===")
        print("  ⚠️  WARNING: This will permanently delete the wallet!")
        print("  ⚠️  Make sure you have backed up your keys first!")

        confirm = input("  Type 'DELETE' to confirm: ")
        if confirm != 'DELETE':
            print("  ❌ Operation cancelled")
            return False

        result, status = self.rpc('DELETE', f'/wallet/{wallet_id}')

        if status == 200:
            print(f"  ✅ Wallet '{wallet_id}' deleted")
            return True
        else:
            print(f"  ❌ Error: {result}")
            return False

    def get_wallet_accounts(self, wallet_id='primary'):
        """List all accounts in a wallet"""
        print(f"\n=== ACCOUNTS: {wallet_id} ===")

        result, status = self.rpc('GET', f'/wallet/{wallet_id}/account', silent=True)

        if status == 200:
            accounts = result
            if accounts:
                for account_name in accounts:
                    account, _ = self.rpc('GET', f'/wallet/{wallet_id}/account/{account_name}', silent=True)
                    if account:
                        print(f"\n  • {account_name}")
                        print(f"    Receive Address: {account.get('receiveAddress')}")
                        print(f"    Receive Depth: {account.get('receiveDepth', 0)}")
                        print(f"    Change Depth: {account.get('changeDepth', 0)}")
            else:
                print("  No accounts found")
        else:
            print(f"  ❌ Error: {result}")

    def validate_address(self, address):
        """Validate a Curecoin address"""
        print(f"\n=== VALIDATE ADDRESS ===")

        try:
            # Basic validation for Curecoin addresses
            if not address:
                print("  ❌ Empty address")
                return False

            if not isinstance(address, str):
                print("  ❌ Address must be a string")
                return False

            if not address.startswith('B'):
                print("  ❌ Invalid prefix (should start with 'B')")
                return False

            if len(address) != 34:
                print(f"  ❌ Invalid length ({len(address)} chars, should be 34)")
                return False

            # Check for valid base58 characters
            valid_chars = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
            for char in address:
                if char not in valid_chars:
                    print(f"  ❌ Invalid character '{char}' in address")
                    return False

            print(f"  ✅ Address appears valid: {address}")
            return True

        except Exception as e:
            print(f"  ❌ Error validating address: {str(e)}")
            return False

    def estimate_fee(self, wallet_id='primary', amount=0.0, address=''):
        """Estimate transaction fee"""
        print(f"\n=== FEE ESTIMATION ===")

        if not address or amount <= 0:
            print("  ❌ Invalid parameters")
            return

        amount_satoshis = int(amount * 1e6)

        data = {
            'outputs': [{
                'address': address,
                'value': amount_satoshis
            }]
        }

        result, status = self.rpc('POST', f'/wallet/{wallet_id}/create', data)

        if status == 200:
            fee = result.get('fee', 0) / 1e6
            print(f"  Estimated fee: {fee:.6f} CURE")
            print(f"  Total cost: {amount + fee:.6f} CURE")
            return fee
        else:
            print(f"  ❌ Error estimating fee: {result}")
            return None

def show_help():
    """Show available commands"""
    print("\n=== CURECOIN MASTER SCRIPT ===")
    print("Comprehensive wallet management tool for Curecoin")
    print("\nUsage: python CureMaster.py <command> [options]")
    print("\nWallet Commands:")
    print("  wallet list                    - List all wallets")
    print("  wallet info [wallet]           - Show wallet details")
    print("  wallet create <name>           - Create new wallet")
    print("  wallet balance [wallet]        - Show wallet balance")
    print("  wallet address [wallet]        - Generate new address")
    print("  wallet transactions [wallet]   - List recent transactions")
    print("  wallet backup [wallet]         - Backup wallet (export master key)")
    print("  wallet import <name> <key>     - Import wallet from master key")
    print("  wallet delete <wallet>         - Delete wallet (dangerous!)")
    print("  wallet accounts [wallet]       - List wallet accounts")
    print("\nTransaction Commands:")
    print("  send <address> <amount>        - Send coins")
    print("  validate <address>             - Validate Curecoin address")
    print("  fee <address> <amount>         - Estimate transaction fee")
    print("\nNode Commands:")
    print("  node status                    - Show node status")
    print("  node info                      - Show node information")
    print("\nGlobal Options:")
    print("  --url URL                      - Wallet server URL")
    print("  --api-key KEY                  - API key for authentication")
    print("\nExamples:")
    print("  python CureMaster.py wallet list")
    print("  python CureMaster.py wallet create mywallet")
    print("  python CureMaster.py wallet balance --wallet mywallet")
    print("  python CureMaster.py send Babc123... 1.5 --wallet primary")
    print("  python CureMaster.py validate Babc123...")
    print("  python CureMaster.py node status")

def main():
    parser = argparse.ArgumentParser(
        description='Curecoin Master Script - Comprehensive wallet management',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python CureMaster.py wallet list
  python CureMaster.py wallet create newwallet
  python CureMaster.py wallet balance --wallet mywallet
  python CureMaster.py send Babc123... 1.5 --wallet primary
  python CureMaster.py node status
        """
    )

    # Global options
    parser.add_argument('--url', default=config.get_wallet_url(),
                       help=f'Wallet server URL (default: {config.get_wallet_url()})')
    parser.add_argument('--api-key', default=config.get_api_key(),
                       help=f'API key for authentication (default: {config.get_api_key()})')

    # Subcommands
    subparsers = parser.add_subparsers(dest='command', help='Available commands')

    # Wallet commands
    wallet_parser = subparsers.add_parser('wallet', help='Wallet operations')
    wallet_subparsers = wallet_parser.add_subparsers(dest='wallet_command', help='Wallet subcommands')

    # wallet list
    wallet_subparsers.add_parser('list', help='List all wallets')

    # wallet info
    info_parser = wallet_subparsers.add_parser('info', help='Show wallet information')
    info_parser.add_argument('wallet', nargs='?', default='primary', help='Wallet ID')

    # wallet create
    create_parser = wallet_subparsers.add_parser('create', help='Create new wallet')
    create_parser.add_argument('name', help='Wallet name')
    create_parser.add_argument('--passphrase', help='Wallet passphrase (optional)')

    # wallet balance
    balance_parser = wallet_subparsers.add_parser('balance', help='Show wallet balance')
    balance_parser.add_argument('wallet', nargs='?', default='primary', help='Wallet ID')

    # wallet address
    address_parser = wallet_subparsers.add_parser('address', help='Generate new address')
    address_parser.add_argument('wallet', nargs='?', default='primary', help='Wallet ID')
    address_parser.add_argument('--account', default='default', help='Account name')

    # wallet transactions
    tx_parser = wallet_subparsers.add_parser('transactions', help='List wallet transactions')
    tx_parser.add_argument('wallet', nargs='?', default='primary', help='Wallet ID')
    tx_parser.add_argument('--limit', type=int, default=10, help='Number of transactions to show')

    # wallet backup
    backup_parser = wallet_subparsers.add_parser('backup', help='Backup wallet')
    backup_parser.add_argument('wallet', nargs='?', default='primary', help='Wallet ID')
    backup_parser.add_argument('--passphrase', help='Wallet passphrase')

    # wallet import
    import_parser = wallet_subparsers.add_parser('import', help='Import wallet from master key')
    import_parser.add_argument('name', help='Wallet name')
    import_parser.add_argument('key', help='Master key')
    import_parser.add_argument('--passphrase', help='Wallet passphrase')

    # wallet delete
    delete_parser = wallet_subparsers.add_parser('delete', help='Delete wallet')
    delete_parser.add_argument('wallet', help='Wallet ID to delete')

    # wallet accounts
    wallet_subparsers.add_parser('accounts', help='List wallet accounts')

    # Send command
    send_parser = subparsers.add_parser('send', help='Send coins')
    send_parser.add_argument('address', help='Recipient address')
    send_parser.add_argument('amount', type=float, help='Amount to send (in CURE)')
    send_parser.add_argument('--wallet', default='primary', help='Source wallet')
    send_parser.add_argument('--passphrase', help='Wallet passphrase (if encrypted)')
    send_parser.add_argument('--fee-rate', type=int, default=200, help='Fee rate (sat/byte)')

    # Validate command
    validate_parser = subparsers.add_parser('validate', help='Validate address')
    validate_parser.add_argument('address', help='Address to validate')

    # Fee estimation command
    fee_parser = subparsers.add_parser('fee', help='Estimate transaction fee')
    fee_parser.add_argument('address', help='Recipient address')
    fee_parser.add_argument('amount', type=float, help='Amount to send (in CURE)')
    fee_parser.add_argument('--wallet', default='primary', help='Source wallet')

    # Node commands
    node_parser = subparsers.add_parser('node', help='Node operations')
    node_subparsers = node_parser.add_subparsers(dest='node_command', help='Node subcommands')

    # node status
    node_subparsers.add_parser('status', help='Show node status')

    # node info
    node_subparsers.add_parser('info', help='Show node information')

    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        return

    # Initialize master script
    master = CureMaster(wallet_url=args.url, api_key=args.api_key)

    # Check connection for commands that need it
    if args.command in ['wallet', 'send']:
        if not master.check_connection():
            print("❌ Cannot connect to wallet server. Is the node running?")
            print(f"   Expected: {args.url}")
            return

    # Handle commands
    if args.command == 'wallet':
        if args.wallet_command == 'list':
            master.list_wallets()

        elif args.wallet_command == 'info':
            master.wallet_info(args.wallet)

        elif args.wallet_command == 'create':
            master.create_wallet(args.name, getattr(args, 'passphrase', ''))

        elif args.wallet_command == 'balance':
            balance, status = master.rpc('GET', f'/wallet/{args.wallet}/balance')
            if status == 200:
                print(f"\n💰 Balance for '{args.wallet}':")
                print(f"   Confirmed:   {balance.get('confirmed', 0) / 1e6:.6f} CURE")
                print(f"   Unconfirmed: {balance.get('unconfirmed', 0) / 1e6:.6f} CURE")
                total = (balance.get('confirmed', 0) + balance.get('unconfirmed', 0)) / 1e6
                print(f"   Total:       {total:.6f} CURE")
            else:
                print(f"❌ Error: {balance}")

        elif args.wallet_command == 'address':
            master.get_new_address(args.wallet, args.account)

        elif args.wallet_command == 'transactions':
            master.list_transactions(args.wallet, args.limit)

        elif args.wallet_command == 'backup':
            master.wallet_backup(args.wallet, getattr(args, 'passphrase', ''))

        elif args.wallet_command == 'import':
            master.import_wallet(args.name, args.key, getattr(args, 'passphrase', ''))

        elif args.wallet_command == 'delete':
            master.delete_wallet(args.wallet)

        elif args.wallet_command == 'accounts':
            master.get_wallet_accounts()

    elif args.command == 'send':
        # Update send_coins method to accept fee rate
        master.send_coins(args.wallet, args.address, args.amount, args.passphrase, args.fee_rate)

    elif args.command == 'validate':
        master.validate_address(args.address)

    elif args.command == 'fee':
        master.estimate_fee(args.wallet, args.amount, args.address)

    elif args.command == 'node':
        if args.node_command == 'status':
            if master.check_connection():
                print("✅ Node is running and accessible")
                print(f"   URL: {args.url}")
            else:
                print("❌ Node is not accessible")
                print(f"   URL: {args.url}")

        elif args.node_command == 'info':
            result, status = master.rpc('GET', '/')
            if status == 200:
                print("\n=== NODE INFO ===")
                print(f"Version: {result.get('version', 'Unknown')}")
                print(f"Network: {result.get('network', 'Unknown')}")
                print(f"Chain: {result.get('chain', 'Unknown')}")
            else:
                print(f"❌ Error getting node info: {result}")

    else:
        parser.print_help()

def create_app():
    """Factory function for Flask app (future use)"""
    # This will be implemented when we add Flask support
    pass

if __name__ == '__main__':
    main()