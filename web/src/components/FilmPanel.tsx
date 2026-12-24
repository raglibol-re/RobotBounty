import { useEffect, useRef, useState, type ReactNode } from "react";
import { homeFilm } from "../lib/homeMedia";

function clock(seconds: number) {
  return `0:${String(Math.floor(seconds)).padStart(2, "0")}`;
}

export function FilmPanel({ children }: { children: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const [watching, setWatching] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [manual, setManual] = useState<boolean>();
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [reduce, setReduce] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { setReduce(preference.matches); setManual(undefined); };
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(video.current!);
    preference.addEventListener("change", update);
    return () => { observer.disconnect(); preference.removeEventListener("change", update); };
  }, []);

  useEffect(() => {
    const el = video.current!;
    if (visible && !watching && (manual ?? !reduce)) void el.play().catch(() => setPlaying(false));
    else el.pause();
  }, [manual, visible, reduce, watching]);

  function watch() {
    dialog.current!.showModal();
    setWatching(true);
    const el = film.current!;
    el.currentTime = video.current!.currentTime;
    void el.play().catch(() => {});
  }

  return (
    <section className="cinema intro">
      <video ref={video} className="backdrop" poster={homeFilm.poster}
        aria-hidden="true" muted loop playsInline preload="none"
        onLoadedMetadata={(e) => { setFailed(false); setDuration(e.currentTarget.duration); }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}>
        <source src={homeFilm.film} type="video/mp4" onError={() => setFailed(true)} />
      </video>
      <div className="cinema-copy">{children}</div>
      <div className="transport micro">
        {!failed && <input type="range" min="0" max={duration || 1} step="0.01" value={time}
          aria-label="Seek robot demonstration"
          aria-valuetext={clock(time)}
          style={{ backgroundSize: `${duration ? time / duration * 100 : 0}% 2px, 100% 2px` }}
          onChange={(e) => { video.current!.currentTime = Number(e.target.value); setTime(Number(e.target.value)); }} />}
        <button onClick={watch}>Expand film ↗</button>
        {!failed && <>
          <button onClick={() => {
            if (playing) setManual(false);
            else { setManual(true); void video.current!.play().catch(() => setManual(false)); }
          }}>{playing ? "Pause" : "Play"}</button>
          <span>{clock(time)} / {clock(duration || 53)}</span>
        </>}
      </div>
      <dialog ref={dialog} className="film-dialog" aria-label="RobotBounty demonstration film"
        onClose={() => {
          const el = film.current!;
          el.pause();
          if (el.readyState >= 1 && video.current!.readyState >= 1) video.current!.currentTime = el.ended ? 0 : el.currentTime;
          setWatching(false);
        }}>
        <div><span className="micro">RobotBounty film</span><button className="micro" onClick={() => dialog.current!.close()}>Close ×</button></div>
        <video ref={film} src={homeFilm.film} preload="none" controls playsInline aria-label="An operator sorts cutlery, records a first-person task and submits two views of the egg demonstration." />
        <p>Concept demonstration. The egg upload is staged. The live testnet task is simulated block stacking.</p>
      </dialog>
    </section>
  );
}
