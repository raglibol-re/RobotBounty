const env = import.meta.env;

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing ${name}. Copy web/.env.example to web/.env.`);
  return value;
}

export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

export const config = {
  contractId: required("VITE_CONTRACT_ID", env.VITE_CONTRACT_ID),
  rpcUrl: env.VITE_RPC_URL || "https://soroban-testnet.stellar.org",
  networkPassphrase: env.VITE_NETWORK_PASSPHRASE || TESTNET_PASSPHRASE,
  usdcContract: required("VITE_USDC_CONTRACT", env.VITE_USDC_CONTRACT),
  evaluatorUrl: (env.VITE_EVALUATOR_URL || "/api").replace(/\/$/, ""),
};

export const EXPLORER = "https://stellar.expert/explorer/testnet";
export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const accountUrl = (address: string) =>
  `${EXPLORER}/${address.startsWith("C") ? "contract" : "account"}/${address}`;
