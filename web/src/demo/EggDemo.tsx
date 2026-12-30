import { useEffect, useState, type FormEvent } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Deadline } from "../components/RequestTerms";
import { Wordmark } from "../components/Wordmark";
import { fromStroops, toStroops } from "../lib/format";
import { EggSubmission } from "./EggSubmission";
import { egg } from "./egg";
import "./egg.css";

const storageKey = "robotbounty.egg-demo.v1";
const { create, browse, brief, upload } = egg;

function example() {
  const end = new Date();
  end.setDate(end.getDate() + 7);
  end.setHours(18, 0, 0, 0);
  return {
    title: egg.title,
    description: "Start with an empty container and six eggs on the table. Move the eggs one at a time, keeping both hands and the container in view.",
    criteria: [
      "Place one egg in each compartment.",
      "Keep each transfer visible.",
      "Finish with all six eggs in the container.",
      "Keep the recording continuous.",
    ],
    reward: "5",
    count: "10",
    deadline: new Date(end.getTime() - end.getTimezoneOffset() * 60000).toISOString().slice(0, 16),
  };
}
type Request = ReturnType<typeof example>;
type Reference = { url: string; video: boolean };

function loadRequest(): Request {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (saved && new Date(saved.deadline).getTime() > Date.now() && Object.keys(example()).every(key => typeof saved[key] === "string" || key === "criteria")
      && Array.isArray(saved.criteria) && saved.criteria.length === 4 && saved.criteria.every((v: unknown) => typeof v === "string")) return saved;
  } catch { return example(); }
  return example();
}

function total(item: Request) {
  try {
    const amount = toStroops(item.reward);
    if (amount > 0n && /^[1-9]\d{0,3}$/.test(item.count)) return fromStroops(amount * BigInt(item.count));
  } catch { return undefined; }
}

function Visual({ reference, controls = false }: { reference?: Reference; controls?: boolean }) {
  const [unreadable, setUnreadable] = useState<string>();
  if (reference && unreadable === reference.url) return <p className="notice" role="alert">This browser can’t display that file. Choose a JPEG or an MP4 with H.264 video.</p>;
  if (reference) return reference.video
    ? <video className="egg-media" src={reference.url} onError={() => setUnreadable(reference.url)} controls={controls} muted playsInline preload="auto" aria-label="Task reference video" />
    : <img className="egg-media" src={reference.url} onError={() => setUnreadable(reference.url)} alt="Researcher’s task reference" />;
  return <img className="egg-media" src={egg.poster} alt="Moving red eggs into the six compartments of a carton" />;
}

function Summary({ item, draft, reference }: { item: Request; draft?: boolean; reference?: Reference }) {
  return (
    <aside className="panel sticky-panel publish-summary">
      <div className="preview-heading">
        <h2>{draft ? "Request preview" : "Reward details"}</h2>
        <span>{draft ? "Draft" : "Example bounty"}</span>
      </div>
      {draft && <>
        <Visual reference={reference} />
        <h3>{item.title || "Task title"}</h3>
      </>}
      <div className="summary-body">
        <div className="reward-top">
          <p>Reward per accepted demonstration</p>
          <p className="reward-value">{item.reward || "—"} <span>demo USDC</span></p>
        </div>
        <dl className="ruled-facts">
          <div><dt>Demonstrations</dt><dd>{item.count || "—"}</dd></div>
          <div><dt>Total budget</dt><dd>{total(item) ?? "—"} demo USDC</dd></div>
          <div><dt>Deadline</dt><dd><Deadline date={new Date(item.deadline)} /></dd></div>
          <div><dt>Data type</dt><dd>Human demonstration</dd></div>
          <div><dt>Camera views</dt><dd>First-person + external</dd></div>
        </dl>
        {draft ? <button className="full-width" type="submit">Publish demo bounty</button> :
          <Link className="button full-width" to={upload}>Upload demonstration →</Link>}
        <p className="field-help">Demo only. No funds or payments.</p>
      </div>
    </aside>
  );
}

