"""
Curecoin Transaction Monitor
Real-time monitoring of incoming transactions (including unconfirmed)
"""
import requests
import json
import time
import sys
from datetime import datetime

WALLET_URL = 'http://127.0.0.1:9913'
WALLET_ID = 'primary'

# Track seen transactions to detect new ones
seen_txs = set()
last_balance = {'confirmed': 0, 'unconfirmed': 0}

def rpc(method, endpoint, data=None, silent=True):
    """Make HTTP request to wallet API"""
    url = f"{WALLET_URL}{endpoint}"
    auth = ('x', 'x')
    headers = {'Content-Type': 'application/json'}
    
    try:
        if method == 'GET':
            response = requests.get(url, auth=auth, headers=headers, timeout=5)
        elif method == 'POST':
            response = requests.post(url, json=data, auth=auth, headers=headers, timeout=5)
        
        return response.json(), response.status_code
    except requests.exceptions.ConnectionError:
        return None, 0
    except Exception as e:
        if not silent:
            print(f"Error: {e}")
        return None, 0

def format_timestamp(unix_time):
    """Convert unix timestamp to readable format"""
    if unix_time:
        return datetime.fromtimestamp(unix_time).strftime('%Y-%m-%d %H:%M:%S')
    return 'Unknown'

def check_connection():
    """Check if wallet server is running"""
    info, status = rpc('GET', '/')
    if status == 200:
        return True
    print("❌ Cannot connect to wallet server. Is the node running?")
    return False

def get_wallet_info():
    """Get current wallet balance and address"""
    balance, status = rpc('GET', f'/wallet/{WALLET_ID}/balance')
    if status != 200:
        return None
    
    account, status = rpc('GET', f'/wallet/{WALLET_ID}/account/default')
    if status != 200:
        return None
    
    return {
        'address': account.get('receiveAddress'),
        'confirmed': balance.get('confirmed', 0),
        'unconfirmed': balance.get('unconfirmed', 0),
        'total': balance.get('confirmed', 0) + balance.get('unconfirmed', 0)
    }

def get_pending_transactions():
    """Get all pending (unconfirmed) transactions"""
    result, status = rpc('GET', f'/wallet/{WALLET_ID}/tx/unconfirmed')
    if status == 200:
        return result
    return []

def get_all_transactions(limit=50):
    """Get recent transaction history"""
    result, status = rpc('GET', f'/wallet/{WALLET_ID}/tx/history?limit={limit}')
    if status == 200:
        return result
    return []

def display_transaction(tx, is_new=False):
    """Display transaction details"""
    tx_hash = tx.get('hash', 'Unknown')
    confirmations = tx.get('confirmations', 0)
    block = tx.get('block', None)
    height = tx.get('height', 'Pending')
    time_unix = tx.get('time', tx.get('mtime', None))
    
    # Calculate if it's incoming or outgoing (simplified)
    inputs_value = sum(inp.get('value', 0) for inp in tx.get('inputs', []))
    outputs_value = sum(out.get('value', 0) for out in tx.get('outputs', []))
    
    # For wallet, check if we received coins
    # This is simplified - a full implementation would check addresses
    tx_type = "RECEIVE" if confirmations == 0 or outputs_value > inputs_value else "SEND"
    
    prefix = "🆕 NEW" if is_new else "📬"
    status_icon = "⏳" if confirmations == 0 else "✅"
    
    print(f"\n{prefix} {status_icon} {tx_type} Transaction:")
    print(f"   Hash: {tx_hash[:32]}...")
    print(f"   Time: {format_timestamp(time_unix)}")
    print(f"   Block: {height}")
    print(f"   Confirmations: {confirmations}")
    
    if confirmations == 0:
        print(f"   ⚠️  UNCONFIRMED - Waiting for first block...")
    elif confirmations < 6:
        print(f"   ⚠️  Partially confirmed ({confirmations}/6 recommended)")
    else:
        print(f"   ✅ Fully confirmed ({confirmations} blocks)")
    
    print(f"   Value: {outputs_value / 1e8:.8f} CURE")

