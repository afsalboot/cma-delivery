// Home quick-link icons, drawn in parts. The moves live in globals.css under
// ".qa-anim" (added by the tile while it plays).

function Svg({ size = 22, children }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      overflow="visible"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

// Orders: the lid flies open, a parcel pops out and drops back in.
export function QaBox(props) {
  return (
    <Svg {...props}>
      <rect className="qa-parcel" x="9.5" y="9.5" width="5" height="5" rx="1" fill="currentColor" stroke="none" />
      <rect className="qa-lid" x="2.5" y="4" width="19" height="4.5" rx="1" />
      <g className="qa-body">
        <path d="M4.5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V8.5" />
        <path d="M10 12.5h4" />
      </g>
    </Svg>
  );
}

// Hotels: the serving dome lifts, a chicken leg pops up with sparkles, the
// lid drops back and the plate bounces.
export function QaCloche(props) {
  return (
    <Svg {...props}>
      <g className="qa-food">
        <path d="M7.6 14.6c-1.8-1.9-1-5 1.4-5.8s4.9.9 4.9 3.3c0 1.3-.8 2.2-1.9 2.6l-1.5.6c-1 .4-2 .3-2.9-.7z" fill="currentColor" stroke="none" />
        <path d="M12.6 13.6 15 15.6" />
        <circle cx="15.7" cy="15.4" r="0.95" fill="currentColor" stroke="none" />
        <circle cx="15.1" cy="16.3" r="0.95" fill="currentColor" stroke="none" />
      </g>
      <g className="qa-sparks">
        <path d="M4.5 7.5 3 6" />
        <path d="M12 4.5V2.5" />
        <path d="M19.5 7.5 21 6" />
      </g>
      <g className="qa-dome">
        <path d="M4 16a8 8 0 0 1 16 0" />
        <path d="M12 6.5V8" />
        <circle cx="12" cy="5.5" r="1" />
      </g>
      <path className="qa-plate" d="M2.5 16.5h19M4.5 19.5h15" />
    </Svg>
  );
}

// Accounts: two coins spin down into the wallet; it squashes as each lands
// and the clasp snaps.
export function QaWallet(props) {
  return (
    <Svg {...props}>
      <g className="qa-coin qa-coin-1">
        <circle cx="8.5" cy="3" r="3.2" fill="currentColor" stroke="none" />
        <circle cx="8.5" cy="3" r="1.6" stroke="var(--surface)" strokeWidth="1.2" />
      </g>
      <g className="qa-coin qa-coin-2">
        <circle cx="15" cy="3" r="3.2" fill="currentColor" stroke="none" />
        <circle cx="15" cy="3" r="1.6" stroke="var(--surface)" strokeWidth="1.2" />
      </g>
      <g className="qa-wallet">
        <path d="M20 11.5V9a2 2 0 0 0-2-2H4.5A2.5 2.5 0 0 0 2 9.5v8A2.5 2.5 0 0 0 4.5 20H18a2 2 0 0 0 2-2v-1.5" />
        <path className="qa-flap" d="M4.5 7 15.5 3.5 17 7" />
        <g className="qa-clasp">
          <path d="M22 11.5h-4a2.5 2.5 0 0 0 0 5h4z" />
          <circle cx="18" cy="14" r="0.6" fill="currentColor" />
        </g>
      </g>
    </Svg>
  );
}

// Tell the shop: the plane takes off leaving a dashed trail, loops back in.
export function QaPlane(props) {
  return (
    <Svg {...props}>
      <path className="qa-trail" d="M1 23 9 15" strokeDasharray="2 3" />
      <g className="qa-plane">
        <path d="M22 2 11 13" />
        <path d="M22 2 15 22l-4-9-9-4z" />
      </g>
    </Svg>
  );
}

// Dues by area: the pin drops from high up, bounces, and the ground ripples.
export function QaPin(props) {
  return (
    <Svg {...props}>
      <ellipse className="qa-ripple" cx="12" cy="22" rx="4" ry="1.2" />
      <g className="qa-pin">
        <path d="M19 10c0 5.5-7 11.5-7 11.5S5 15.5 5 10a7 7 0 0 1 14 0z" />
        <circle cx="12" cy="10" r="2.5" />
      </g>
    </Svg>
  );
}

// Places: the three panels of the map fold open one by one.
export function QaMap(props) {
  return (
    <Svg {...props}>
      <path className="qa-panel qa-panel-1" d="M2 6v16l6.5-3.5V2z" />
      <path className="qa-panel qa-panel-2" d="M8.5 2v16.5l7 3.5V5.5z" />
      <path className="qa-panel qa-panel-3" d="M15.5 5.5V22l6.5-3.5V2z" />
    </Svg>
  );
}
