import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { egg } from "./egg";

type Camera = keyof typeof egg.samples;
type Stage = "ready" | "submitted" | "accepted";

const cameras: { id: Camera; label: string; description: string }[] = [
  { id: "firstPerson", label: "First-person video", description: "Show each egg transfer from your point of view." },
  { id: "external", label: "External camera video", description: "Keep both hands and the container in frame." },
];

function VideoField({ camera, label, description, file, samples, onSelect }: {
  camera: Camera;
  label: string;
  description: string;
  file?: File;
  samples: boolean;
  onSelect: (file?: File) => void;
}) {
  const [url, setUrl] = useState<string>();
  const [unreadable, setUnreadable] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    if (!file) { setUrl(undefined); return; }
    const preview = URL.createObjectURL(file);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [file]);
  const src = samples ? undefined : url;

  return (
    <div className="egg-video-field">
      <label htmlFor={samples ? undefined : camera}>{label}</label>
      <p className="field-help" id={camera + "-hint"}>{description}</p>
      {samples && <img src={egg.samples[camera]} alt={label + " · example frame"} />}
      {src && unreadable !== src && <video src={src} controls muted playsInline preload="metadata"
        aria-label={label + " preview"} onError={() => setUnreadable(src)} />}
      {src && unreadable === src && <p className="field-help">Preview unavailable in this browser.</p>}
      <input id={camera} type="file" accept="video/*,.mov,.mp4,.webm,.m4v" hidden={samples} disabled={samples}
        aria-describedby={camera + "-hint"}
        onChange={event => {
          const selected = event.currentTarget.files?.[0];
          const valid = !selected || (selected.size > 0 && (selected.type.startsWith("video/") || /\.(mov|mp4|webm|m4v)$/i.test(selected.name)));
          setInvalid(!valid);
          onSelect(valid ? selected : undefined);
        }} />
      {!samples && invalid && <p role="alert" className="error-text">Choose a non-empty video file.</p>}
    </div>
  );
}

export function EggSubmission({ title, brief }: { title: string; brief: string }) {
  const [files, setFiles] = useState<Partial<Record<Camera, File>>>({});
  const [stage, setStage] = useState<Stage>("ready");
  const [samples, setSamples] = useState(true);
  const ready = samples || !!(files.firstPerson && files.external);

  useEffect(() => {
    if (stage !== "submitted") return;
    const timer = window.setTimeout(() => setStage("accepted"), 3200);
    return () => window.clearTimeout(timer);
  }, [stage]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stage !== "ready" || !ready) return;
    event.currentTarget.querySelectorAll("video").forEach(video => video.pause());
    setStage("submitted");
  }

  return (
    <section className="egg-submission">
      <Link to={brief} className="back-link">← Task brief</Link>
      <div className="page-heading">
        <h1>Submit your demonstration</h1>
        <p className="lead">{title}</p>
      </div>
      <div className="egg-submission-panel panel">
        <form onSubmit={submit} hidden={stage !== "ready"}>
          <div className="tabs" role="group" aria-label="Video source">
            <button type="button" aria-pressed={samples} onClick={() => setSamples(true)}>Example frames</button>
            <button type="button" aria-pressed={!samples} onClick={() => setSamples(false)}>Upload my own</button>
          </div>
          <p className="field-help">{samples
            ? "These stills illustrate the two camera views. Try the acceptance demo or choose your own videos."
            : "Select two views of the same take. Both videos stay in this tab."}</p>
          <div className="egg-video-grid">
            {cameras.map(({ id, label, description }) => (
              <VideoField key={id} camera={id} label={label} description={description} file={files[id]} samples={samples}
                onSelect={file => setFiles(previous => ({ ...previous, [id]: file }))} />
            ))}
          </div>
          <div className="egg-submission-actions">
            <button type="submit" disabled={!ready}>Submit demonstration</button>
            <p className="field-help">Simulated review. No files are sent or graded.</p>
          </div>
        </form>
        <div role="status" aria-live="polite">
          {stage !== "ready" && (
            <div className={`egg-result ${stage}`} key={stage}>
              <span className="egg-result-icon" aria-hidden="true">
                {stage === "accepted" ? "✓" : <span className="egg-spinner" />}
              </span>
              <h2>{stage === "accepted" ? "Submission accepted" : "Demonstration submitted"}</h2>
              <p>{stage === "accepted" ? "Simulated acceptance of both views. No payment was made." : "Two camera views selected. Simulating review…"}</p>
              <ol className="egg-progress" aria-label="Demo submission progress">
                <li className="complete">Submitted</li><li className={stage === "accepted" ? "complete" : undefined}>Accepted</li>
              </ol>
            </div>
          )}
        </div>
        {stage === "accepted" && (
          <div className="egg-result-actions actions">
            <button type="button" className="secondary" onClick={() => setStage("ready")}>Back to uploads</button>
            <button type="button" onClick={() => setStage("submitted")}>Replay acceptance</button>
          </div>
        )}
      </div>
    </section>
  );
}
