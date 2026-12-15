"""
Curecoin Wallet Manager
Comprehensive tool for managing Curecoin wallets via bcoin HTTP API
"""
import os
import requests
import json
import sys
from pathlib import Path
from urllib.parse import quote

# Configuration
WALLET_URL = 'http://127.0.0.1:9913'
LOGS_DIR = Path(__file__).resolve().parent / 'logs'
DATA_PREFIX = Path(os.environ.get('CURE_DATA_PREFIX', 'data-cure4')).resolve()


def load_admin_token():
    env_tok = os.environ.get('CURE_WALLET_ADMIN_TOKEN', '').strip()
    if env_tok:
        return env_tok
    token_path = DATA_PREFIX / '.wallet-admin-token'
    if token_path.is_file():
        return token_path.read_text(encoding='utf-8').strip()
    return None


def with_admin_token(endpoint: str) -> str:
    token = load_admin_token()
    if not token:
        return endpoint
    sep = '&' if '?' in endpoint else '?'
    return f'{endpoint}{sep}token={quote(token, safe="")}'


def rpc(method, endpoint, data=None, silent=False):
    """Make HTTP request to wallet API"""
    url = f"{WALLET_URL}{with_admin_token(endpoint)}"
    headers = {'Content-Type': 'application/json'}

    if load_admin_token() is None and not silent:
        print('   ⚠️  No wallet admin token; set CURE_DATA_PREFIX or CURE_WALLET_ADMIN_TOKEN')
    
    try:
        if not silent:
            print(f"   → {method} {endpoint}")
        
        if method == 'GET':
            response = requests.get(url, headers=headers, timeout=60)
        elif method == 'POST':
            response = requests.post(url, json=data, headers=headers, timeout=60)
        elif method == 'PUT':
            response = requests.put(url, json=data, headers=headers, timeout=60)
        elif method == 'DELETE':
            response = requests.delete(url, headers=headers, timeout=60)
        
        return response.json(), response.status_code
    except requests.exceptions.ConnectionError:
        return {"error": "Cannot connect to wallet server"}, 0
    except Exception as e:
        return {"error": str(e)}, 0

def save_tx_payload(result, source='send'):
    """Print and persist raw tx hex from wallet API JSON (Details or getJSON)."""
    if not result or not isinstance(result, dict):
        return

    tx_hash = result.get('hash')
    tx_hex = result.get('tx') or result.get('hex')

    print(f"\n  --- TX payload ({source}) ---")
    print(f"  Hash (display): {tx_hash}")
    if result.get('fee') is not None:
        print(f"  Fee: {result.get('fee') / 1e6:.6f} CURE")
    if result.get('size'):
        print(f"  Size: {result.get('size')} bytes")

    time_field = result.get('time')
    if time_field:
        print(f"  nTime field:  {time_field}")

    version = result.get('version')
    if version is not None:
        print(f"  Version:      {version}")

    if tx_hex:
        print(f"  Raw hex ({len(tx_hex) // 2} bytes):")
        print(f"  {tx_hex}")
        LOGS_DIR.mkdir(parents=True, exist_ok=True)
        if tx_hash:
            hex_path = LOGS_DIR / f'tx-{tx_hash}.hex'
            hex_path.write_text(tx_hex, encoding='utf-8')
            print(f"  Saved: {hex_path}")
        last_path = LOGS_DIR / 'last-send.json'
        last_path.write_text(json.dumps(result, indent=2), encoding='utf-8')
        print(f"  Saved: {last_path}")
        print(f"  Compare: node scripts/parse-tx-hex.js {tx_hex[:40]}...")
    else:
        print("  ⚠️  No raw hex in response (try GET /wallet/primary/tx/<hash>)")
        if tx_hash:
            tok = load_admin_token() or '<token>'
            print(f'     curl "{WALLET_URL}/wallet/primary/tx/{tx_hash}?token={tok}"')

