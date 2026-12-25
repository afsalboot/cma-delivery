// Pieces every app icon is drawn with (32 x 32 grid). Used by icons.jsx (the
// general set) and by QuickIcons.jsx / TabIcons.jsx (Home modules and menus).
//
// <Part> / <PartLine> is the telling part of an icon. Its colour comes from CSS
// (.mod-part, .mod-line in globals.css): brand red in the menus and in neutral
// places marked "icon-duo", otherwise the same colour as the rest of the icon,
// so icons on coloured buttons and labels stay one colour.
// Details are real holes (evenodd), so icons work on any background.

/** Solid icon. */
export function Svg({ size = "1em", children, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="currentColor" fillRule="evenodd" overflow="visible" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

/** Line icon: arrows, plus, tick. strokeWidth is in 24-grid units, like the old set. */
export function LineSvg({ size = "1em", strokeWidth = 2.5, children, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={(strokeWidth * 4) / 3}
      strokeLinecap="round"
      strokeLinejoin="round"
      overflow="visible"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

/** `from`: where the part moves to and from in the menu animations, in icon units. */
export const Part = ({ from, children }) => (
  <g className="mod-part" stroke="none" style={from ? { "--from": from } : undefined}>
    {children}
  </g>
);

export const PartLine = ({ d }) => (
  <path className="mod-line" d={d} strokeWidth="3.3" strokeLinecap="round" strokeLinejoin="round" />
);

/** Path data for a rounded rectangle and a circle, to combine or cut out. */
export const box = (x, y, w, h, r = Math.min(w, h) / 2) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
export const disc = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
