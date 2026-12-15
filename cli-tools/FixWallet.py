"""
Fix Curecoin Wallet - Instructions to delete witness wallet and create legacy wallet
bcoin doesn't provide a wallet deletion API, so we need to do it manually.
"""
import requests
import os
import shutil

WALLET_URL = 'http://127.0.0.1:9913'
WALLET_DB_PATH = os.path.join(os.path.dirname(__file__), 'data', 'curecoin', 'wallet')

def rpc(method, endpoint, data=None):
    """Make HTTP request to wallet API"""
    url = f"{WALLET_URL}{endpoint}"
    auth = ('x', 'x')
    headers = {'Content-Type': 'application/json'}
    
    try:
        if method == 'GET':
            response = requests.get(url, auth=auth, headers=headers, timeout=2)
        elif method == 'POST':
            response = requests.post(url, json=data, auth=auth, headers=headers, timeout=2)
        elif method == 'PUT':
            response = requests.put(url, json=data, auth=auth, headers=headers, timeout=2)
        
        return response.json(), response.status_code
    except requests.exceptions.ConnectionError:
        return None, 0
    except Exception as e:
        return {"error": str(e)}, 0

print("=== FIXING CURECOIN WALLET ===\n")

# Check if node is running
print("Checking if node is running...")
info, status = rpc('GET', '/')

if status == 200:
    print("⚠️  Node is still running!")
    print("\nTo fix the wallet, you need to:")
    print("1. Stop the node (Ctrl+C in the node terminal)")
    print("2. Run this script again")
    print("3. Restart the node")
    exit(1)

print("✅ Node is stopped\n")

# Check if wallet database exists
if os.path.exists(WALLET_DB_PATH):
    print(f"Found wallet database at: {WALLET_DB_PATH}")
    
    response = input("\nDelete the entire wallet database? (yes/no): ")
    if response.lower() != 'yes':
        print("Operation cancelled.")
        exit(0)
    
    print("\n--- Deleting wallet database ---")
    try:
        shutil.rmtree(WALLET_DB_PATH)
        print("✅ Wallet database deleted successfully!")
        print("\n=== Instructions ===")
        print("1. Start the node: node .\\curecoin-node.js")
        print("2. Run: python .\\CureController.py")
        print("3. Your new address should start with 'B'")
    except Exception as e:
        print(f"❌ Error deleting wallet database: {e}")
        print("\nYou can manually delete this folder:")
        print(f"   {WALLET_DB_PATH}")
else:
    print(f"❌ Wallet database not found at: {WALLET_DB_PATH}")
    print("\nThe wallet database may be in a different location.")
    print("Check curecoin-node.js for the 'prefix' setting.")
