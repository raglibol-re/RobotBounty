import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}


export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CDHZXLCAPTHWXT34MMVXXLJKS66ELNA5YHWER7H565523LOEN2KAANRL",
  }
} as const

export const Errors = {
  1: {message:"InvalidReward"},
  2: {message:"InvalidBudget"},
  3: {message:"DeadlineInPast"},
  4: {message:"BountyNotFound"},
  5: {message:"InvalidAmount"},
  6: {message:"OverFunded"},
  7: {message:"DeadlinePassed"},
  8: {message:"DeadlineNotReached"},
  9: {message:"AlreadyPaid"},
  10: {message:"BudgetExhausted"},
  11: {message:"InsufficientFunds"},
  12: {message:"NothingToRefund"},
  13: {message:"TokenNotAllowed"}
}


export interface Bounty {
  budget: i128;
  deadline: u64;
  evaluator: string;
  funded: i128;
  paid: i128;
  payouts: u32;
  refunded: i128;
  requester: string;
  reward: i128;
  terms_hash: Buffer;
  token: string;
}





export interface Client {
  /**
   * Construct and simulate a fund transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Requester moves funds into the contract. Total funding can never exceed the budget.
   */
  fund: ({bounty_id, amount}: {bounty_id: u64, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a refund transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * After the deadline the requester gets back whatever was funded but not paid out.
   */
  refund: ({bounty_id}: {bounty_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a release transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Only the evaluator can release. Each submission is paid at most once,
   * and total payouts never exceed the budget or the funded amount.
   */
  release: ({bounty_id, submission_id, contributor}: {bounty_id: u64, submission_id: Buffer, contributor: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_token transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Returns the token all bounties are paid in.
   */
  get_token: (options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a get_bounty transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_bounty: ({bounty_id}: {bounty_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Bounty>>

  /**
   * Construct and simulate a get_payout transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Returns the contributor a submission was paid to, if it was paid.
   */
  get_payout: ({bounty_id, submission_id}: {bounty_id: u64, submission_id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Option<string>>>

  /**
   * Construct and simulate a create_bounty transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Creates a bounty. `token` must be the token of this contract.
   * Funding happens separately via `fund`.
   */
  create_bounty: ({requester, evaluator, token, reward, budget, deadline, terms_hash}: {requester: string, evaluator: string, token: string, reward: i128, budget: i128, deadline: u64, terms_hash: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {token}: {token: string},
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy({token}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAADQAAAAAAAAANSW52YWxpZFJld2FyZAAAAAAAAAEAAAAAAAAADUludmFsaWRCdWRnZXQAAAAAAAACAAAAAAAAAA5EZWFkbGluZUluUGFzdAAAAAAAAwAAAAAAAAAOQm91bnR5Tm90Rm91bmQAAAAAAAQAAAAAAAAADUludmFsaWRBbW91bnQAAAAAAAAFAAAAAAAAAApPdmVyRnVuZGVkAAAAAAAGAAAAAAAAAA5EZWFkbGluZVBhc3NlZAAAAAAABwAAAAAAAAASRGVhZGxpbmVOb3RSZWFjaGVkAAAAAAAIAAAAAAAAAAtBbHJlYWR5UGFpZAAAAAAJAAAAAAAAAA9CdWRnZXRFeGhhdXN0ZWQAAAAACgAAAAAAAAARSW5zdWZmaWNpZW50RnVuZHMAAAAAAAALAAAAAAAAAA9Ob3RoaW5nVG9SZWZ1bmQAAAAADAAAAAAAAAAPVG9rZW5Ob3RBbGxvd2VkAAAAAA0=",
        "AAAAAQAAAAAAAAAAAAAABkJvdW50eQAAAAAACwAAAAAAAAAGYnVkZ2V0AAAAAAALAAAAAAAAAAhkZWFkbGluZQAAAAYAAAAAAAAACWV2YWx1YXRvcgAAAAAAABMAAAAAAAAABmZ1bmRlZAAAAAAACwAAAAAAAAAEcGFpZAAAAAsAAAAAAAAAB3BheW91dHMAAAAABAAAAAAAAAAIcmVmdW5kZWQAAAALAAAAAAAAAAlyZXF1ZXN0ZXIAAAAAAAATAAAAAAAAAAZyZXdhcmQAAAAAAAsAAAAAAAAACnRlcm1zX2hhc2gAAAAAA+4AAAAgAAAAAAAAAAV0b2tlbgAAAAAAABM=",
        "AAAAAAAAAFNSZXF1ZXN0ZXIgbW92ZXMgZnVuZHMgaW50byB0aGUgY29udHJhY3QuIFRvdGFsIGZ1bmRpbmcgY2FuIG5ldmVyIGV4Y2VlZCB0aGUgYnVkZ2V0LgAAAAAEZnVuZAAAAAIAAAAAAAAACWJvdW50eV9pZAAAAAAAAAYAAAAAAAAABmFtb3VudAAAAAAACwAAAAA=",
        "AAAABQAAAAAAAAAAAAAADEJvdW50eUZ1bmRlZAAAAAEAAAANYm91bnR5X2Z1bmRlZAAAAAAAAAMAAAAAAAAACWJvdW50eV9pZAAAAAAAAAYAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAAAAAAZmdW5kZWQAAAAAAAsAAAAAAAAAAg==",
        "AAAAAAAAAFBBZnRlciB0aGUgZGVhZGxpbmUgdGhlIHJlcXVlc3RlciBnZXRzIGJhY2sgd2hhdGV2ZXIgd2FzIGZ1bmRlZCBidXQgbm90IHBhaWQgb3V0LgAAAAZyZWZ1bmQAAAAAAAEAAAAAAAAACWJvdW50eV9pZAAAAAAAAAYAAAABAAAACw==",
        "AAAABQAAAAAAAAAAAAAADUJvdW50eUNyZWF0ZWQAAAAAAAABAAAADmJvdW50eV9jcmVhdGVkAAAAAAAIAAAAAAAAAAlib3VudHlfaWQAAAAAAAAGAAAAAQAAAAAAAAAJcmVxdWVzdGVyAAAAAAAAEwAAAAAAAAAAAAAACWV2YWx1YXRvcgAAAAAAABMAAAAAAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAAAAAAAAZyZXdhcmQAAAAAAAsAAAAAAAAAAAAAAAZidWRnZXQAAAAAAAsAAAAAAAAAAAAAAAhkZWFkbGluZQAAAAYAAAAAAAAAAAAAAAp0ZXJtc19oYXNoAAAAAAPuAAAAIAAAAAAAAAAC",
        "AAAAAAAAAIVPbmx5IHRoZSBldmFsdWF0b3IgY2FuIHJlbGVhc2UuIEVhY2ggc3VibWlzc2lvbiBpcyBwYWlkIGF0IG1vc3Qgb25jZSwKYW5kIHRvdGFsIHBheW91dHMgbmV2ZXIgZXhjZWVkIHRoZSBidWRnZXQgb3IgdGhlIGZ1bmRlZCBhbW91bnQuAAAAAAAAB3JlbGVhc2UAAAAAAwAAAAAAAAAJYm91bnR5X2lkAAAAAAAABgAAAAAAAAANc3VibWlzc2lvbl9pZAAAAAAAA+4AAAAgAAAAAAAAAAtjb250cmlidXRvcgAAAAATAAAAAA==",
        "AAAABQAAAAAAAAAAAAAADkJvdW50eVJlZnVuZGVkAAAAAAABAAAAD2JvdW50eV9yZWZ1bmRlZAAAAAACAAAAAAAAAAlib3VudHlfaWQAAAAAAAAGAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAADlN1Ym1pc3Npb25QYWlkAAAAAAABAAAAD3N1Ym1pc3Npb25fcGFpZAAAAAAEAAAAAAAAAAlib3VudHlfaWQAAAAAAAAGAAAAAQAAAAAAAAANc3VibWlzc2lvbl9pZAAAAAAAA+4AAAAgAAAAAQAAAAAAAAALY29udHJpYnV0b3IAAAAAEwAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAAAAAAACtSZXR1cm5zIHRoZSB0b2tlbiBhbGwgYm91bnRpZXMgYXJlIHBhaWQgaW4uAAAAAAlnZXRfdG9rZW4AAAAAAAAAAAAAAQAAABM=",
        "AAAAAAAAAAAAAAAKZ2V0X2JvdW50eQAAAAAAAQAAAAAAAAAJYm91bnR5X2lkAAAAAAAABgAAAAEAAAfQAAAABkJvdW50eQAA",
        "AAAAAAAAAEFSZXR1cm5zIHRoZSBjb250cmlidXRvciBhIHN1Ym1pc3Npb24gd2FzIHBhaWQgdG8sIGlmIGl0IHdhcyBwYWlkLgAAAAAAAApnZXRfcGF5b3V0AAAAAAACAAAAAAAAAAlib3VudHlfaWQAAAAAAAAGAAAAAAAAAA1zdWJtaXNzaW9uX2lkAAAAAAAD7gAAACAAAAABAAAD6AAAABM=",
        "AAAAAAAAAFZTZXRzIHRoZSBvbmUgdG9rZW4gYm91bnRpZXMgY2FuIGJlIHBhaWQgaW4uIEl0IGNhbm5vdCBiZSBjaGFuZ2VkIGFmdGVyIHRoZSBkZXBsb3ltZW50LgAAAAAADV9fY29uc3RydWN0b3IAAAAAAAABAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAA",
        "AAAAAAAAAGRDcmVhdGVzIGEgYm91bnR5LiBgdG9rZW5gIG11c3QgYmUgdGhlIHRva2VuIG9mIHRoaXMgY29udHJhY3QuCkZ1bmRpbmcgaGFwcGVucyBzZXBhcmF0ZWx5IHZpYSBgZnVuZGAuAAAADWNyZWF0ZV9ib3VudHkAAAAAAAAHAAAAAAAAAAlyZXF1ZXN0ZXIAAAAAAAATAAAAAAAAAAlldmFsdWF0b3IAAAAAAAATAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAABnJld2FyZAAAAAAACwAAAAAAAAAGYnVkZ2V0AAAAAAALAAAAAAAAAAhkZWFkbGluZQAAAAYAAAAAAAAACnRlcm1zX2hhc2gAAAAAA+4AAAAgAAAAAQAAAAY=" ]),
      options
    )
  }
  public readonly fromJSON = {
    fund: this.txFromJSON<null>,
        refund: this.txFromJSON<i128>,
        release: this.txFromJSON<null>,
        get_token: this.txFromJSON<string>,
        get_bounty: this.txFromJSON<Bounty>,
        get_payout: this.txFromJSON<Option<string>>,
        create_bounty: this.txFromJSON<u64>
  }
}