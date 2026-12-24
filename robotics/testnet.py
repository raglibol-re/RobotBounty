import time

from stellar_sdk import Asset, Network, TransactionBuilder, scval, xdr
from stellar_sdk.contract import ContractClient
from stellar_sdk.soroban_rpc import GetTransactionStatus, SendTransactionStatus


RPC = "https://soroban-testnet.stellar.org"
NETWORK = Network.TESTNET_NETWORK_PASSPHRASE
DEFAULT_CONTRACT = "CD2VMQV3VZ5LWNQ3AAFNKZK3H2Y55GE4APETMNDZSDG2PLTLCWBD6FBI"
EXPLORER = "https://stellar.expert/explorer/testnet"
# Circle's testnet USDC, the token the web app uses.
USDC = Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5")


def builder(server, signer):
    return TransactionBuilder(
        server.load_account(signer.public_key), NETWORK, base_fee=200,
    ).set_timeout(180)


def signed(server, transaction_builder, signer, *, soroban=True):
    envelope = transaction_builder.build()
    if soroban:
        envelope = server.prepare_transaction(envelope, use_upgraded_auth=False)
    envelope.sign(signer)
    return envelope


def call(server, contract, signer, function, arguments):
    transaction = builder(server, signer).append_invoke_contract_function_op(contract, function, arguments)
    return signed(server, transaction, signer)


def submit(server, envelope):
    tx_hash = envelope.hash_hex()
    result = server.get_transaction(tx_hash)
    stop = time.monotonic() + 45
    send = True
    while result.status == GetTransactionStatus.NOT_FOUND and time.monotonic() < stop:
        if send:
            response = server.send_transaction(envelope)
            send = response.status == SendTransactionStatus.TRY_AGAIN_LATER
            if response.status == SendTransactionStatus.ERROR:
                result = server.get_transaction(tx_hash)
                if result.status == GetTransactionStatus.NOT_FOUND:
                    raise RuntimeError(f"Stellar refused transaction {tx_hash}.")
        time.sleep(2)
        result = server.get_transaction(tx_hash)
    if result.status != GetTransactionStatus.SUCCESS:
        raise RuntimeError(f"Stellar transaction {tx_hash} has status {result.status.value}.")
    return result


def ended_without_payment(server, envelope):
    status = server.get_transaction(envelope.hash_hex())
    return status.status == GetTransactionStatus.FAILED or (
        status.status == GetTransactionStatus.NOT_FOUND
        and status.latest_ledger_close_time > envelope.transaction.preconditions.time_bounds.max_time
    )


def trust_usdc(server, account):
    submit(server, signed(server, builder(server, account).append_change_trust_op(USDC), account, soroban=False))


def buy_usdc(server, account, stroops):
    """Buys test USDC with Friendbot XLM on the testnet exchange, since Circle's faucet needs a browser."""
    amount = f"{stroops // 10_000_000}.{stroops % 10_000_000:07d}"
    swap = builder(server, account).append_path_payment_strict_receive_op(
        account.public_key, Asset.native(), "1000", USDC, amount, [])
    submit(server, signed(server, swap, account, soroban=False))


def read(contract, function, arguments):
    client = ContractClient(contract, RPC, NETWORK)
    try:
        return client.invoke(function, arguments, restore=False).result()
    finally:
        client.server.close()


def returned(result):
    meta = xdr.TransactionMeta.from_xdr(result.result_meta_xdr)
    return (meta.v4 or meta.v3).soroban_meta.return_value


def get_bounty(contract, bounty):
    return scval.from_struct(read(contract, "get_bounty", [scval.to_uint64(bounty)]))


def address(value):
    return scval.from_address(value).address
