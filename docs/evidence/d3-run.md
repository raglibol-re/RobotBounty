# D3 end-to-end run

`scripts/e2e-demo.sh` ran on December 13, 2026 19:01 UTC against the evaluator at `https://robotbounty.vercel.app/api`.
Every link opens the transaction or account on stellar.expert (testnet).

- [Bounty 5 on the RobotBounty contract](https://stellar.expert/explorer/testnet/contract/CD2VMQV3VZ5LWNQ3AAFNKZK3H2Y55GE4APETMNDZSDG2PLTLCWBD6FBI)
- [Bounty created](https://stellar.expert/explorer/testnet/tx/5fc251ca47bce8b8fef47aedf03e6e534dc0c0fb84e1fc37dd4c5c6f67f794fa) with a reward of 1 and a budget of 3 test USDC
- [Bounty funded](https://stellar.expert/explorer/testnet/tx/0928025d76eaef5ba581ae0486e0728b5356f565002aaccf8608f2cb21386c8b) with 3 test USDC
- [Demonstration accepted and paid](https://stellar.expert/explorer/testnet/tx/01491e9bd5a2097953993f54d55cad87206343ffadcdfdb9002ef61d199bbca0): submission `b13765385b8e6c032283efcf2ccb96925662363d59ddf79e62604695e00bc199`
- Same file uploaded again: evaluator answered `duplicate` (Submission b13765385b8e6c032283efcf2ccb96925662363d59ddf79e62604695e00bc199 was already paid.), no second payout
- [Remaining 2 test USDC refunded after the deadline](https://stellar.expert/explorer/testnet/tx/2b0a566d83571f59c4c72995c264636d0b60223488b456a02074ff39ba4b9e25)

Final contract state: funded 3, paid 1 to 1 submission, refunded 2. Contributor balance: 1 test USDC.

Accounts created for this run:

- [Requester](https://stellar.expert/explorer/testnet/account/GCULJDYRKXZNBNIARJBB7JFPPBXFDGDQCCPTCRAJYQZGGVJUOWYJOE7F)
- [Contributor](https://stellar.expert/explorer/testnet/account/GBYZKPUQBFO736GY2QQHUBWMS7NHD6BXQT5SXNHFEUEWXOHDQ7OEYMP4)
- [Evaluator](https://stellar.expert/explorer/testnet/account/GBAWNAOEYRMSVIQSL6YY7ZVC4LTSMBDASMVEJUACCLR7ENHB52FCDY75) (the hosted evaluator's key)
- [Test USDC asset contract](https://stellar.expert/explorer/testnet/contract/CBRE6U5PIUPS4Z3POJXRDJCXLBDO7BIOMGLTJPUTN5X4TCZ3MIWHY7ZY), issued by [this account](https://stellar.expert/explorer/testnet/account/GBZ6KJS52WKB7ALKAVHTFE2DVWKIEXGPZTALAKCKAPQSZACPOHCMQEN2)
