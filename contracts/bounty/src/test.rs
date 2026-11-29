#![cfg(test)]
extern crate std;

use super::{BountyContract, BountyContractClient, Error};
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    Address, BytesN, Env, IntoVal,
};

const START: u64 = 1_000;
const DEADLINE: u64 = 2_000;
const REWARD: i128 = 10_0000000;
const BUDGET: i128 = 30_0000000;

struct Setup<'a> {
    env: Env,
    client: BountyContractClient<'a>,
    token: TokenClient<'a>,
    requester: Address,
    evaluator: Address,
    contributor: Address,
}

fn setup() -> Setup<'static> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(START);

    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin);
    let token = TokenClient::new(&env, &sac.address());

    let requester = Address::generate(&env);
    StellarAssetClient::new(&env, &sac.address()).mint(&requester, &1_000_0000000);

    let contract_id = env.register(BountyContract, ());
    let client = BountyContractClient::new(&env, &contract_id);

    Setup {
        evaluator: Address::generate(&env),
        contributor: Address::generate(&env),
        env,
        client,
        token,
        requester,
    }
}

fn terms(env: &Env) -> BytesN<32> {
    BytesN::from_array(env, &[7; 32])
}

fn sub(env: &Env, n: u8) -> BytesN<32> {
    BytesN::from_array(env, &[n; 32])
}

fn create(s: &Setup) -> u64 {
    s.client.create_bounty(
        &s.requester,
        &s.evaluator,
        &s.token.address,
        &REWARD,
        &BUDGET,
        &DEADLINE,
        &terms(&s.env),
    )
}

fn create_and_fund(s: &Setup, amount: i128) -> u64 {
    let id = create(s);
    s.client.fund(&id, &amount);
    id
}

#[test]
fn create_stores_bounty_and_requires_requester_auth() {
    let s = setup();
    let id = create(&s);
    assert_eq!(id, 0);
    assert_eq!(s.env.auths()[0].0, s.requester);

    let b = s.client.get_bounty(&id);
    assert_eq!(b.requester, s.requester);
    assert_eq!(b.evaluator, s.evaluator);
    assert_eq!(b.reward, REWARD);
    assert_eq!(b.budget, BUDGET);
    assert_eq!(b.deadline, DEADLINE);
    assert_eq!(b.terms_hash, terms(&s.env));
    assert_eq!((b.funded, b.paid, b.refunded, b.payouts), (0, 0, 0, 0));

    assert_eq!(create(&s), 1);
}

#[test]
fn create_rejects_invalid_parameters() {
    let s = setup();
    let t = terms(&s.env);
    let c = &s.client;
    let (r, e, tok) = (&s.requester, &s.evaluator, &s.token.address);

    assert_eq!(
        c.try_create_bounty(r, e, tok, &0, &BUDGET, &DEADLINE, &t),
        Err(Ok(Error::InvalidReward.into()))
    );
    assert_eq!(
        c.try_create_bounty(r, e, tok, &REWARD, &(REWARD - 1), &DEADLINE, &t),
        Err(Ok(Error::InvalidBudget.into()))
    );
    assert_eq!(
        c.try_create_bounty(r, e, tok, &REWARD, &BUDGET, &START, &t),
        Err(Ok(Error::DeadlineInPast.into()))
    );
}

#[test]
fn unknown_bounty_is_rejected() {
    let s = setup();
    assert_eq!(s.client.try_get_bounty(&42), Err(Ok(Error::BountyNotFound.into())));
    assert_eq!(s.client.try_fund(&42, &REWARD), Err(Ok(Error::BountyNotFound.into())));
}

#[test]
fn fund_moves_tokens_and_requires_requester_auth() {
    let s = setup();
    let id = create(&s);
    let before = s.token.balance(&s.requester);

    s.client.fund(&id, &REWARD);
    assert_eq!(s.env.auths()[0].0, s.requester);

    assert_eq!(s.token.balance(&s.client.address), REWARD);
    assert_eq!(s.token.balance(&s.requester), before - REWARD);
    assert_eq!(s.client.get_bounty(&id).funded, REWARD);
}

#[test]
fn fund_never_exceeds_budget() {
    let s = setup();
    let id = create_and_fund(&s, BUDGET - REWARD);
    assert_eq!(s.client.try_fund(&id, &(REWARD + 1)), Err(Ok(Error::OverFunded.into())));
    assert_eq!(s.client.try_fund(&id, &0), Err(Ok(Error::InvalidAmount.into())));
    s.client.fund(&id, &REWARD);
    assert_eq!(s.client.get_bounty(&id).funded, BUDGET);
}

#[test]
fn fund_after_deadline_is_rejected() {
    let s = setup();
    let id = create(&s);
    s.env.ledger().set_timestamp(DEADLINE);
    assert_eq!(s.client.try_fund(&id, &REWARD), Err(Ok(Error::DeadlinePassed.into())));
}

#[test]
fn release_pays_reward_and_requires_evaluator_auth() {
    let s = setup();
    let id = create_and_fund(&s, BUDGET);

    s.client.release(&id, &sub(&s.env, 1), &s.contributor);
    assert_eq!(s.env.auths()[0].0, s.evaluator);

    assert_eq!(s.token.balance(&s.contributor), REWARD);
    assert_eq!(s.token.balance(&s.client.address), BUDGET - REWARD);
    assert_eq!(
        s.client.get_payout(&id, &sub(&s.env, 1)),
        Some(s.contributor.clone())
    );
    let b = s.client.get_bounty(&id);
    assert_eq!((b.paid, b.payouts), (REWARD, 1));
}