function Studio({ initial, reference, setReference, onCreate }: {
  initial: Request; reference?: Reference; setReference: (file?: File) => void; onCreate: (item: Request) => void;
}) {
  const [item, setItem] = useState(initial);
  const [error, setError] = useState("");
  const patch = (change: Partial<Request>) => { setItem({ ...item, ...change }); setError(""); };

  function submit(event: FormEvent) {
    event.preventDefault();
    if (![item.title, item.description, ...item.criteria].every(value => value.trim())) return setError("Fill in the task and each requirement.");
    if (!total(item)) return setError("Use a positive reward with up to seven decimal places and a whole number of demonstrations.");
    if (!(new Date(item.deadline).getTime() > Date.now())) return setError("Choose a future deadline.");
    onCreate(item);
  }

  return (
    <form className="create-layout" onSubmit={submit}>
      <div className="form-sections">
        <div className="page-heading"><h1>Create a bounty</h1><p className="lead">Try publishing a request for two camera views of the same task.</p></div>
        <fieldset className="form-panel">
          <legend><span>01</span>Task</legend>
          <label>Task title<input required maxLength={110} value={item.title} onChange={e => patch({title:e.target.value})} /></label>
          <label>Instructions<textarea required rows={2} maxLength={600} value={item.description} onChange={e => patch({description:e.target.value})} /></label>
          <div className="actions egg-reference">
            <label className="text-link">
              {reference ? "Change reference" : "Add reference photo or video"}
              <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
                onChange={e => { const file = e.target.files?.[0]; if (file) setReference(file); e.target.value = ""; }} />
            </label>
            {reference ? <button className="link" type="button" onClick={() => setReference()}>Remove</button> : <span>Optional · stays in this tab</span>}
          </div>
        </fieldset>
        <fieldset className="form-panel">
          <legend><span>02</span>Acceptance criteria</legend>
          <ol className="egg-rules">
            {item.criteria.map((rule, index) => (
              <li key={index}><input aria-label={`Requirement ${index+1}`} required maxLength={160} value={rule}
                onChange={e => patch({criteria:item.criteria.map((v,i) => i === index ? e.target.value : v)})} /></li>
            ))}
          </ol>
          <p className="field-help">Record the same continuous take from first-person and external cameras.</p>
        </fieldset>
        <fieldset className="form-panel">
          <legend><span>03</span>Reward and deadline</legend>
          <div className="field-pair">
            <label>Reward per demonstration (USDC)<input required inputMode="decimal" maxLength={15} value={item.reward} onChange={e => patch({reward:e.target.value})} /></label>
            <label>Demonstrations needed<input required inputMode="numeric" maxLength={4} value={item.count} onChange={e => patch({count:e.target.value})} /></label>
          </div>
          <label>Deadline ({Intl.DateTimeFormat().resolvedOptions().timeZone})<input type="datetime-local" required value={item.deadline} onChange={e => patch({deadline:e.target.value})} /></label>
          <button type="button" className="link" onClick={() => {patch(example()); setReference();}}>Reset example</button>
        </fieldset>
        {error && <p role="alert" className="notice error">{error}</p>}
      </div>
      <Summary item={item} reference={reference} draft />
    </form>
  );
}

function Listing({ item, reference }: { item: Request; reference?: Reference }) {
  return <>
    <div className="page-heading"><h1>Marketplace</h1><p className="lead">Find a task you can demonstrate.</p></div>
    <Link className="egg-listing panel" to={brief}>
      <Visual reference={reference} />
      <div><p className="listing-meta">Human demonstration · Two camera views</p>
        <h2>{item.title}</h2><p className="muted">Deadline · <Deadline date={new Date(item.deadline)} /></p>
      </div>
      <div><h3>{item.reward} demo USDC</h3><p className="muted">per demonstration</p></div>
      <span className="button">View bounty →</span>
    </Link>
  </>;
}

