// Bottom bar icons drawn in parts so each part can move on its own.
// The moves live in globals.css under ".tab-anim" and play when a tab opens.

function Svg({ size = 22, strokeWidth = 2, children }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      overflow="visible"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

// Home: the roof lifts and the door swings open and shut.
export function HomeIcon(props) {
  return (
    <Svg {...props}>
      <path className="ti-roof" d="M3 11 12 3.5 21 11" />
      <path d="M5 9.5V20h14V9.5" />
      <path className="ti-door" d="M10 20v-5.5h4V20" />
    </Svg>
  );
}

// Orders: the box lid flips open and closes.
export function BoxIcon(props) {
  return (
    <Svg {...props}>
      <rect className="ti-lid" x="2.5" y="4" width="19" height="4.5" rx="1" />
      <g className="ti-box">
        <path d="M4.5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V8.5" />
        <path d="M10 12.5h4" />
      </g>
    </Svg>
  );
}

// Customers: the second person slides out from behind, the first one nods hello.
export function PeopleIcon(props) {
  return (
    <Svg {...props}>
      <g className="ti-back">
        <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" />
        <path d="M21.5 20v-1.5a5 5 0 0 0-3.5-4.8" />
      </g>
      <circle className="ti-head" cx="9" cy="8" r="3.5" />
      <path d="M2.5 20v-1.5a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5V20" />
    </Svg>
  );
}

// Reports: all three bars grow together, then settle back.
export function ChartIcon(props) {
  return (
    <Svg {...props}>
      <path className="ti-bar ti-bar-1" d="M6 20v-7" />
      <path className="ti-bar ti-bar-2" d="M12 20V5" />
      <path className="ti-bar ti-bar-3" d="M18 20v-10" />
    </Svg>
  );
}

// Home quick-link icons, same idea: parts move when ".tab-anim" is added.

// Hotels: steam rises from the cup.
export function CupIcon(props) {
  return (
    <Svg {...props}>
      <path className="ti-steam ti-steam-1" d="M8.5 2.5v3" />
      <path className="ti-steam ti-steam-2" d="M12.5 2.5v3" />
      <path d="M4 9h12v5.5a5.5 5.5 0 0 1-5.5 5.5h-1A5.5 5.5 0 0 1 4 14.5z" />
      <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16" />
    </Svg>
  );
}

// Accounts: a page flips over the spine.
export function BookIcon(props) {
  return (
    <Svg {...props}>
      <path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5" />
      <path d="M12 6.5c2-1.5 5-2 9-1.5v13c-4-.5-7 0-9 1.5" />
      <path d="M12 6.5v13" />
      <path className="ti-page" d="M12 6.5c2-1.5 5-2 9-1.5v13c-4-.5-7 0-9 1.5z" />
    </Svg>
  );
}

// Tell the shop: the paper plane flies off and comes back.
export function PlaneIcon(props) {
  return (
    <Svg {...props}>
      <g className="ti-plane">
        <path d="M22 2 11 13" />
        <path d="M22 2 15 22l-4-9-9-4z" />
      </g>
    </Svg>
  );
}

// Dues by area: the pin drops and bounces.
export function PinIcon(props) {
  return (
    <Svg {...props}>
      <g className="ti-pin">
        <path d="M19 10c0 5.5-7 11.5-7 11.5S5 15.5 5 10a7 7 0 0 1 14 0z" />
        <circle cx="12" cy="10" r="2.5" />
      </g>
    </Svg>
  );
}

// Places: the map unfolds.
export function MapIcon(props) {
  return (
    <Svg {...props}>
      <g className="ti-map">
        <path d="M2 6v16l6.5-3.5 7 3.5 6.5-3.5V2l-6.5 3.5-7-3.5z" />
        <path d="M8.5 2v16.5" />
        <path d="M15.5 5.5V22" />
      </g>
    </Svg>
  );
}
