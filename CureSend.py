"""
Curecoin Send Tool
Simple and reliable way to send Curecoins
"""
import requests
import json
import sys

WALLET_URL = 'http://127.0.0.1:9913'
WALLET_ID = 'primary'

def rpc(method, endpoint, data=None):
    """Make HTTP request to wallet API"""
    url = f"{WALLET_URL}{endpoint}"
    auth = ('x', 'x')
    headers = {'Content-Type': 'application/json'}

    try:
        if method == 'GET':
            response = requests.get(url, auth=auth, headers=headers, timeout=10)
        elif method == 'POST':
            response = requests.post(url, json=data, auth=auth, headers=headers, timeout=10)

        return response.json(), response.status_code
    except requests.exceptions.ConnectionError:
        return {"error": "Cannot connect to wallet server"}, 0
    except Exception as e:
        return {"error": str(e)}, 0

def check_balance():
    """Check wallet balance"""
    balance, status = rpc('GET', f'/wallet/{WALLET_ID}/balance')
    if status == 200:
        confirmed = balance.get('confirmed', 0) / 1e6
        unconfirmed = balance.get('unconfirmed', 0) / 1e6
        total = confirmed + unconfirmed
        return total, confirmed, unconfirmed
    return 0, 0, 0

def send_coins(to_address, amount_cure):
    """Send coins using the step-by-step API"""
    print("=== CURECOIN SEND TOOL ===")
    print(f"Sending {amount_cure} CURE to {to_address}")
    print()

    # Check connection
    info, status = rpc('GET', '/')
    if status != 200:
        print("❌ Cannot connect to wallet server. Is the node running?")
        return False

    # Check balance
    total_balance, confirmed_balance, unconfirmed_balance = check_balance()
    print("Current Balance:")
    print(f"  Confirmed:   {confirmed_balance:.6f} CURE")
    print(f"  Unconfirmed: {unconfirmed_balance:.6f} CURE")
    print(f"  Total:       {total_balance:.6f} CURE")
    print()

    if total_balance < amount_cure:
        print("❌ Insufficient balance!")
        print(f"   Available: {total_balance:.6f} CURE")
        print(f"   Requested: {amount_cure} CURE")
        return False

    # Convert to satoshis
    amount_satoshis = int(amount_cure * 1000000)

    print("Step 1: Creating transaction...")
    create_data = {
        'outputs': [{
            'address': to_address,
            'value': amount_satoshis
        }],
        'rate': 5000  # Fee rate - increased for Curecoin
    }

    tx_result, status = rpc('POST', f'/wallet/{WALLET_ID}/create', create_data)
    if status != 200:
        print(f"❌ Failed to create transaction: {tx_result}")
        return False

    tx_hex = tx_result.get('hex')
    if not tx_hex:
        print(f"❌ No transaction hex returned: {tx_result}")
        return False

    print("Step 2: Signing transaction...")
    sign_data = {
        'tx': tx_hex
    }

    sign_result, status = rpc('POST', f'/wallet/{WALLET_ID}/sign', sign_data)
    if status != 200:
        print(f"❌ Failed to sign transaction: {sign_result}")
        return False

    signed_hex = sign_result.get('hex')
    if not signed_hex:
        print(f"❌ No signed hex returned: {sign_result}")
        return False

    print("Step 3: Broadcasting transaction...")
    broadcast_data = {
        'tx': signed_hex
    }

    broadcast_result, status = rpc('POST', '/broadcast', broadcast_data)
    if status == 200:
        tx_hash = broadcast_result.get('hash')
        print("✅ Transaction sent successfully!")
        print(f"   TX Hash: {tx_hash}")
        print(f"   Explorer: https://chainz.cryptoid.info/cure/tx.dws?{tx_hash}.htm")
        return True
    else:
        print(f"❌ Failed to broadcast transaction: {broadcast_result}")
        return False

def main():
    if len(sys.argv) != 3:
        print("Usage: python CureSend.py <address> <amount>")
        print("Example: python CureSend.py BLPEZjoL9kFeEDeLcdNVNHY5szi2N2q8gN 0.002")
        return

    to_address = sys.argv[1]
    amount_str = sys.argv[2]

    # Validate address format
    if not to_address.startswith('B'):
        print("❌ Address must start with 'B' for Curecoin")
        return

    try:
        amount = float(amount_str)
        if amount <= 0:
            print("❌ Amount must be positive")
            return
    except ValueError:
        print("❌ Invalid amount format")
        return

    success = send_coins(to_address, amount)
    if success:
        print("\n✅ Send completed successfully!")
    else:
        print("\n❌ Send failed. Check the error messages above.")

if __name__ == '__main__':
    main()