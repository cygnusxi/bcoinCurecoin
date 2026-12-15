"""
Local Curecoin operator dashboard (Flask).
Requires curenode.js with wallet HTTP (9913) and node HTTP (9912).
Binds to 127.0.0.1 only by default.
"""

from __future__ import annotations

import os
from typing import Any

import requests
from flask import Flask, jsonify, render_template, request

WALLET_URL = os.environ.get('CURE_WALLET_URL', 'http://127.0.0.1:9913')
NODE_URL = os.environ.get('CURE_NODE_URL', 'http://127.0.0.1:9912')
WALLET_ID = os.environ.get('CURE_WALLET_ID', 'primary')
AUTH = ('x', 'x')
COIN = 1_000_000
DEFAULT_RATE = int(os.environ.get('CURE_DEFAULT_FEE_RATE', '5000'))
HOST = os.environ.get('CURE_DASHBOARD_HOST', '127.0.0.1')
PORT = int(os.environ.get('CURE_DASHBOARD_PORT', '5050'))
NODE_RELEASE = 'alpha 0.1.0'

app = Flask(__name__)
app.config['JSON_SORT_KEYS'] = False


def wallet_request(method: str, path: str, data: dict | None = None) -> tuple[Any, int]:
    url = f'{WALLET_URL}{path}'
    try:
        if method == 'GET':
            r = requests.get(url, auth=AUTH, timeout=10)
        else:
            r = requests.post(
                url,
                json=data,
                auth=AUTH,
                headers={'Content-Type': 'application/json'},
                timeout=60,
            )
        try:
            body = r.json()
        except ValueError:
            body = {'error': r.text or r.reason}
        return body, r.status_code
    except requests.exceptions.ConnectionError:
        return {'error': 'Cannot connect to wallet HTTP (is curenode running on 9913?)'}, 0
    except requests.exceptions.Timeout:
        return {'error': 'Wallet request timed out'}, 0
    except requests.RequestException as exc:
        return {'error': str(exc)}, 0


def node_request(method: str, path: str) -> tuple[Any, int]:
    url = f'{NODE_URL}{path}'
    try:
        r = requests.get(url, auth=AUTH, timeout=10)
        try:
            body = r.json()
        except ValueError:
            body = {'error': r.text or r.reason}
        return body, r.status_code
    except requests.exceptions.ConnectionError:
        return {'error': 'Cannot connect to node HTTP (port 9912)'}, 0
    except requests.RequestException as exc:
        return {'error': str(exc)}, 0


def mempool_state() -> dict[str, Any]:
    info, info_status = node_request('GET', '/')
    _list, list_status = node_request('GET', '/mempool')
    hashes: list[str] = []
    if list_status == 200 and isinstance(_list, list):
        hashes = _list
    tx_count = -1
    if info_status == 200 and isinstance(info, dict):
        tx_count = (info.get('mempool') or {}).get('tx', 0)
    return {
        'ok': info_status == 200,
        'tx_count': tx_count,
        'hashes': hashes,
    }


def unconfirmed_wallet_count() -> int:
    body, status = wallet_request('GET', f'/wallet/{WALLET_ID}/tx/unconfirmed')
    if status == 200 and isinstance(body, list):
        return len(body)
    return 0


def build_status() -> dict[str, Any]:
    wallet_root, wallet_ok = wallet_request('GET', '/')
    balance, balance_status = wallet_request('GET', f'/wallet/{WALLET_ID}/balance')
    account, account_status = wallet_request('GET', f'/wallet/{WALLET_ID}/account/default')
    node_root, node_ok = node_request('GET', '/')
    mp = mempool_state()
    pending = unconfirmed_wallet_count()

    confirmed = 0
    unconfirmed = 0
    if balance_status == 200 and isinstance(balance, dict):
        confirmed = int(balance.get('confirmed', 0))
        unconfirmed = int(balance.get('unconfirmed', 0))

    receive = None
    if account_status == 200 and isinstance(account, dict):
        receive = account.get('receiveAddress')

    can_send_clean = (
        wallet_ok == 200
        and node_ok == 200
        and pending == 0
        and mp.get('tx_count', -1) == 0
        and confirmed > 0
    )

    block_height = None
    mempool_tx = mp.get('tx_count')
    if node_ok == 200 and isinstance(node_root, dict):
        chain = node_root.get('chain') or {}
        block_height = chain.get('height')

    history, _ = wallet_request('GET', f'/wallet/{WALLET_ID}/tx/history?limit=15')

    return {
        'release': NODE_RELEASE,
        'wallet_online': wallet_ok == 200,
        'node_online': node_ok == 200,
        'wallet_version': wallet_root.get('version') if isinstance(wallet_root, dict) else None,
        'receive_address': receive,
        'balance': {
            'confirmed': confirmed,
            'unconfirmed': unconfirmed,
            'total': confirmed + unconfirmed,
            'confirmed_cure': confirmed / COIN,
            'unconfirmed_cure': unconfirmed / COIN,
            'total_cure': (confirmed + unconfirmed) / COIN,
        },
        'pending_wallet_txs': pending,
        'mempool': mp,
        'chain_height': block_height,
        'can_send_clean': can_send_clean,
        'send_blockers': _send_blockers(pending, mp, confirmed, wallet_ok, node_ok),
        'history': history if isinstance(history, list) else [],
    }