function Contributor({ item, reference }: { item: Request; reference?: Reference }) {
  return <>
    <Link className="back-link" to={browse}>← Marketplace</Link>
    <div className="detail-layout">
      <div className="brief-intro">
        <h1>{item.title}</h1>
        <p className="lead">{item.description}</p>
        <p className="egg-compact-reward">{item.reward} demo USDC per accepted demonstration</p>
        <figure className="task-media">
          <Visual reference={reference} controls />
          <figcaption className="media-caption"><span>{reference ? "Task reference" : "Example recording"}</span><span>Human demonstration</span></figcaption>
        </figure>
      </div>
      <div className="detail-main">
        <section className="brief-conditions">
          <h2>Acceptance criteria</h2>
          <ul className="criteria">{item.criteria.map((rule,index) => <li key={index}>{rule}</li>)}</ul>
          <h2>Recording requirements</h2>
          <p>Record the same take with both cameras. Start before the first transfer and stop once the last egg is in place.</p>
          <dl className="deliverables">
            <div><dt>First-person view</dt><dd>Show what your hands are doing.</dd></div>
            <div><dt>External view</dt><dd>Keep the full workspace in frame.</dd></div>
          </dl>
        </section>
      </div>
      <Summary item={item} />
    </div>
  </>;
}

export default function EggDemo() {
  const [item, setItem] = useState(loadRequest);
  const [media, setMedia] = useState<File>();
  const [draftMedia, setDraftMedia] = useState<File>();
  const [reference, setReference] = useState<Reference>();
  const [localOnly, setLocalOnly] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const title = document.title;
    document.title = "RobotBounty | Egg demonstration · Demo";
    return () => { document.title = title; };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById("egg-main")?.focus({ preventScroll: true });
  }, [pathname]);
  const file = pathname === create ? draftMedia : media;
  useEffect(() => {
    if (!file) { setReference(undefined); return; }
    const url = URL.createObjectURL(file);
    setReference({ url, video: file.type.startsWith("video/") });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    const update = (event: StorageEvent) => {
      if (event.key === storageKey) { setItem(loadRequest()); setMedia(undefined); setDraftMedia(undefined); }
    };
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, []);

  function publish(request: Request) {
    setItem(request);
    setMedia(draftMedia);
    try { localStorage.setItem(storageKey, JSON.stringify(request)); setLocalOnly(false); }
    catch { setLocalOnly(true); }
    navigate("/demo/created");
  }

  return <div className="egg-demo">
    <a className="skip-link" href="#egg-main">Skip to demo</a>
    <header className="demo-header">
      <Link to="/" className="brand"><Wordmark /></Link>
      <Link to="/marketplace?filter=all" className="exit-demo">Exit demo ↗</Link>
    </header>
    <main className="wrap page" id="egg-main" tabIndex={-1}>
      <div className="demo-strip">
        <span className="micro">Egg demo · No payments</span>
        <nav aria-label="Demo navigation">
          <NavLink to={create}>Create</NavLink>
          <NavLink to={browse}>Marketplace</NavLink>
          <NavLink to={brief} end>Task brief</NavLink>
          <NavLink to={upload}>Upload</NavLink>
        </nav>
      </div>
      <Routes>
        <Route path="create" element={<Studio initial={item} reference={reference}
          setReference={setDraftMedia}
          onCreate={publish} />} />
        <Route path="created" element={<section className="egg-success">
          <p className="state open">Demo bounty published</p><h1>{item.title}</h1>
          <p className="lead">{item.count} demonstrations · {item.reward} demo USDC each</p>
          <Link className="button" to={browse}>View in marketplace →</Link>
          <p className="field-help">Saved in this {localOnly ? "tab" : "browser"} only. No transaction was sent.</p>
        </section>} />
        <Route path="marketplace" element={<Listing item={item} reference={reference} />} />
        <Route path="bounty/eggs/submit" element={<EggSubmission title={item.title} brief={brief} />} />
        <Route path="bounty/eggs" element={<Contributor item={item} reference={reference} />} />
        <Route path="*" element={<Navigate to={create} replace />} />
      </Routes>
    </main>
  </div>;
}
