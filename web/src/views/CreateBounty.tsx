import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Buffer } from "buffer";
import { useNavigate } from "react-router-dom";
import { config } from "../config";
import { evaluatorHealth } from "../lib/evaluator";
import { fromHex, fromStroops, toStroops } from "../lib/format";
import { bountyClient, write } from "../lib/stellar";
import { STACKING, customTermsDocument, termsHash } from "../lib/terms";
import { useWallet } from "../lib/wallet";
import { TxStatus, useTx } from "../components/TxStatus";

function defaultDeadline() {
  const date = new Date(Date.now() + 24 * 3600 * 1000);
  date.setSeconds(0, 0);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function CreateBounty() {
  const wallet = useWallet();
  const navigate = useNavigate();
  const { state, run, busy } = useTx();

  const [reward, setReward] = useState("1");
  const [budget, setBudget] = useState("5");
  const [deadline, setDeadline] = useState(defaultDeadline);
  const [evaluator, setEvaluator] = useState("");
  const [template, setTemplate] = useState(true);
  const [task, setTask] = useState(STACKING.task);
  const [license, setLicense] = useState(STACKING.license);
  const [hash, setHash] = useState("");
  const [hostedEvaluator, setHostedEvaluator] = useState<string>();

  useEffect(() => {
    evaluatorHealth()
      .then((health) => {
        setHostedEvaluator(health.evaluator);
        setEvaluator((current) => current || health.evaluator);
      })
      .catch(() => setHostedEvaluator(undefined));
  }, []);

  const document = useMemo(
    () => (template ? STACKING.document : customTermsDocument({ task, license })),
    [template, task, license],
  );
  useEffect(() => {
    termsHash(document).then(setHash);
  }, [document]);

  const chooseTemplate = (useTemplate: boolean) => {
    setTemplate(useTemplate);
    if (useTemplate) {
      setTask(STACKING.task);
      setLicense(STACKING.license);
    }
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!wallet.address) return;
    const created = await run(
      "Create bounty",
      async () => {
        const rewardStroops = toStroops(reward);
        const budgetStroops = toStroops(budget);
        const deadlineSeconds = BigInt(Math.floor(new Date(deadline).getTime() / 1000));
        if (!template && (!task.trim() || !license.trim())) throw new Error("Enter a task description and license.");
        return write<bigint>("create_bounty", () =>
          bountyClient(wallet.address).create_bounty({
            requester: wallet.address!,
            evaluator: evaluator.trim(),
            token: config.usdcContract,
            reward: rewardStroops,
            budget: budgetStroops,
            deadline: deadlineSeconds,
            terms_hash: Buffer.from(fromHex(hash)),
          }),
        );
      },
      (sent) => `Created bounty #${sent.result}`,
    );
    if (created) setTimeout(() => navigate(`/bounty/${created.result}?created=${created.hash}`), 1500);
  }

  let budgetNote = "";
  try {
    const r = toStroops(reward);
    const b = toStroops(budget);
    if (r > 0n) budgetNote = `Pays up to ${b / r} accepted submissions (${fromStroops((b / r) * r)} USDC).`;
  } catch {
    budgetNote = "";
  }

  const evaluatorMismatch = hostedEvaluator && evaluator.trim() !== hostedEvaluator;
  return (
    <section>
      <h1>Create a bounty</h1>
      <p className="muted">
        You fund the bounty in a second step. Funds stay in the contract until the evaluator pays accepted
        submissions. After the deadline you can take back whatever was not paid out.
      </p>
      {!wallet.address && <p className="notice">Connect Freighter to create a bounty.</p>}
      <form onSubmit={submit}>
        <fieldset>
          <legend>Terms</legend>
          <label className="inline">
            <input type="radio" checked={template} onChange={() => chooseTemplate(true)} /> Use the{" "}
            {STACKING.name} task
          </label>
          <label className="inline">
            <input type="radio" checked={!template} onChange={() => chooseTemplate(false)} /> Write custom terms
          </label>
          <label>
            Task description
            <textarea value={task} onChange={(e) => setTask(e.target.value)} readOnly={template} rows={3} />
          </label>
          <label>
            License for submitted data
            <input value={license} onChange={(e) => setLicense(e.target.value)} readOnly={template} />
          </label>
          {template ? (
            <p className="muted">
              The full task definition (scene, layouts, acceptance rules) is{" "}
              <a
                href="https://github.com/raglibol-re/RobotBounty/blob/main/robotics/stack-task.json"
                target="_blank"
                rel="noreferrer"
              >
                robotics/stack-task.json
              </a>
              . Its hash is what the hosted evaluator checks.
            </p>
          ) : (
            <p className="notice">
              The hosted evaluator only verifies the {STACKING.name} task. It will reject submissions to a bounty with
              custom terms. Custom terms need their own evaluator.
            </p>
          )}
          <p>
            Terms hash (SHA-256, stored on-chain): <code>{hash}</code>
          </p>
        </fieldset>
        <fieldset>
          <legend>Payment</legend>
          <label>
            Reward per accepted submission (USDC)
            <input value={reward} onChange={(e) => setReward(e.target.value)} inputMode="decimal" required />
          </label>
          <label>
            Budget (USDC)
            <input value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="decimal" required />
          </label>
          {budgetNote && <p className="muted">{budgetNote}</p>}
          <label>
            Deadline (your local time)
            <input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} required />
          </label>
          <label>
            Evaluator address
            <input value={evaluator} onChange={(e) => setEvaluator(e.target.value)} required />
          </label>
          {evaluatorMismatch && (
            <p className="notice">
              This is not the hosted evaluator ({hostedEvaluator}). Only that evaluator can pay submissions uploaded
              here.
            </p>
          )}
        </fieldset>
        <button type="submit" disabled={!wallet.address || busy || wallet.wrongNetwork || !hash}>
          Create bounty
        </button>
      </form>
      <TxStatus state={state} />
    </section>
  );
}
