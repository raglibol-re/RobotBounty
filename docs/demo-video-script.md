# Demo video script

Length: about 2:45. Screen recording of a browser with the Varial (formerly Freighter) extension on Testnet, at
https://robotbounty.vercel.app. Voiceover in English.

**Before recording**

- Two Varial accounts on Testnet, both funded with Friendbot and with a USDC trustline:
  "Research Lab" (holds at least 5 test USDC from faucet.circle.com) and "Contributor".
- Varial is unlocked, "Research Lab" is selected.
- A second tab is open on stellar.expert (testnet).
- To film the refund, record scene 8 after the deadline of a bounty created a few minutes earlier
  (for example with a 10-minute deadline), or cut to an existing expired bounty.

| # | Time | Screen and clicks | Voiceover |
|---|---|---|---|
| 1 | 0:00–0:15 | RobotBounty start page with the bounty list. | "Robots learn from demonstrations, and good demonstration data is scarce. RobotBounty lets a robotics team pay for exactly the data it needs, with payouts on Stellar." |
| 2 | 0:15–0:30 | Open **Create bounty**. Under **Review and create**, click **Connect wallet**, choose Varial, approve. The page shows address, XLM and USDC balance. | "I'm a research lab. I connect my wallet on Stellar testnet. The app shows my balance in test USDC." |
| 3 | 0:30–1:00 | Click **Create bounty**. Point at the SO-101 stacking task text and the terms hash. Set reward 1, budget 3, deadline in 10 minutes. Point at the evaluator address. Click **Create bounty**, approve in Varial. Success message with transaction link. | "I post a bounty: stack the blue block on the green block with a SO-101 robot arm. The task and the data license are fixed by this hash, which goes on-chain. Each accepted demonstration earns 1 USDC, up to 3 USDC in total. The evaluator named here is the only party that can release payments." |
| 4 | 1:00–1:15 | On the bounty page, click **Fund**, approve. Funded changes to 3 USDC. | "Funding moves the 3 USDC from my wallet into the contract. Nobody can take it out except through accepted payouts, or by me after the deadline." |
| 5 | 1:15–2:00 | Switch Varial to "Contributor", refresh. On the bounty page click **near layout** to download the example. Choose the file under **Submit a demonstration**; the submission ID appears. Click **Upload to evaluator**. After a few seconds: "Accepted and paid". Paid out: 1 USDC to 1 submission. | "Now I'm a contributor. I upload a demonstration. Before it leaves my browser, the app shows its fingerprint, a SHA-256 hash. The evaluator replays the demonstration in a physics simulation, checks that the stack really holds, and pays me right away." |
| 6 | 2:00–2:15 | Upload the same file again. Red message: "Duplicate: … was already paid." Paste the submission ID into **Check payout**: "Paid to G…". | "If I send the same file again, it is rejected. The contract records every paid submission and never pays the same one twice." |
| 7 | 2:15–2:30 | Click **View the payout on stellar.expert**. Show the transaction: contract call `release`, 1 USDC transferred to the contributor. | "Here is that payout on the public Stellar explorer: the evaluator called the contract, and 1 USDC went to the contributor." |
| 8 | 2:30–2:45 | Switch back to "Research Lab", open an expired bounty, click **Refund remaining budget**, approve. Remaining drops to 0, wallet balance goes up. | "After the deadline, the lab takes back whatever was not paid out. Every step is a public transaction on Stellar, and the full code and a scripted run are in the repository." |