def monitor_loop(interval=10):
    """Main monitoring loop"""
    global seen_txs, last_balance
    
    print("=== CURECOIN TRANSACTION MONITOR ===\n")
    
    if not check_connection():
        return
    
    # Get initial wallet info
    info = get_wallet_info()
    if not info:
        print("❌ Could not get wallet info")
        return
    
    print(f"💼 Monitoring wallet: {WALLET_ID}")
    print(f"📬 Receive address: {info['address']}")
    print(f"💰 Current balance: {info['total'] / 1e8:.8f} CURE")
    print(f"   - Confirmed:   {info['confirmed'] / 1e8:.8f} CURE")
    print(f"   - Unconfirmed: {info['unconfirmed'] / 1e8:.8f} CURE")
    print(f"\n{'='*60}")
    print(f"Watching for new transactions (checking every {interval}s)...")
    print(f"Press Ctrl+C to stop\n")
    
    # Initialize with existing transactions
    initial_txs = get_all_transactions(100)
    for tx in initial_txs:
        seen_txs.add(tx.get('hash'))
    
    last_balance = {'confirmed': info['confirmed'], 'unconfirmed': info['unconfirmed']}
    
    try:
        while True:
            time.sleep(interval)
            
            # Get current balance
            info = get_wallet_info()
            if not info:
                continue
            
            current_confirmed = info['confirmed']
            current_unconfirmed = info['unconfirmed']
            
            # Check for balance changes
            if (current_confirmed != last_balance['confirmed'] or 
                current_unconfirmed != last_balance['unconfirmed']):
                
                timestamp = datetime.now().strftime('%H:%M:%S')
                print(f"\n[{timestamp}] 💰 Balance Update:")
                print(f"   Confirmed:   {current_confirmed / 1e8:.8f} CURE (was {last_balance['confirmed'] / 1e8:.8f})")
                print(f"   Unconfirmed: {current_unconfirmed / 1e8:.8f} CURE (was {last_balance['unconfirmed'] / 1e8:.8f})")
                print(f"   Total:       {info['total'] / 1e8:.8f} CURE")
                
                last_balance = {'confirmed': current_confirmed, 'unconfirmed': current_unconfirmed}
            
            # Check for new transactions
            recent_txs = get_all_transactions(20)
            
            for tx in recent_txs:
                tx_hash = tx.get('hash')
                if tx_hash not in seen_txs:
                    # New transaction detected!
                    seen_txs.add(tx_hash)
                    display_transaction(tx, is_new=True)
            
            # Show pending transactions count
            pending = get_pending_transactions()
            if pending and len(pending) > 0:
                timestamp = datetime.now().strftime('%H:%M:%S')
                print(f"\r[{timestamp}] ⏳ {len(pending)} pending transaction(s)...", end='', flush=True)
                
    except KeyboardInterrupt:
        print("\n\n👋 Monitoring stopped.")

def show_usage():
    """Show usage information"""
    print("Usage:")
    print("  python CureMonitor.py              - Monitor with 10s interval")
    print("  python CureMonitor.py <seconds>    - Monitor with custom interval")
    print("  python CureMonitor.py pending      - Show pending transactions only")
    print("  python CureMonitor.py recent       - Show recent 10 transactions")

if __name__ == '__main__':
    if len(sys.argv) > 1:
        arg = sys.argv[1].lower()
        
        if arg == 'help' or arg == '--help' or arg == '-h':
            show_usage()
        
        elif arg == 'pending':
            print("=== PENDING TRANSACTIONS ===\n")
            if not check_connection():
                exit(1)
            
            pending = get_pending_transactions()
            if pending:
                print(f"Found {len(pending)} pending transaction(s):\n")
                for tx in pending:
                    display_transaction(tx)
            else:
                print("No pending transactions.")
        
        elif arg == 'recent':
            print("=== RECENT TRANSACTIONS ===\n")
            if not check_connection():
                exit(1)
            
            recent = get_all_transactions(10)
            if recent:
                print(f"Last {len(recent)} transaction(s):\n")
                for tx in recent:
                    display_transaction(tx)
            else:
                print("No recent transactions.")
        
        else:
            try:
                interval = int(arg)
                if interval < 1:
                    print("Interval must be at least 1 second")
                    exit(1)
                monitor_loop(interval)
            except ValueError:
                print(f"Invalid argument: {arg}")
                show_usage()
    else:
        monitor_loop()