def list_wallets():
    """List all wallets"""
    print("\n=== ALL WALLETS ===")
    result, status = rpc('GET', '/wallet', silent=True)
    if status == 200:
        wallets = result
        if wallets:
            for wallet_id in wallets:
                wallet, _ = rpc('GET', f'/wallet/{wallet_id}', silent=True)
                print(f"\n  • {wallet_id}")
                print(f"    WID: {wallet.get('wid')}")
                print(f"    Watch Only: {wallet.get('watchOnly', False)}")
                
                # Get balance
                balance, _ = rpc('GET', f'/wallet/{wallet_id}/balance', silent=True)
                if balance:
                    confirmed = balance.get('confirmed', 0) / 1e6
                    print(f"    Balance: {confirmed:.8f} CURE")
        else:
            print("  No wallets found")
    else:
        print(f"  ❌ Error: {result}")

def wallet_info(wallet_id='primary'):
    """Get detailed wallet information"""
    print(f"\n=== WALLET INFO: {wallet_id} ===")
    
    wallet, status = rpc('GET', f'/wallet/{wallet_id}')
    if status != 200:
        print(f"❌ Wallet not found: {wallet}")
        return
    
    print(f"\nGeneral:")
    print(f"  WID: {wallet.get('wid')}")
    print(f"  Watch Only: {wallet.get('watchOnly', False)}")
    
    # Get balance
    balance, status = rpc('GET', f'/wallet/{wallet_id}/balance', silent=True)
    if status == 200:
        print(f"\nBalance:")
        print(f"  Confirmed:   {balance.get('confirmed', 0) / 1e6:.6f} CURE")
        print(f"  Unconfirmed: {balance.get('unconfirmed', 0) / 1e6:.6f} CURE")
        print(f"  Total:       {(balance.get('confirmed', 0) + balance.get('unconfirmed', 0)) / 1e6:.6f} CURE")
    
    # Get account info
    account, status = rpc('GET', f'/wallet/{wallet_id}/account/default', silent=True)
    if status == 200:
        print(f"\nDefault Account:")
        print(f"  Receive Address: {account.get('receiveAddress')}")
        print(f"  Receive Depth: {account.get('receiveDepth', 0)}")
        print(f"  Change Depth: {account.get('changeDepth', 0)}")

def get_new_address(wallet_id='primary', account='default'):
    """Generate a new receive address"""
    print(f"\n=== NEW ADDRESS: {wallet_id}/{account} ===")
    
    result, status = rpc('POST', f'/wallet/{wallet_id}/address', {
        'account': account
    })
    
    if status == 200:
        address = result.get('address')
        print(f"\n  📬 New Address: {address}")
        if address and address.startswith('B'):
            print(f"     ✅ Valid Curecoin address")
        return address
    else:
        print(f"  ❌ Error: {result}")
        return None

def list_transactions(wallet_id='primary', limit=10):
    """List recent transactions"""
    print(f"\n=== TRANSACTIONS: {wallet_id} (last {limit}) ===")
    
    result, status = rpc('GET', f'/wallet/{wallet_id}/tx/history?limit={limit}', silent=True)
    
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

def send_coins(wallet_id='primary', to_address='', amount=0.0, passphrase=''):
    """Send coins (requires unlocked wallet)"""
    print(f"\n=== SEND COINS: {wallet_id} ===")

    if not to_address or amount <= 0:
        print("❌ Invalid parameters. Usage: send <address> <amount>")
        return

    # Check balance first
    balance, status = rpc('GET', f'/wallet/{wallet_id}/balance')
    if status != 200:
        print(f"❌ Cannot check balance: {balance}")
        return

    available = balance.get('confirmed', 0) + balance.get('unconfirmed', 0)
    if available < (amount * 1e6):
        print(f"❌ Insufficient balance!")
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
        'rate': 5000  # Fee rate - increased for Curecoin
    }

    if passphrase:
        data['passphrase'] = passphrase

    print(f"  Sending {amount} CURE to {to_address}")
    print(f"  Available balance: {available / 1e6:.6f} CURE")

    # Try the simple send first
    print("  Attempting simple send...")
    send_result, status = rpc('POST', f'/wallet/{wallet_id}/send', data)

    if status == 200:
        print(f"  ✅ Transaction sent successfully!")
        print(f"     TX Hash: {send_result.get('hash')}")
        save_tx_payload(send_result, 'POST /send')
        return send_result
    else:
        print(f"  ⚠️  Simple send failed, trying step-by-step...")
        print("  Creating transaction...")
        tx_data, status = rpc('POST', f'/wallet/{wallet_id}/create', data)

        if status != 200:
            print(f"❌ Error creating transaction: {tx_data}")
            return None

        print("  Signing and broadcasting...")
        sign_result, status = rpc('POST', f'/wallet/{wallet_id}/sign', {
            'tx': tx_data.get('hex'),
            'passphrase': passphrase if passphrase else None,
            'broadcast': True  # Sign and broadcast in one step
        })

        if status == 200:
            print(f"  ✅ Transaction sent successfully!")
            print(f"     TX Hash: {sign_result.get('hash')}")
            save_tx_payload(sign_result, 'POST /sign')
            return sign_result
        else:
            print(f"  ❌ Error in step-by-step send: {sign_result}")
            return None

