# D3 end-to-end run

`scripts/e2e-demo.sh` ran on December 13, 2026 18:30 UTC against the evaluator at `https://robotbounty-nqzi9ybxf-raglibol.vercel.app/api`.
Every link opens the transaction or account on stellar.expert (testnet).

- [Bounty 4 on the RobotBounty contract](https://stellar.expert/explorer/testnet/contract/CD2VMQV3VZ5LWNQ3AAFNKZK3H2Y55GE4APETMNDZSDG2PLTLCWBD6FBI)
- [Bounty created](https://stellar.expert/explorer/testnet/tx/ac37739955e4f565b8f3ae239bbe67dca202dc384b17ff0f163795a0a6a805d7) with a reward of 1 and a budget of 3 test USDC
- [Bounty funded](https://stellar.expert/explorer/testnet/tx/d2b068e3ba9ae550134471402810db70e79274bb17590b964a6c5e4f409af161) with 3 test USDC
- [Demonstration accepted and paid](https://stellar.expert/explorer/testnet/tx/10d0fa4244cdd7a6a0c4513be3b0cee38b175bf960073caa106cad05d2b95212): submission `b13765385b8e6c032283efcf2ccb96925662363d59ddf79e62604695e00bc199`
- Same file uploaded again: evaluator answered `duplicate` (Submission b13765385b8e6c032283efcf2ccb96925662363d59ddf79e62604695e00bc199 was already paid.), no second payout
- [Remaining 2 test USDC refunded after the deadline](https://stellar.expert/explorer/testnet/tx/2cc02c12bcecd6cfde77005fb8af9bc45e44a7403b6f29c29c423f6de988672f)

Final contract state: funded 3, paid 1 to 1 submission, refunded 2. Contributor balance: 1 test USDC.

Accounts created for this run:

- [Requester](https://stellar.expert/explorer/testnet/account/GCPKEHE4HPETAOQ4OKOVKUUZJBZQFNO234I4PPJ2L3Q5PJBZYHJMNGWR)
- [Contributor](https://stellar.expert/explorer/testnet/account/GCVQWZUV6XP5FZNEHNGYQL5N5W7EOMWG3GR7QMFPHSJIID5PU4D5BNZ5)
- [Evaluator](https://stellar.expert/explorer/testnet/account/GBAWNAOEYRMSVIQSL6YY7ZVC4LTSMBDASMVEJUACCLR7ENHB52FCDY75) (the hosted evaluator's key)
- [Test USDC asset contract](https://stellar.expert/explorer/testnet/contract/CDPBDBSS6OLJJAGF5CAHDSU66MC5MB6GM2PHTEVMILZZMUFDKYEXF27T), issued by [this account](https://stellar.expert/explorer/testnet/account/GDRUEFMWMOKDXR2BPKL4AC4572NFUEHITQMD4ETXNBEVTLPVL6YLKTJS)
