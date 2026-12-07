import { MdFingerprint } from "react-icons/md";

// Small picture animations shown inside a busy button, one per action.
// Drawn in currentColor so they match any button variant / theme.
// Styles live in globals.css under "Busy animations".

const Wallet = () => (
  <svg viewBox="0 0 24 24" className="busy-wallet" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 8a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v1" />
    <rect x="3" y="8" width="18" height="12" rx="2" />
    <path d="M16 14h2" />
  </svg>
);

const Coin = ({ className }) => (
  <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.6">
    <circle cx="8" cy="8" r="6.5" fill="currentColor" fillOpacity="0.25" />
    {/* ₹ drawn as strokes so it scales cleanly */}
    <path d="M5.5 5h5M5.5 7h5M7 5c2 0 2 3 0 3H5.8l3.6 3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Truck = () => (
  <svg viewBox="0 0 28 20" className="busy-truck" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1" y="3" width="15" height="11" rx="1.5" />
    <path d="M16 7h5l4 4v3h-9z" />
    <circle cx="6" cy="16" r="2.2" fill="currentColor" />
    <circle cx="20" cy="16" r="2.2" fill="currentColor" />
  </svg>
);

const animations = {
  // Fingerprint login: a faint print fills up from the bottom with a scan line.
  fingerprint: () => (
    <span className="busy-anim busy-center">
      <span className="busy-print">
        <MdFingerprint className="busy-print-base" />
        <MdFingerprint className="busy-print-fill" />
        <span className="busy-print-scan" />
      </span>
    </span>
  ),

  // Show more / load more: list rows drop in one after another.
  more: () => (
    <span className="busy-anim busy-center">
      <span className="busy-rows">
        {[0, 1, 2].map((row) => (
          <span key={row} className="busy-row" style={{ animationDelay: `${row * 0.18}s` }}>
            <span className="busy-row-dot" />
            <span className="busy-row-line" />
          </span>
        ))}
      </span>
    </span>
  ),

  // Save delivery: a truck drives across on a moving road.
  deliver: () => (
    <span className="busy-anim busy-deliver">
      <span className="busy-road" />
      <span className="busy-truck-wrap">
        <Truck />
      </span>
    </span>
  ),

  // Receive money: a ₹ coin drops into the wallet, which bumps as it lands.
  receive: () => (
    <span className="busy-anim busy-center">
      <span className="busy-stack">
        <Coin className="busy-coin busy-coin-in" />
        <Wallet />
      </span>
    </span>
  ),

  // Give back / pay out: a coin pops out of the wallet and flies off.
  giveBack: () => (
    <span className="busy-anim busy-center">
      <span className="busy-stack busy-stack-out">
        <Coin className="busy-coin busy-coin-out" />
        <Wallet />
      </span>
    </span>
  ),

  // Save changes / keep as credit: a tick draws itself inside a circle.
  save: () => (
    <span className="busy-anim busy-center">
      <svg viewBox="0 0 24 24" className="busy-check" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" className="busy-check-ring" />
        <path d="M7 12.5l3.2 3.2L17 9" className="busy-check-tick" />
      </svg>
    </span>
  ),

  // Delete: the bin lid lifts and the bin wobbles.
  delete: () => (
    <span className="busy-anim busy-center">
      <svg viewBox="0 0 24 24" className="busy-bin" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <g className="busy-bin-lid">
          <path d="M3 6h18" />
          <path d="M9 6V4h6v2" />
        </g>
        <path d="M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14" />
        <path d="M10 11v6M14 11v6" />
      </svg>
    </span>
  ),
};

export const busyAnimationNames = Object.keys(animations);

export default function BusyAnimation({ name }) {
  const Animation = animations[name];

  return Animation ? <Animation /> : null;
}
