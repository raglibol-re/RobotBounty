import { Link } from "react-router-dom";
import { media } from "../lib/media";

export function MarketplaceLink() {
  return (
    <Link to="/marketplace" className="back-link">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
        <path d="M14 8H2m5-5L2 8l5 5" />
      </svg>
      Marketplace
    </Link>
  );
}

export function StackPreview() {
  return <img className="stack-preview" src={media.stacked} width="1280" height="800" alt="The simulated SO-101 arm releases the blue block on top of the green block" />;
}

export function Reward({ value, unit }: { value: string; unit: string }) {
  return (
    <div className="reward-top">
      <p>Reward per accepted demonstration</p>
      <p className="reward-value">{value || "—"} <span>{unit === "USDC" ? "test USDC" : unit}</span></p>
    </div>
  );
}

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
});

export function Deadline({ date }: { date: Date }) {
  if (!Number.isFinite(date.getTime())) return <>—</>;
  return <time dateTime={date.toISOString()} title={dateFormat.resolvedOptions().timeZone}>{dateFormat.format(date)}</time>;
}
