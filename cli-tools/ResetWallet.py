"""
Reset Curecoin Wallet - Delete and recreate wallet database
"""
import requests
import json
import os
import shutil

WALLET_URL = 'http://127.0.0.1:9913'
WALLET_ID = 'primary'

def rpc(method, endpoint, data=None):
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
        return {"error": str(e)}, 0

def main():
    print("=== RESET CURECOIN WALLET ===\n")

    # Check if node is running
    print("Checking if node is running...")
    info, status = rpc('GET', '/')

    if status == 200:
        print("❌ Node is running! Please stop the node first with Ctrl+C")
        print("Then run this script again.")
        return

    print("✅ Node is stopped\n")

    # Define wallet paths
    wallet_paths = [
        os.path.join(os.path.dirname(__file__), 'data', 'curecoin', 'wallet'),
        os.path.join(os.path.dirname(__file__), 'data', 'wallet')  # fallback
    ]

    wallet_found = False
    for wallet_path in wallet_paths:
        if os.path.exists(wallet_path):
            print(f"Found wallet database: {wallet_path}")

            response = input(f"\nDelete wallet database '{wallet_path}'? (yes/no): ")
            if response.lower() == 'yes':
                try:
                    shutil.rmtree(wallet_path)
                    print("✅ Wallet database deleted successfully!")
                    wallet_found = True
                    break
                except Exception as e:
                    print(f"❌ Error deleting wallet: {e}")
                    return
            else:
                print("Operation cancelled.")
                return

    if not wallet_found:
        print("No wallet database found.")
        return

    print("\n=== INSTRUCTIONS ===")
    print("1. Start the node: node .\\curecoin-node.js")
    print("2. Create wallet: python .\\CureController.py")
    print("3. The wallet should work without serialization errors")
    print("\nNote: This will erase all wallet data including transaction history.")
    print("Make sure to backup any important information before proceeding.")

if __name__ == '__main__':
    main()