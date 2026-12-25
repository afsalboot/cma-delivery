// Home module icons: solid shapes in the logo's two colours. The body is ink,
// the one part that tells what the module is about is brand red (.mod-part)
// and is the only part that moves (globals.css, "Home modules").
// `--from` is where that part comes from, in icon units.
// The bottom bar (TabIcons.jsx) draws its icons with the same pieces.

import { Part, Svg, box, disc } from "../ui/iconBase";

// Parcel box with a red lid.
export function OrdersIcon(props) {
  return (
    <Svg size={32} {...props}>
      <path d={`M6 14.5h20V24a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 6 24z${box(12, 18, 8, 2.6)}`} />
      <Part from="0, -3px">
        <rect x="3.5" y="5" width="25" height="7.2" rx="2.4" />
      </Part>
    </Svg>
  );
}

// Serving dome over a red plate.
export function HotelsIcon(props) {
  return (
    <Svg size={32} {...props}>
      <circle cx="16" cy="6.4" r="2.3" />
      <path d="M4.8 21.2a11.2 11.2 0 0 1 22.4 0zM8.4 17.7a1 1 0 0 0 1.9.6 6.2 6.2 0 0 1 3.8-3.7 1 1 0 0 0-.6-1.9 8.2 8.2 0 0 0-5.1 5z" />
      <Part from="0, 3px">
        <rect x="2.8" y="23.4" width="26.4" height="4" rx="2" />
      </Part>
    </Svg>
  );
}

// Wallet with a red note.
export function AccountsIcon(props) {
  return (
    <Svg size={32} {...props}>
      <Part from="0, 4px">
        <path d="M9.4 3.5h12.2A2.4 2.4 0 0 1 24 5.9v2.3H7V5.9a2.4 2.4 0 0 1 2.4-2.4z" />
      </Part>
      <path d="M7.7 10.4h16.6a4.2 4.2 0 0 1 4.2 4.2v.8h-5.6a3.2 3.2 0 0 0 0 6.4h5.6v1.6a4.2 4.2 0 0 1-4.2 4.2H7.7a4.2 4.2 0 0 1-4.2-4.2v-8.8a4.2 4.2 0 0 1 4.2-4.2z" />
      <circle cx="23.3" cy="18.6" r="1.5" />
    </Svg>
  );
}

// The shop front under its red awning.
export function ShopIcon(props) {
  return (
    <Svg size={32} {...props}>
      <path d="M6 17.4h20v7a3 3 0 0 1-3 3h-.6v-4.8a1.4 1.4 0 0 0-1.4-1.4h-2a1.4 1.4 0 0 0-1.4 1.4v4.8H9a3 3 0 0 1-3-3z" />
      <Part from="0, -3px">
        <path d="M8 4.5h16a2 2 0 0 1 1.9 1.3L29 12.4a3.25 3.25 0 0 1-6.5 0 3.25 3.25 0 0 1-6.5 0 3.25 3.25 0 0 1-6.5 0 3.25 3.25 0 0 1-6.5 0l3.1-6.6A2 2 0 0 1 8 4.5z" />
      </Part>
    </Svg>
  );
}

// Map pin holding a red rupee coin.
export function DuesIcon(props) {
  return (
    <Svg size={32} {...props}>
      <g transform="translate(-2 0)">
        <path d={`M16 2.6a11 11 0 0 0-11 11c0 7 7.3 12.9 9.9 14.9a1.8 1.8 0 0 0 2.2 0c2.6-2 9.9-7.9 9.9-14.9a11 11 0 0 0-11-11z${disc(16, 13.5, 8)}`} />
        <Part from="0, -3px">
          <circle cx="16" cy="13.5" r="6.6" />
          <path d="M13.4 10.2h5.2M13.4 12.7h5.2M14 10.2h1.2a2.4 2.4 0 0 1 0 4.9H13.7l3.4 2.7" fill="none" stroke="var(--on-brand)" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </Part>
      </g>
    </Svg>
  );
}

// Folded map, middle panel red.
export function PlacesIcon(props) {
  return (
    <Svg size={32} {...props}>
      <path d="M10.3 5.2v18.3l-5.2 3A1.4 1.4 0 0 1 3 25.3V10a2 2 0 0 1 1-1.7z" />
      <path d="M21.7 8.5v18.3l5.3-3.1a2 2 0 0 0 1-1.7V6.7a1.4 1.4 0 0 0-2.1-1.2z" />
      <Part from="0, 3px">
        <path d="M12.2 5.2 19.8 8.5v18.3l-7.6-3.3z" />
      </Part>
    </Svg>
  );
}
