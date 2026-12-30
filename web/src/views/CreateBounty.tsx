import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Buffer } from "buffer";
import { Link, useNavigate } from "react-router-dom";
import { config } from "../config";
import { evaluatorHealth } from "../lib/evaluator";
import { fromHex, fromStroops, toStroops } from "../lib/format";
import { bountyClient, write } from "../lib/stellar";
import { STACKING, customTermsDocument, termsHash } from "../lib/terms";
import { useWallet } from "../lib/wallet";
import { TxStatus, useTx } from "../components/TxStatus";
import { WalletBar, WalletWarnings } from "../components/WalletBar";
import { stackTitle } from "../lib/marketplace";
import { Deadline, MarketplaceLink, Reward, StackPreview } from "../components/RequestTerms";
import { StackCriteria, StackDeliverables } from "../components/StackCriteria";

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
  const [hashed, setHashed] = useState<{ document: typeof STACKING.document; value: string }>();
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
    let current = true;
    termsHash(document).then((value) => { if (current) setHashed({ document, value }); });
    return () => { current = false; };
  }, [document]);
  const hash = hashed?.document === document ? hashed.value : "";

  const chooseTemplate = (useTemplate: boolean) => {
    setTemplate(useTemplate);
    if (useTemplate) {
      setTask(STACKING.task);
      setLicense(STACKING.license);
    }
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!wallet.address || wallet.wrongNetwork || !hash || state.status === "success") return;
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
    if (created) navigate(`/bounty/${created.result}?created=${created.hash}`);
  }

  let payable: string | undefined;
  let committed: string | undefined;
  try {
    const rewardStroops = toStroops(reward);
    const budgetStroops = toStroops(budget);
    if (rewardStroops > 0n) {
      payable = String(budgetStroops / rewardStroops);
      committed = fromStroops((budgetStroops / rewardStroops) * rewardStroops);
    }
  } catch { /* Validated on submit. */ }

  const evaluatorMismatch = hostedEvaluator && evaluator.trim() !== hostedEvaluator;

  const evaluation = template ? "MuJoCo replay" : "Requester’s evaluator";

  return (
    <section className="wrap page create-page">
      <MarketplaceLink />
      <form className="create-layout" onSubmit={submit}>
        <div className="form-sections">
          <div className="page-heading">
            <h1>Create a bounty</h1>
            <p className="lead">Define the task and set a reward for each accepted demonstration.</p>
          </div>
          <fieldset className="form-panel">
            <legend><span>01</span>Task</legend>
            <div className="task-choices">
              <label className="choice">
                <input type="radio" name="task-template" checked={template} onChange={() => chooseTemplate(true)} />
                <span>SO-101 block stacking<small>Simulation · MuJoCo replay</small></span>
              </label>
              <label className="choice">
                <input type="radio" name="task-template" checked={!template} onChange={() => chooseTemplate(false)} />
                <span>Custom terms<small>Bring your own evaluator</small></span>
              </label>
            </div>
            <label>Task description
              <textarea value={task} onChange={(event) => setTask(event.target.value)} readOnly={template} rows={template ? 2 : 4} />
            </label>
          </fieldset>

          <fieldset className="form-panel">
            <legend><span>02</span>Acceptance and deliverables</legend>
            {template ? <>
              <StackCriteria />
              <StackDeliverables />
            </> : <>
              <p className="notice">The hosted evaluator checks simulated SO-101 stacking only. Set your own evaluator address below and share the task, acceptance rules, and file requirements with contributors. Only the terms hash is stored on Stellar.</p>
              <label>License for submitted data
                <input value={license} onChange={(event) => setLicense(event.target.value)} />
              </label>
            </>}
            <details className="disclosure">
              <summary>Evaluator address and exact terms</summary>
              <div className="disclosure-content">
                <label>Evaluator address
                  <input value={evaluator} onChange={(event) => setEvaluator(event.target.value)} required onInvalid={(event) => { const details = event.currentTarget.closest("details"); if (details) details.open = true; }} />
                </label>
                {template && <p><a href="https://github.com/raglibol-re/RobotBounty/blob/main/robotics/stack-task.json" target="_blank" rel="noreferrer">Published task definition ↗</a></p>}
                <p className="muted">Terms hash saved to Stellar</p>
                <code className="hash">{hash || "Calculating…"}</code>
                <pre><code>{JSON.stringify(document, null, 2)}</code></pre>
              </div>
            </details>
            {!template && hostedEvaluator && !evaluatorMismatch && <p className="notice pending">The selected address belongs to the hosted stacking evaluator. Change it before creating a custom bounty.</p>}
            {template && evaluatorMismatch && <p className="notice">This address differs from the hosted evaluator ({hostedEvaluator}). Arrange evaluation with the evaluator named here before funding.</p>}
            {template && !hostedEvaluator && <p className="muted field-help">Hosted address unavailable. Confirm the evaluator address above before creating.</p>}
          </fieldset>

          <fieldset className="form-panel">
            <legend><span>03</span>Reward and deadline</legend>
            <p className="muted">Payments use test USDC on Stellar Testnet.</p>
            <div className="field-pair">
              <label>Reward per accepted submission (USDC)
                <input value={reward} onChange={(event) => setReward(event.target.value)} inputMode="decimal" required />
              </label>
              <label>Total bounty budget (USDC)
                <input value={budget} onChange={(event) => setBudget(event.target.value)} inputMode="decimal" required />
              </label>
            </div>
            {committed && <p className="muted">Up to {payable} accepted submissions ({committed} USDC in rewards).</p>}
            <label>Deadline <span className="muted">({Intl.DateTimeFormat().resolvedOptions().timeZone})</span>
              <input type="datetime-local" value={deadline} onChange={(event) => setDeadline(event.target.value)} required />
            </label>
          </fieldset>
        </div>

        <aside className={`panel sticky-panel publish-summary${template ? "" : " custom-summary"}`} aria-labelledby="create-review">
          <div className="preview-heading">
            <h2 id="create-review">Request preview</h2>
            <span>Draft</span>
          </div>
          {template && <StackPreview />}
          <div className="summary-body">
            <h3>{template ? stackTitle : "Custom terms"}</h3>
            <p className="summary-task">{template ? "SO-101 · Simulation" : task.trim() || "Enter a task description"}</p>
            <Reward value={reward} unit="USDC" />
            <dl className="ruled-facts">
              <div><dt>Total budget</dt><dd>{budget || "—"} test USDC</dd></div>
              <div><dt>Max. submissions</dt><dd>{payable ?? "—"}</dd></div>
              <div><dt>Deadline</dt><dd><Deadline date={new Date(deadline)} /></dd></div>
              <div><dt>Evaluation</dt><dd>{evaluation}</dd></div>
              <div><dt>License</dt><dd>{license.trim() || "—"}</dd></div>
            </dl>
            <p className="field-help">Create first, then fund in a separate transaction.</p>
            <a className="button primary full-width review-link" href="#review">Review and create <span aria-hidden="true">↓</span></a>
          </div>
        </aside>

        <fieldset className="form-panel review-section" id="review">
          <legend><span>04</span>Review and create</legend>
          <p>Check your request before signing with your wallet. Creating the bounty saves its terms hash on Stellar Testnet. Fund it separately on the bounty page, now or later.</p>
          <WalletWarnings />
          {!wallet.address ? <WalletBar /> : <>
            <WalletBar />
            <button type="submit" className="primary" disabled={busy || wallet.wrongNetwork || !hash || state.status === "success"}>{busy ? "Creating bounty…" : "Create bounty"}</button>
          </>}
          <TxStatus state={state} />
        </fieldset>
      </form>
    </section>
  );
}
