#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    Address, BytesN, Env,
};

const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 7 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 30 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvalidReward = 1,
    InvalidBudget = 2,
    DeadlineInPast = 3,
    BountyNotFound = 4,
    InvalidAmount = 5,
    OverFunded = 6,
    DeadlinePassed = 7,
    DeadlineNotReached = 8,
    AlreadyPaid = 9,
    BudgetExhausted = 10,
    InsufficientFunds = 11,
    NothingToRefund = 12,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Bounty {
    pub requester: Address,
    pub evaluator: Address,
    pub token: Address,
    pub reward: i128,
    pub budget: i128,
    pub deadline: u64,
    pub terms_hash: BytesN<32>,
    pub funded: i128,
    pub paid: i128,
    pub refunded: i128,
    pub payouts: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    NextId,
    Bounty(u64),
    Payout(u64, BytesN<32>),
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BountyCreated {
    #[topic]
    pub bounty_id: u64,
    pub requester: Address,
    pub evaluator: Address,
    pub token: Address,
    pub reward: i128,
    pub budget: i128,
    pub deadline: u64,
    pub terms_hash: BytesN<32>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BountyFunded {
    #[topic]
    pub bounty_id: u64,
    pub amount: i128,
    pub funded: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SubmissionPaid {
    #[topic]
    pub bounty_id: u64,
    #[topic]
    pub submission_id: BytesN<32>,
    pub contributor: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BountyRefunded {
    #[topic]
    pub bounty_id: u64,
    pub amount: i128,
}

#[contract]
pub struct BountyContract;

#[contractimpl]
impl BountyContract {
    /// Creates a bounty. Funding happens separately via `fund`.
    pub fn create_bounty(
        env: Env,
        requester: Address,
        evaluator: Address,
        token: Address,
        reward: i128,
        budget: i128,
        deadline: u64,
        terms_hash: BytesN<32>,
    ) -> u64 {
        requester.require_auth();

        if reward <= 0 {
            panic_with_error!(&env, Error::InvalidReward);
        }
        if budget < reward {
            panic_with_error!(&env, Error::InvalidBudget);
        }
        if deadline <= env.ledger().timestamp() {
            panic_with_error!(&env, Error::DeadlineInPast);
        }

        let instance = env.storage().instance();
        let bounty_id: u64 = instance.get(&DataKey::NextId).unwrap_or(0);
        instance.set(&DataKey::NextId, &(bounty_id + 1));
        instance.extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        let bounty = Bounty {
            requester: requester.clone(),
            evaluator: evaluator.clone(),
            token: token.clone(),
            reward,
            budget,
            deadline,
            terms_hash: terms_hash.clone(),
            funded: 0,
            paid: 0,
            refunded: 0,
            payouts: 0,
        };
        save_bounty(&env, bounty_id, &bounty);

        BountyCreated {
            bounty_id,
            requester,
            evaluator,
            token,
            reward,
            budget,
            deadline,
            terms_hash,
        }
        .publish(&env);

        bounty_id
    }

    /// Requester moves funds into the contract. Total funding can never exceed the budget.
    pub fn fund(env: Env, bounty_id: u64, amount: i128) {
        let mut bounty = load_bounty(&env, bounty_id);
        bounty.requester.require_auth();

        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        if env.ledger().timestamp() >= bounty.deadline {
            panic_with_error!(&env, Error::DeadlinePassed);
        }
        let funded = bounty.funded + amount;
        if funded > bounty.budget {
            panic_with_error!(&env, Error::OverFunded);
        }

        bounty.funded = funded;
        save_bounty(&env, bounty_id, &bounty);

        token::TokenClient::new(&env, &bounty.token).transfer(
            &bounty.requester,
            &env.current_contract_address(),
            &amount,
        );

        BountyFunded {
            bounty_id,
            amount,
            funded,
        }
        .publish(&env);
    }

    /// Only the evaluator can release. Each submission is paid at most once,
    /// and total payouts never exceed the budget or the funded amount.
    pub fn release(env: Env, bounty_id: u64, submission_id: BytesN<32>, contributor: Address) {
        let mut bounty = load_bounty(&env, bounty_id);
        bounty.evaluator.require_auth();

        if env.ledger().timestamp() >= bounty.deadline {
            panic_with_error!(&env, Error::DeadlinePassed);
        }

        let payout_key = DataKey::Payout(bounty_id, submission_id.clone());
        let persistent = env.storage().persistent();
        if persistent.has(&payout_key) {
            panic_with_error!(&env, Error::AlreadyPaid);
        }

        let paid = bounty.paid + bounty.reward;
        if paid > bounty.budget {
            panic_with_error!(&env, Error::BudgetExhausted);
        }
        if paid > bounty.funded {
            panic_with_error!(&env, Error::InsufficientFunds);
        }

        persistent.set(&payout_key, &contributor);
        persistent.extend_ttl(&payout_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        bounty.paid = paid;
        bounty.payouts += 1;
        save_bounty(&env, bounty_id, &bounty);

        token::TokenClient::new(&env, &bounty.token).transfer(
            &env.current_contract_address(),
            &contributor,
            &bounty.reward,
        );

        SubmissionPaid {
            bounty_id,
            submission_id,
            contributor,
            amount: bounty.reward,
        }
        .publish(&env);
    }

    /// After the deadline the requester gets back whatever was funded but not paid out.
    pub fn refund(env: Env, bounty_id: u64) -> i128 {
        let mut bounty = load_bounty(&env, bounty_id);
        bounty.requester.require_auth();

        if env.ledger().timestamp() < bounty.deadline {
            panic_with_error!(&env, Error::DeadlineNotReached);
        }

        let remaining = bounty.funded - bounty.paid - bounty.refunded;
        if remaining <= 0 {
            panic_with_error!(&env, Error::NothingToRefund);
        }

        bounty.refunded += remaining;
        save_bounty(&env, bounty_id, &bounty);

        token::TokenClient::new(&env, &bounty.token).transfer(
            &env.current_contract_address(),
            &bounty.requester,
            &remaining,
        );

        BountyRefunded {
            bounty_id,
            amount: remaining,
        }
        .publish(&env);

        remaining
    }

    pub fn get_bounty(env: Env, bounty_id: u64) -> Bounty {
        load_bounty(&env, bounty_id)
    }

    /// Returns the contributor a submission was paid to, if it was paid.
    pub fn get_payout(env: Env, bounty_id: u64, submission_id: BytesN<32>) -> Option<Address> {
        env.storage()
            .persistent()
            .get(&DataKey::Payout(bounty_id, submission_id))
    }
}

fn load_bounty(env: &Env, bounty_id: u64) -> Bounty {
    env.storage()
        .persistent()
        .get(&DataKey::Bounty(bounty_id))
        .unwrap_or_else(|| panic_with_error!(env, Error::BountyNotFound))
}

fn save_bounty(env: &Env, bounty_id: u64, bounty: &Bounty) {
    let key = DataKey::Bounty(bounty_id);
    let persistent = env.storage().persistent();
    persistent.set(&key, bounty);
    persistent.extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

#[cfg(test)]
mod test;