def create_wallet(wallet_id, passphrase=''):
    """Create a new wallet"""
    print(f"\n=== CREATE WALLET: {wallet_id} ===")
    
    data = {
        'witness': False,      # CRITICAL: Curecoin does NOT support SegWit
        'watchOnly': False
    }
    
    if passphrase:
        data['passphrase'] = passphrase
    
    result, status = rpc('PUT', f'/wallet/{wallet_id}', data)
    
    if status == 200:
        print(f"  ✅ Wallet '{wallet_id}' created!")
        print(f"     WID: {result.get('wid')}")
        
        # Get first address
        account, _ = rpc('GET', f'/wallet/{wallet_id}/account/default', silent=True)
        if account:
            print(f"     Address: {account.get('receiveAddress')}")
        return result
    else:
        print(f"  ❌ Error: {result}")
        return None

def show_help():
    """Show available commands"""
    print("\n=== CURECOIN WALLET MANAGER ===")
    print("\nAvailable Commands:")
    print("  python CureWalletManager.py list              - List all wallets")
    print("  python CureWalletManager.py info [wallet]     - Show wallet details")
    print("  python CureWalletManager.py address [wallet]  - Generate new address")
    print("  python CureWalletManager.py balance [wallet]  - Show wallet balance")
    print("  python CureWalletManager.py txs [wallet]      - List transactions")
    print("  python CureWalletManager.py create <name>     - Create new wallet")
    print("  python CureWalletManager.py send <addr> <amt> - Send coins (from primary)")
    print("\nDefault wallet: 'primary'")

def main():
    if len(sys.argv) < 2:
        show_help()
        return
    
    command = sys.argv[1].lower()
    
    # Check connection
    _, status = rpc('GET', '/', silent=True)
    if status != 200:
        print("❌ Cannot connect to wallet server. Is the node running?")
        print(f"   Expected: {WALLET_URL}")
        return
    
    if command == 'help':
        show_help()
    
    elif command == 'list':
        list_wallets()
    
    elif command == 'info':
        wallet_id = sys.argv[2] if len(sys.argv) > 2 else 'primary'
        wallet_info(wallet_id)
    
    elif command == 'address':
        wallet_id = sys.argv[2] if len(sys.argv) > 2 else 'primary'
        get_new_address(wallet_id)
    
    elif command == 'balance':
        wallet_id = sys.argv[2] if len(sys.argv) > 2 else 'primary'
        balance, status = rpc('GET', f'/wallet/{wallet_id}/balance')
        if status == 200:
            print(f"\n💰 Balance for '{wallet_id}':")
            print(f"   Confirmed:   {balance.get('confirmed', 0) / 1e6:.6f} CURE")
            print(f"   Unconfirmed: {balance.get('unconfirmed', 0) / 1e6:.6f} CURE")
        else:
            print(f"❌ Error: {balance}")
    
    elif command == 'txs' or command == 'transactions':
        wallet_id = sys.argv[2] if len(sys.argv) > 2 else 'primary'
        limit = int(sys.argv[3]) if len(sys.argv) > 3 else 10
        list_transactions(wallet_id, limit)
    
    elif command == 'create':
        if len(sys.argv) < 3:
            print("❌ Usage: python CureWalletManager.py create <wallet_name>")
            return
        wallet_id = sys.argv[2]
        create_wallet(wallet_id)
    
    elif command == 'send':
        if len(sys.argv) < 4:
            print("❌ Usage: python CureWalletManager.py send <address> <amount>")
            return
        to_address = sys.argv[2]
        amount = float(sys.argv[3])
        send_coins('primary', to_address, amount)
    
    else:
        print(f"❌ Unknown command: {command}")
        show_help()

if __name__ == '__main__':
    main()