#[test]
fn release_without_evaluator_signature_fails() {
    let s = setup();
    let id = create_and_fund(&s, BUDGET);
    let submission = sub(&s.env, 1);

    // Only the requester signs, the evaluator does not.
    s.env.mock_auths(&[MockAuth {
        address: &s.requester,
        invoke: &MockAuthInvoke {
            contract: &s.client.address,
            fn_name: "release",
            args: (id, submission.clone(), s.contributor.clone()).into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
    assert!(s
        .client
        .try_release(&id, &submission, &s.contributor)
        .is_err());
    assert_eq!(s.token.balance(&s.contributor), 0);
}

#[test]
fn each_submission_is_paid_exactly_once() {
    let s = setup();
    let id = create_and_fund(&s, BUDGET);
    let other = Address::generate(&s.env);

    s.client.release(&id, &sub(&s.env, 1), &s.contributor);
    assert_eq!(
        s.client.try_release(&id, &sub(&s.env, 1), &s.contributor),
        Err(Ok(Error::AlreadyPaid.into()))
    );
    assert_eq!(
        s.client.try_release(&id, &sub(&s.env, 1), &other),
        Err(Ok(Error::AlreadyPaid.into()))
    );
    assert_eq!(s.token.balance(&s.contributor), REWARD);
    assert_eq!(s.token.balance(&other), 0);
    assert_eq!(s.client.get_bounty(&id).payouts, 1);
}

#[test]
fn same_submission_id_is_independent_across_bounties() {
    let s = setup();
    let a = create_and_fund(&s, BUDGET);
    let b = create_and_fund(&s, BUDGET);

    s.client.release(&a, &sub(&s.env, 1), &s.contributor);
    s.client.release(&b, &sub(&s.env, 1), &s.contributor);
    assert_eq!(s.token.balance(&s.contributor), 2 * REWARD);
}

#[test]
fn payouts_never_exceed_budget() {
    let s = setup();
    let id = create_and_fund(&s, BUDGET);

    for n in 1..=3 {
        s.client.release(&id, &sub(&s.env, n), &s.contributor);
    }
    assert_eq!(
        s.client.try_release(&id, &sub(&s.env, 4), &s.contributor),
        Err(Ok(Error::BudgetExhausted.into()))
    );
    assert_eq!(s.token.balance(&s.contributor), BUDGET);
    assert_eq!(s.token.balance(&s.client.address), 0);
}

#[test]
fn payouts_never_exceed_funded_amount() {
    let s = setup();
    let id = create_and_fund(&s, REWARD);

    s.client.release(&id, &sub(&s.env, 1), &s.contributor);
    assert_eq!(
        s.client.try_release(&id, &sub(&s.env, 2), &s.contributor),
        Err(Ok(Error::InsufficientFunds.into()))
    );

    s.client.fund(&id, &REWARD);
    s.client.release(&id, &sub(&s.env, 2), &s.contributor);
    assert_eq!(s.token.balance(&s.contributor), 2 * REWARD);
}

#[test]
fn release_after_deadline_is_rejected() {
    let s = setup();
    let id = create_and_fund(&s, BUDGET);
    s.env.ledger().set_timestamp(DEADLINE);
    assert_eq!(
        s.client.try_release(&id, &sub(&s.env, 1), &s.contributor),
        Err(Ok(Error::DeadlinePassed.into()))
    );
}

#[test]
fn refund_before_deadline_is_rejected() {
    let s = setup();
    let id = create_and_fund(&s, BUDGET);
    s.env.ledger().set_timestamp(DEADLINE - 1);
    assert_eq!(s.client.try_refund(&id), Err(Ok(Error::DeadlineNotReached.into())));
}

#[test]
fn refund_returns_unpaid_remainder_once() {
    let s = setup();
    let start_balance = s.token.balance(&s.requester);
    let id = create_and_fund(&s, BUDGET);
    s.client.release(&id, &sub(&s.env, 1), &s.contributor);

    s.env.ledger().set_timestamp(DEADLINE);
    let refunded = s.client.refund(&id);
    assert_eq!(s.env.auths()[0].0, s.requester);

    assert_eq!(refunded, BUDGET - REWARD);
    assert_eq!(s.token.balance(&s.requester), start_balance - REWARD);
    assert_eq!(s.token.balance(&s.client.address), 0);
    assert_eq!(s.client.get_bounty(&id).refunded, BUDGET - REWARD);

    assert_eq!(s.client.try_refund(&id), Err(Ok(Error::NothingToRefund.into())));
}

#[test]
fn refund_with_everything_paid_out_is_rejected() {
    let s = setup();
    let id = create_and_fund(&s, BUDGET);
    for n in 1..=3 {
        s.client.release(&id, &sub(&s.env, n), &s.contributor);
    }
    s.env.ledger().set_timestamp(DEADLINE);
    assert_eq!(s.client.try_refund(&id), Err(Ok(Error::NothingToRefund.into())));
}

#[test]
fn contract_balance_always_matches_bookkeeping() {
    let s = setup();
    let a = create_and_fund(&s, BUDGET);
    let b = create_and_fund(&s, 2 * REWARD);

    s.client.release(&a, &sub(&s.env, 1), &s.contributor);
    s.client.release(&b, &sub(&s.env, 1), &s.contributor);
    s.client.release(&b, &sub(&s.env, 2), &s.contributor);

    s.env.ledger().set_timestamp(DEADLINE);
    s.client.refund(&a);

    let held: i128 = [a, b]
        .iter()
        .map(|id| {
            let x = s.client.get_bounty(id);
            x.funded - x.paid - x.refunded
        })
        .sum();
    assert_eq!(s.token.balance(&s.client.address), held);
    assert_eq!(held, 0);
}
