// Home module icons: solid shapes in the logo's two colours. The body is ink,
// the one part that tells what the module is about is brand red (.mod-part)
// and is the only part that moves (globals.css, "Home modules").
// `--from` is where that part comes from, in icon units.
// The bottom bar (TabIcons.jsx) draws its icons with the same pieces.

// Details cut out of the solid shapes: the colour of the tile behind.
export const CUT = "var(--cut, var(--surface))";

export function Svg({ size = 32, children }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="currentColor" overflow="visible" aria-hidden="true">
      {children}
    </svg>
  );
}

export const Part = ({ from, children }) => (
  <g className="mod-part" style={{ "--from": from }}>
    {children}
  </g>
);

// Parcel box with a red lid.
export function OrdersIcon(props) {
  return (
    <Svg {...props}>
      <path d="M6 14h20v10a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 6 24z" />
      <rect x="12" y="17.5" width="8" height="2.6" rx="1.3" fill={CUT} />
      <Part from="0, -3px">
        <rect x="3.5" y="5" width="25" height="7.2" rx="2.4" />
      </Part>
    </Svg>
  );
}

// Serving dome over a red plate.
export function HotelsIcon(props) {
  return (
    <Svg {...props}>
      <circle cx="16" cy="6.4" r="2.3" />
      <path d="M4.8 21.2a11.2 11.2 0 0 1 22.4 0z" />
      <path d="M9.4 18a7.2 7.2 0 0 1 4.4-4.4" fill="none" stroke={CUT} strokeWidth="2" strokeLinecap="round" />
      <Part from="0, 3px">
        <rect x="2.8" y="23.4" width="26.4" height="4" rx="2" />
      </Part>
    </Svg>
  );
}

// Wallet with a red note.
export function AccountsIcon(props) {
  return (
    <Svg {...props}>
      <Part from="0, 4px">
        <rect x="7" y="4" width="17" height="12" rx="2.4" />
      </Part>
      <rect x="3.5" y="9.6" width="25" height="18" rx="4.2" stroke={CUT} strokeWidth="1.6" paintOrder="stroke" />
      <path d="M29.5 15.4h-6.6a3.2 3.2 0 0 0 0 6.4h6.6z" fill={CUT} />
      <circle cx="23.3" cy="18.6" r="1.5" />
    </Svg>
  );
}

// The shop front under its red awning.
export function ShopIcon(props) {
  return (
    <Svg {...props}>
      <path d="M6 17.4h20v7a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" />
      <path d="M17.6 27.4v-4.8a1.4 1.4 0 0 1 1.4-1.4h2a1.4 1.4 0 0 1 1.4 1.4v4.8z" fill={CUT} />
      <Part from="0, -3px">
        <path d="M8 4.5h16a2 2 0 0 1 1.9 1.3L29 12.4a3.25 3.25 0 0 1-6.5 0 3.25 3.25 0 0 1-6.5 0 3.25 3.25 0 0 1-6.5 0 3.25 3.25 0 0 1-6.5 0l3.1-6.6A2 2 0 0 1 8 4.5z" />
      </Part>
    </Svg>
  );
}

// Map pin holding a red rupee coin.
export function DuesIcon(props) {
  return (
    <Svg {...props}>
      <g transform="translate(-2 0)">
        <path d="M16 2.6A11 11 0 0 0 5 13.6c0 7 7.3 12.9 9.9 14.9a1.8 1.8 0 0 0 2.2 0c2.6-2 9.9-7.9 9.9-14.9A11 11 0 0 0 16 2.6z" />
        <circle cx="16" cy="13.5" r="8" fill={CUT} />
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
    <Svg {...props}>
      <path d="M10.3 5.2v18.3l-5.2 3A1.4 1.4 0 0 1 3 25.3V10a2 2 0 0 1 1-1.7z" />
      <path d="M21.7 8.5v18.3l5.3-3.1a2 2 0 0 0 1-1.7V6.7a1.4 1.4 0 0 0-2.1-1.2z" />
      <Part from="0, 3px">
        <path d="M12.2 5.2 19.8 8.5v18.3l-7.6-3.3z" />
      </Part>
    </Svg>
  );
}
