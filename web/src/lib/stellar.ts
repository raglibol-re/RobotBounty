import { Buffer } from "buffer";
import {
  Address,
  BASE_FEE,
  Contract,
  TransactionBuilder,
  rpc,
  scValToNative,
  xdr,
  Account,
} from "@stellar/stellar-sdk";
import { signTransaction } from "@stellar/freighter-api";
import { Client, type Bounty } from "../../packages/bounty/src/index";
import { config } from "../config";
import { friendlyError, type Method } from "./errors";

export type { Bounty };

export const server = new rpc.Server(config.rpcUrl);

// The native XLM asset contract on testnet.
export const XLM_CONTRACT = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

export function bountyClient(publicKey?: string) {
  return new Client({
    contractId: config.contractId,
    networkPassphrase: config.networkPassphrase,
    rpcUrl: config.rpcUrl,
    publicKey,
    signTransaction: async (txXdr, opts) => {
      const signed = await signTransaction(txXdr, {
        networkPassphrase: config.networkPassphrase,
        address: opts?.address ?? publicKey,
      });
      if (signed.error) throw new Error(signed.error.message ?? "Freighter could not sign.");
      return { signedTxXdr: signed.signedTxXdr, signerAddress: signed.signerAddress };
    },
  });
}

export class ContractCallError extends Error {
  constructor(
    message: string,
    readonly raw: string,
  ) {
    super(message);
  }
}

type Assembled<T> = Awaited<ReturnType<Client[Method]>> & { result: T };

function simulationError(tx: { simulation?: rpc.Api.SimulateTransactionResponse }): string | null {
  const sim = tx.simulation;
  if (sim && rpc.Api.isSimulationError(sim)) return sim.error;
  if (sim && rpc.Api.isSimulationRestore(sim))
    return "This bounty's data is archived on the network and must be restored before it can be read.";
  return null;
}

// Read-only call: simulate only, no signature.
export async function read<T>(method: Method, build: () => Promise<unknown>): Promise<T> {
  const tx = (await build()) as Assembled<T>;
  const error = simulationError(tx);
  if (error) throw new ContractCallError(friendlyError(error, method), error);
  return tx.result;
}

export interface Sent<T> {
  hash: string;
  result: T;
}

// State-changing call: simulate, show errors before Freighter opens, then sign and send.
export async function write<T>(method: Method, build: () => Promise<unknown>): Promise<Sent<T>> {
  let tx: Assembled<T>;
  try {
    tx = (await build()) as Assembled<T>;
  } catch (error) {
    throw new ContractCallError(friendlyError(error, method), String(error));
  }
  const error = simulationError(tx);
  if (error) throw new ContractCallError(friendlyError(error, method), error);
  try {
    const sent = await tx.signAndSend();
    const hash = sent.sendTransactionResponse?.hash ?? "";
    const status = sent.getTransactionResponse?.status;
    if (status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      throw new Error(`Transaction ${hash} ended with status ${status ?? "unknown"}.`);
    }
    return { hash, result: sent.result as T };
  } catch (error) {
    throw new ContractCallError(friendlyError(error, method), String(error));
  }
}

export const getBounty = (id: bigint) =>
  read<Bounty>("get_bounty", () => bountyClient().get_bounty({ bounty_id: id }));

export async function getPayout(id: bigint, submissionId: Uint8Array): Promise<string | undefined> {
  const paid = await read<string | null | undefined>("get_payout", () =>
    bountyClient().get_payout({ bounty_id: id, submission_id: Buffer.from(submissionId) }),
  );
  return paid ?? undefined;
}

// Token balance through the asset contract. The bounty bindings do not cover token contracts,
// so this one call is built by hand.
export async function tokenBalance(token: string, holder: string): Promise<bigint | "no-trustline"> {
  const source = new Account(holder, "0");
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: config.networkPassphrase })
    .addOperation(new Contract(token).call("balance", new Address(holder).toScVal()))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    if (/#13\)/.test(sim.error)) return "no-trustline";
    throw new Error(sim.error);
  }
  return scValToNative(sim.result!.retval as xdr.ScVal) as bigint;
}

// Bounty ids are sequential from 0. The contract does not expose a count, so the list
// is found by reading ids in batches until one does not exist.
export interface BountyEntry {
  id: bigint;
  bounty?: Bounty;
  note?: string;
}

export async function listBounties(batch = 10): Promise<BountyEntry[]> {
  const found: BountyEntry[] = [];
  for (let start = 0n; ; start += BigInt(batch)) {
    const ids = Array.from({ length: batch }, (_, i) => start + BigInt(i));
    const results = await Promise.all(
      ids.map(async (id) => {
        try {
          return { id, bounty: await getBounty(id) };
        } catch (error) {
          const raw = error instanceof ContractCallError ? error.raw : String(error);
          if (/#4\)/.test(raw)) return null;
          if (!(error instanceof ContractCallError)) throw error;
          return { id, note: error instanceof Error ? error.message : String(error) };
        }
      }),
    );
    const end = results.indexOf(null);
    found.push(...(results.slice(0, end === -1 ? undefined : end) as typeof found));
    if (end !== -1) return found;
  }
}

export interface BountyEvent {
  name: string;
  ledger: number;
  time: string;
  txHash: string;
  value: unknown;
  topics: unknown[];
}

// History from contract events. RPC keeps events only for a limited window (about a week on
// testnet), so this is a best-effort extra. Bounty state always comes from get_bounty.
export async function bountyEvents(id: bigint): Promise<BountyEvent[]> {
  const latest = await server.getLatestLedger();
  const idTopic = xdr.ScVal.scvU64(new xdr.Uint64(id)).toXDR("base64");
  const startLedger = Math.max(1, latest.sequence - 100_000);
  const response = await server.getEvents({
    startLedger,
    filters: [
      { type: "contract", contractIds: [config.contractId], topics: [["*", idTopic]] },
      { type: "contract", contractIds: [config.contractId], topics: [["*", idTopic, "*"]] },
    ],
    limit: 100,
  });
  return response.events.map((event) => ({
    name: String(scValToNative(event.topic[0])),
    ledger: event.ledger,
    time: event.ledgerClosedAt,
    txHash: event.txHash,
    value: scValToNative(event.value),
    topics: event.topic.map((t) => scValToNative(t)),
  }));
}
