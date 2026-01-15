"""
Curecoin Wallet Setup Tool
Creates primary wallet if it doesn't exist and displays receiving address
"""
import requests
import json

# Configuration
WALLET_URL = 'http://127.0.0.1:9913'  # Wallet HTTP port
API_KEY = 'x'  # Not needed since walletAuth: false

def rpc(method, endpoint, data=None):
    """Make HTTP request to wallet API"""
    url = f"{WALLET_URL}{endpoint}"
    auth = ('x', API_KEY)
    headers = {'Content-Type': 'application/json'}
    
    try:
        print(f"   > Request: {method} {url}")
        if method == 'GET':
            response = requests.get(url, auth=auth, headers=headers)
        elif method == 'POST':
            response = requests.post(url, json=data, auth=auth, headers=headers)
        elif method == 'PUT':
            response = requests.put(url, json=data, auth=auth, headers=headers)
        
        print(f"   > Status: {response.status_code}")
        return response.json(), response.status_code
    except requests.exceptions.ConnectionError:
        return {"error": "Cannot connect to wallet. Is the node running?"}, 0
    except Exception as e:
        return {"error": str(e)}, 0

print("=== CURECOIN WALLET SETUP ===\n")

print("--- 1. Checking Wallet Server ---")
info, status = rpc('GET', '/')
if status == 200:
    print(f"✅ Wallet Server Running")
    print(f"   Network: {info.get('network', 'Unknown')}")
    print(f"   Chain Height: {info.get('chain', {}).get('height', 'Unknown')}")
else:
    print(f"❌ Cannot connect to wallet server. Make sure node is running!")
    exit(1)

print("\n--- 2. Checking for Existing Primary Wallet ---")
wallet_id = 'primary'
wallet_check, status = rpc('GET', f'/wallet/{wallet_id}')

if status == 200:
    print(f"✅ Primary wallet already exists!")
    print(f"   WID: {wallet_check.get('wid')}")
    print(f"   Accounts: {len(wallet_check.get('account', {}).get('accountKey', 'default'))}")
elif status == 404:
    print("⚠️  Primary wallet not found. Creating...")
    create_result, status = rpc('PUT', f'/wallet/{wallet_id}', {
        'witness': False,      # Disable SegWit
        'watchOnly': False,
        'accountKey': None     # Generate new key
    })
    if status == 200:
        print("✅ Primary wallet created successfully!")
    else:
        print(f"❌ Failed to create wallet: {create_result}")
        exit(1)
else:
    print(f"❌ Error checking wallet: {wallet_check}")
    exit(1)

print("\n--- 3. Getting Primary Receive Address ---")
# Get account info to see the receive address
account_info, status = rpc('GET', f'/wallet/{wallet_id}/account/default')
if status == 200:
    address = account_info.get('receiveAddress')
    witness = account_info.get('witness', None)
    
    if address:
        print(f"\n💰 YOUR CURECOIN RECEIVE ADDRESS:")
        print(f"   {address}")
        print(f"   Witness/SegWit: {witness}")
        
        if address.startswith('B'):
            print("   ✅ SUCCESS! Address starts with 'B' - Configuration is correct!")
        elif address.startswith('cure1'):
            print(f"   ❌ ERROR: This is a bech32 SegWit address!")
            print(f"   The wallet needs to be recreated. Run FixWallet.py to delete it.")
        else:
            print(f"   ⚠️  WARNING: Address starts with '{address[0]}'. Expected 'B'.")
    else:
        print(f"❌ No address found in account info: {account_info}")
else:
    print(f"❌ Error getting account: {account_info}")

print("\n--- 4. Checking Balance ---")
balance, status = rpc('GET', f'/wallet/{wallet_id}/balance')
if status == 200:
    confirmed = balance.get('confirmed', 0)
    unconfirmed = balance.get('unconfirmed', 0)
    print(f"Confirmed:   {confirmed / 1e8:.8f} CURE")
    print(f"Unconfirmed: {unconfirmed / 1e8:.8f} CURE")
    print(f"Total:       {(confirmed + unconfirmed) / 1e8:.8f} CURE")
else:
    print(f"❌ Error getting balance: {balance}")

print("\n=== Setup Complete ===")
print(f"Use 'CureWalletManager.py' for ongoing wallet operations.")