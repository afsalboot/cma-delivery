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

