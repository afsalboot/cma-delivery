// Bottom bar icons: the same solid charcoal-and-red drawings as the Home
// modules (QuickIcons.jsx). The red part moves when its tab opens
// (globals.css, "Bottom bar icons").

import { CUT, OrdersIcon, Part, Svg } from "../dashboard/QuickIcons";

export { OrdersIcon };

// House under a red roof.
export function HomeIcon(props) {
  return (
    <Svg {...props}>
      <path d="M6 17.2h20v7.3a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" />
      <path d="M13.2 27.5v-4.9a1.4 1.4 0 0 1 1.4-1.4h2.8a1.4 1.4 0 0 1 1.4 1.4v4.9z" fill={CUT} />
      <Part from="0, -3px">
        <path d="M14.2 4.2a2.9 2.9 0 0 1 3.6 0l10.9 8.9a1.3 1.3 0 0 1-.8 2.3H4.1a1.3 1.3 0 0 1-.8-2.3z" />
      </Part>
    </Svg>
  );
}

// A customer, with a second one in red beside them.
export function CustomersIcon(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="9.8" r="5.3" />
      <path d="M4.7 27.5a2 2 0 0 1-2-2.2 9.35 8.4 0 0 1 18.6 0 2 2 0 0 1-2 2.2z" />
      <Part from="-3px, 0">
        <circle cx="22.9" cy="11.4" r="3.9" />
        <path d="M23.3 27.5h4.1a2 2 0 0 0 2-2.2c-.4-4.3-3.3-7.4-7.3-7.6a1 1 0 0 0-.7 1.7c1.4 1.5 2.3 3.5 2.5 5.7a5 5 0 0 1-.6 2.4z" />
      </Part>
    </Svg>
  );
}

// Bar chart, tallest bar red.
export function ReportsIcon(props) {
  return (
    <Svg {...props}>
      <rect x="3.8" y="16" width="6.6" height="11.5" rx="2" />
      <rect x="21.6" y="11" width="6.6" height="16.5" rx="2" />
      <Part from="0, -3px">
        <rect x="12.7" y="4.5" width="6.6" height="23" rx="2" />
      </Part>
    </Svg>
  );
}
