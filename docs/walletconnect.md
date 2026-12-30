# WalletConnect (not built yet)

Status, 24 December 2026: waiting for a project ID. The Reown dashboard was under maintenance.

## Goal

Add "WalletConnect (mobile wallets)" as a sixth entry in the wallet picker, so that people can scan
a QR code with a Stellar wallet on their phone. The five direct wallets stay as they are.

## What is there already

- `web/src/lib/wallets.ts` holds the list of wallets, the saved connection and signing.
- `web/src/components/WalletPicker.tsx` is the picker, `web/src/lib/wallet.tsx` the React state.
- Stellar Wallets Kit, already installed, has a WalletConnect module:
  `@creit.tech/stellar-wallets-kit/modules/wallet-connect`.

## Step 1: project ID (needs an account)

1. Create a free project at https://dashboard.reown.com.
2. Restrict it to `robotbounty.vercel.app` and `localhost`.
3. Set `VITE_WALLETCONNECT_PROJECT_ID` in `web/.env` and in the Vercel project, then redeploy. The
   ID ends up in the browser, so it is not a secret.

## Step 2: code

- Add the variable to `web/.env.example` and `web/src/config.ts` as optional. Without it, the entry
  is hidden and the app works as before.
- Import the module only when the entry is chosen. It pulls in Reown AppKit, which is large.
- Pass `allowedChains: [WalletConnectTargetChain.TESTNET]`. The default is mainnet.

Things to watch, from reading the module in version 2.8.0 (not tried yet):

- It starts in the background, and `isAvailable()` is false until then. Wait for it after the
  import, and list the entry without asking `isAvailable()`.
- Our picker is a modal `<dialog>`, which the browser draws above everything else. Close it before
  the QR window opens, or the QR code is probably hidden behind it.
- The module keeps its sessions in the kit's state, which is only saved to localStorage when
  `@creit.tech/stellar-wallets-kit/state` is loaded too. Otherwise signing fails after a reload.
- **Disconnect** only clears our own saved connection. For WalletConnect it must also call the
  module's `disconnect()`.
- Closing the QR window may not be reported. The picker already ignores abandoned attempts.

## Step 3: test with a phone

- Connect, create a bounty, reload, fund it, disconnect.
- Try Varial, LOBSTR and Scopuly, the wallets the kit features. It is not confirmed which of them
  accept `stellar:testnet`. List the ones that work under "Supported wallets" in the README.

## Checked and left out

- **MetaMask:** `@metamask/connect-stellar` 0.3.0 is mainnet only and refuses testnet signing. Look
  again when a newer version is out or RobotBounty moves to mainnet.
- **Rainbow / RainbowKit:** made for Ethereum-type chains, no Stellar support found.
- WalletConnect does not change this: the wallet itself has to support Stellar testnet.

Reference: https://docs.walletconnect.com/wallets/chains/stellar