def _send_blockers(
    pending: int,
    mp: dict[str, Any],
    confirmed: int,
    wallet_ok: int,
    node_ok: int,
) -> list[str]:
    blockers: list[str] = []
    if wallet_ok != 200:
        blockers.append('Wallet HTTP offline (9913)')
    if node_ok != 200:
        blockers.append('Node HTTP offline (9912)')
    if pending > 0:
        blockers.append(f'{pending} pending wallet transaction(s)')
    if mp.get('tx_count', 0) > 0:
        blockers.append(f'Node mempool has {mp["tx_count"]} tx(s)')
    if confirmed <= 0:
        blockers.append('No confirmed balance')
    return blockers


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/status')
def api_status():
    return jsonify(build_status())


@app.route('/api/send', methods=['POST'])
def api_send():
    payload = request.get_json(silent=True) or {}
    address = (payload.get('address') or '').strip()
    amount_raw = payload.get('amount')
    rate = int(payload.get('rate') or DEFAULT_RATE)
    allow_chain = bool(payload.get('allow_chain'))

    if not address.startswith('B'):
        return jsonify({'ok': False, 'error': "Address must start with 'B'"}), 400

    try:
        amount_cure = float(amount_raw)
    except (TypeError, ValueError):
        return jsonify({'ok': False, 'error': 'Invalid amount'}), 400

    if amount_cure <= 0:
        return jsonify({'ok': False, 'error': 'Amount must be positive'}), 400

    if rate <= 0:
        return jsonify({'ok': False, 'error': 'Fee rate must be positive'}), 400

    _, wallet_ok = wallet_request('GET', '/')
    if wallet_ok != 200:
        return jsonify({'ok': False, 'error': 'Wallet offline'}), 503

    _, node_ok = node_request('GET', '/')
    if node_ok != 200:
        return jsonify({'ok': False, 'error': 'Node HTTP offline'}), 503

    balance, balance_status = wallet_request('GET', f'/wallet/{WALLET_ID}/balance')
    if balance_status != 200:
        return jsonify({'ok': False, 'error': 'Could not read balance'}), 502

    confirmed = int((balance or {}).get('confirmed', 0))
    unconfirmed = int((balance or {}).get('unconfirmed', 0))
    total = confirmed + unconfirmed
    amount_sats = int(amount_cure * COIN)
    pending = unconfirmed_wallet_count()
    mp = mempool_state()

    if not allow_chain and (pending > 0 or mp.get('tx_count', 0) > 0):
        return jsonify({
            'ok': False,
            'error': 'Send blocked: clear pending/mempool first (or enable allow chain)',
            'pending_wallet_txs': pending,
            'mempool_tx_count': mp.get('tx_count'),
            'hint': 'node scripts/reset-pending-chain.js',
        }), 409

    if not allow_chain and confirmed < amount_sats:
        return jsonify({
            'ok': False,
            'error': 'Not enough confirmed balance for a clean send',
            'confirmed_cure': confirmed / COIN,
        }), 400

    if total < amount_sats:
        return jsonify({'ok': False, 'error': 'Insufficient total balance'}), 400

    send_body = {
        'outputs': [{'address': address, 'value': amount_sats}],
        'rate': rate,
    }
    result, status = wallet_request('POST', f'/wallet/{WALLET_ID}/send', send_body)
    if status != 200:
        return jsonify({'ok': False, 'error': 'Wallet send failed', 'details': result}), 502

    tx_hash = (result or {}).get('hash')
    if not tx_hash:
        return jsonify({'ok': False, 'error': 'No tx hash in response', 'details': result}), 502

    mp_after = mempool_state()
    in_mempool = tx_hash in mp_after.get('hashes', [])

    if not in_mempool:
        return jsonify({
            'ok': False,
            'error': 'Signed but not in node mempool',
            'tx_hash': tx_hash,
            'explorer': f'https://chainz.cryptoid.info/cure/tx.dws?{tx_hash}.htm',
        }), 502

    return jsonify({
        'ok': True,
        'tx_hash': tx_hash,
        'mempool_count': mp_after.get('tx_count'),
        'explorer': f'https://chainz.cryptoid.info/cure/tx.dws?{tx_hash}.htm',
        'amount_cure': amount_cure,
        'address': address,
        'rate': rate,
    })


if __name__ == '__main__':
    print(f'Curecoin dashboard: http://{HOST}:{PORT}')
    print(f'  Wallet API: {WALLET_URL}')
    print(f'  Node API:   {NODE_URL}')
    app.run(host=HOST, port=PORT, debug=False)