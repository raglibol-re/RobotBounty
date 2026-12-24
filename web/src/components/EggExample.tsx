import { Link } from "react-router-dom";
import { egg } from "../demo/egg";

export function EggExample() {
  return (
    <aside className="egg-example" aria-label="Interactive egg demo">
      <Link to={egg.brief} tabIndex={-1} aria-hidden="true"><img src={egg.poster} alt="" loading="lazy" /></Link>
      <div>
        <span className="micro">Interactive demo · No payout</span>
        <h3><Link to={egg.brief}>{egg.title}</Link></h3>
        <p>Try both sides of a bounty using two camera views.</p>
      </div>
      <div className="egg-example-actions">
        <Link to={egg.create}>Create a bounty <span>→</span></Link>
        <Link to={egg.upload}>Submit videos <span>→</span></Link>
      </div>
    </aside>
  );
}
