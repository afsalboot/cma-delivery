// The app's icon set: solid shapes with one telling part, drawn on the pieces in
// iconBase.jsx. Arrows, plus and tick stay simple bold lines. Every icon takes
// size (default: text size), className and style.

import { HotelsIcon, OrdersIcon } from "../dashboard/QuickIcons";
import { CustomersIcon, HomeIcon as HouseIcon, ReportsIcon, RouteIcon } from "../layout/TabIcons";
import { LineSvg as BaseLineSvg, Part, PartLine, Svg as BaseSvg, box, disc } from "./iconBase";

// In the menus the telling part is always red. Here it follows the place the
// icon is in: red inside "icon-duo", else the icon's own colour.
const plain = (Drawing) =>
  function PlainIcon({ size = "1em", style, ...props }) {
    return <Drawing size={size} style={{ "--icon-default": "currentColor", ...style }} {...props} />;
  };

const Svg = plain(BaseSvg);
const LineSvg = plain(BaseLineSvg);

// Shapes shared by two icons.
const TICK = "M22.9 11.1a1.7 1.7 0 0 1 0 2.4l-8 8a1.7 1.7 0 0 1-2.4 0l-3.8-3.8a1.7 1.7 0 0 1 2.4-2.4l2.6 2.6 6.8-6.8a1.7 1.7 0 0 1 2.4 0z";
const DOC = "M9.5 2.8h7v7.7a3 3 0 0 0 3 3H26v12.2a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 6 25.7V6.3a3.5 3.5 0 0 1 3.5-3.5z";
const FOLD = "M19 3.4l6.4 7.6H20a1 1 0 0 1-1-1z";

export const AlertCircleIcon = (props) => (
  <Svg {...props}>
    <path d={disc(16, 16, 13) + box(14.4, 8.5, 3.2, 9.5) + disc(16, 22.5, 1.9)} />
  </Svg>
);

export const AlertTriangleIcon = (props) => (
  <Svg {...props}>
    <path d={`M13.2 4.6a3.2 3.2 0 0 1 5.6 0L29 23a3.2 3.2 0 0 1-2.8 4.8H5.8A3.2 3.2 0 0 1 3 23z${box(14.5, 10.5, 3, 8.5)}${disc(16, 23, 1.8)}`} />
  </Svg>
);

export const ArrowDownIcon = (props) => (
  <LineSvg {...props}>
    <path d="M16 5.5v21M7 17.5l9 9 9-9" />
  </LineSvg>
);

export const ArrowDownLeftIcon = (props) => (
  <LineSvg {...props}>
    <path d="M24.5 7.5l-17 17M7.5 11.5v13h13" />
  </LineSvg>
);

export const ArrowDownRightIcon = (props) => (
  <LineSvg {...props}>
    <path d="M7.5 7.5l17 17M24.5 11.5v13h-13" />
  </LineSvg>
);

export const ArrowLeftIcon = (props) => (
  <LineSvg {...props}>
    <path d="M26.5 16h-21M14.5 7l-9 9 9 9" />
  </LineSvg>
);

export const ArrowRightIcon = (props) => (
  <LineSvg {...props}>
    <path d="M5.5 16h21M17.5 7l9 9-9 9" />
  </LineSvg>
);

export const ArrowUpIcon = (props) => (
  <LineSvg {...props}>
    <path d="M16 26.5v-21M7 14.5l9-9 9 9" />
  </LineSvg>
);

export const ArrowUpRightIcon = (props) => (
  <LineSvg {...props}>
    <path d="M7.5 24.5l17-17M11.5 7.5h13v13" />
  </LineSvg>
);

export const BellIcon = (props) => (
  <Svg {...props}>
    <path d="M16 2.8a8.5 8.5 0 0 0-8.5 8.5c0 5-1.5 7.2-3 8.8A1.7 1.7 0 0 0 5.7 23h20.6a1.7 1.7 0 0 0 1.2-2.9c-1.5-1.6-3-3.8-3-8.8A8.5 8.5 0 0 0 16 2.8z" />
    <Part><path d="M11.8 25.4h8.4a4.2 4.2 0 0 1-8.4 0z" /></Part>
  </Svg>
);

export const BookOpenIcon = (props) => (
  <Svg {...props}>
    <path d="M14.8 8.5C12 6 7.5 5 3.8 5.2a1.5 1.5 0 0 0-1.3 1.5v16.6A1.5 1.5 0 0 0 4 24.8c3.5 0 7.5.8 10.8 3z" />
    <Part><path d="M17.2 8.5C20 6 24.5 5 28.2 5.2a1.5 1.5 0 0 1 1.3 1.5v16.6a1.5 1.5 0 0 1-1.5 1.5c-3.5 0-7.5.8-10.8 3z" /></Part>
  </Svg>
);

export const CalendarIcon = (props) => (
  <Svg {...props}>
    <path d={`M3.5 14.2h25v11.3A3.5 3.5 0 0 1 25 29H7a3.5 3.5 0 0 1-3.5-3.5z${box(8.2, 18.5, 3.6, 3.6, 1)}${box(14.2, 18.5, 3.6, 3.6, 1)}${box(20.2, 18.5, 3.6, 3.6, 1)}`} />
    <Part><path d="M8.5 4.8V4a1.7 1.7 0 0 1 3.4 0v.8h8.2V4a1.7 1.7 0 0 1 3.4 0v.8H25a3.5 3.5 0 0 1 3.5 3.5v3.4h-25V8.3A3.5 3.5 0 0 1 7 4.8z" /></Part>
  </Svg>
);

export const CheckIcon = (props) => (
  <LineSvg {...props}>
    <path d="M5.5 17l7 7 14-15" />
  </LineSvg>
);

export const CheckCircleIcon = (props) => (
  <Svg {...props}>
    <path d={disc(16, 16, 13) + TICK} />
  </Svg>
);

export const CheckSquareIcon = (props) => (
  <Svg {...props}>
    <path d={box(3.5, 3.5, 25, 25, 6) + TICK} />
  </Svg>
);

export const ChevronDownIcon = (props) => (
  <LineSvg {...props}>
    <path d="M7 12l9 9 9-9" />
  </LineSvg>
);

export const ChevronLeftIcon = (props) => (
  <LineSvg {...props}>
    <path d="M20 7l-9 9 9 9" />
  </LineSvg>
);

export const ChevronRightIcon = (props) => (
  <LineSvg {...props}>
    <path d="M12 7l9 9-9 9" />
  </LineSvg>
);

export const ClockIcon = (props) => (
  <Svg {...props}>
    <path d={`${disc(16, 16, 13)}M14.5 8.5a1.5 1.5 0 0 1 3 0v6.7l4.2 2.5a1.5 1.5 0 0 1-1.5 2.6l-5-3a1.5 1.5 0 0 1-.7-1.3z`} />
  </Svg>
);

export const CopyIcon = (props) => (
  <Svg {...props}>
    <path d={box(11, 11, 18, 18, 3.5)} />
    <Part><path d="M21 8.5v-2A3.5 3.5 0 0 0 17.5 3h-11A3.5 3.5 0 0 0 3 6.5v11A3.5 3.5 0 0 0 6.5 21h2v-9A3.5 3.5 0 0 1 12 8.5z" /></Part>
  </Svg>
);

export const CornerUpLeftIcon = (props) => (
  <LineSvg {...props}>
    <path d="M12 5.5 4.5 13l7.5 7.5M5.5 13H19a8 8 0 0 1 8 8v5.5" />
  </LineSvg>
);

export const CreditCardIcon = (props) => (
  <Svg {...props}>
    <path d={`M3 15h26v8.5a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z${box(7, 20, 7, 2.6)}`} />
    <Part><path d="M7 4.5h18a4 4 0 0 1 4 4v4H3v-4a4 4 0 0 1 4-4z" /></Part>
  </Svg>
);

export const Edit2Icon = (props) => (
  <Svg {...props}>
    <g transform="rotate(45 16 16)"><path d="M12 9.3h8v13.2l-3.1 6.6a1 1 0 0 1-1.8 0L12 22.5z" /><Part><path d="M14 1.5h4a2 2 0 0 1 2 2v3.3h-8V3.5a2 2 0 0 1 2-2z" /></Part></g>
  </Svg>
);

export const Edit3Icon = (props) => (
  <Svg {...props}>
    <g transform="rotate(45 16 16)"><path d="M12 9.3h8v13.2l-3.1 6.6a1 1 0 0 1-1.8 0L12 22.5z" /><Part><path d="M14 1.5h4a2 2 0 0 1 2 2v3.3h-8V3.5a2 2 0 0 1 2-2z" /></Part></g>
    <path d={box(18, 26.2, 11, 3)} />
  </Svg>
);

export const EyeIcon = (props) => (
  <Svg {...props}>
    <path d={`M16 6c6.8 0 11.6 4.8 13.7 8.8a2.6 2.6 0 0 1 0 2.4C27.6 21.2 22.8 26 16 26S4.4 21.2 2.3 17.2a2.6 2.6 0 0 1 0-2.4C4.4 10.8 9.2 6 16 6z${disc(16, 16, 6.4)}`} />
    <Part><circle cx="16" cy="16" r="3.6" /></Part>
  </Svg>
);

export const EyeOffIcon = (props) => (
  <LineSvg {...props}>
    <path d="M4 11.5c3 5.5 7 8 12 8s9-2.5 12-8M16 20v5.5M8.5 17.5 5.5 22M23.5 17.5l3 4.5" />
  </LineSvg>
);

export const FilePlusIcon = (props) => (
  <Svg {...props}>
    <path d={`${DOC}M14.7 16.5h2.6v3h3v2.6h-3v3h-2.6v-3h-3v-2.6h3z`} />
    <Part><path d={FOLD} /></Part>
  </Svg>
);

export const FileTextIcon = (props) => (
  <Svg {...props}>
    <path d={DOC + box(10.5, 17, 11, 2.6) + box(10.5, 22, 7, 2.6)} />
    <Part><path d={FOLD} /></Part>
  </Svg>
);

export const GiftIcon = (props) => (
  <Svg {...props}>
    <path d="M5 18h9.8v11H8.5A3.5 3.5 0 0 1 5 25.5zM17.2 18H27v7.5a3.5 3.5 0 0 1-3.5 3.5h-6.3zM15.5 8.2C9.5 8.2 7.5 7 7.5 5c0-1.5 1-2.7 2.7-2.7 3 0 4.6 3 5.3 5.9zM16.5 8.2c6 0 8-1.2 8-3.2 0-1.5-1-2.7-2.7-2.7-3 0-4.6 3-5.3 5.9z" />
    <Part><path d={box(3, 10, 26, 5.6, 2)} /></Part>
  </Svg>
);

export const GlobeIcon = (props) => (
  <LineSvg {...props}>
    <circle cx="16" cy="16" r="12" />
    <path d="M4 16h24" />
    <PartLine d="M16 4c-7 7-7 17 0 24 7-7 7-17 0-24z" />
  </LineSvg>
);

export const InboxIcon = (props) => (
  <Svg {...props}>
    <path d="M8.2 4.5h15.6a2.5 2.5 0 0 1 2.3 1.6l2.9 8.4h-8.6l-2 3.5h-4.8l-2-3.5H3l2.9-8.4a2.5 2.5 0 0 1 2.3-1.6z" />
    <Part><path d="M3 17.2h7l2 3.5h8l2-3.5h7v6.8a3.5 3.5 0 0 1-3.5 3.5h-19A3.5 3.5 0 0 1 3 24z" /></Part>
  </Svg>
);

export const InfoIcon = (props) => (
  <Svg {...props}>
    <path d={disc(16, 16, 13) + box(14.4, 14, 3.2, 9.5) + disc(16, 9.5, 1.9)} />
  </Svg>
);

export const ListIcon = (props) => (
  <LineSvg {...props}>
    <path d="M13 7h14M13 16h14M13 25h14" />
    <Part><circle cx="6" cy="7" r="2.4" /><circle cx="6" cy="16" r="2.4" /><circle cx="6" cy="25" r="2.4" /></Part>
  </LineSvg>
);

export const LockIcon = (props) => (
  <Svg {...props}>
    <path d={box(5.5, 15, 21, 14, 4) + box(14.5, 19, 3, 6)} />
    <PartLine d="M10.5 11.5V10a5.5 5.5 0 0 1 11 0v1.5" />
  </Svg>
);

export const LogOutIcon = (props) => (
  <Svg {...props}>
    <path d={box(4, 4, 13, 24, 3.5) + disc(12.8, 16, 1.6)} />
    <PartLine d="M21 16h8M25.5 11.7l4 4.3-4 4.3" />
  </Svg>
);

export const MailIcon = (props) => (
  <Svg {...props}>
    <path d="M3 10.6l12 8.6a1.7 1.7 0 0 0 2 0l12-8.6V23a3.5 3.5 0 0 1-3.5 3.5h-19A3.5 3.5 0 0 1 3 23z" />
    <Part><path d="M3.7 7.2A3.5 3.5 0 0 1 6.5 5.5h19a3.5 3.5 0 0 1 2.8 1.7L16 16z" /></Part>
  </Svg>
);

export const MapPinIcon = (props) => (
  <Svg {...props}>
    <path d={`M16 2.6a11 11 0 0 0-11 11c0 7 7.3 12.9 9.9 14.9a1.8 1.8 0 0 0 2.2 0c2.6-2 9.9-7.9 9.9-14.9a11 11 0 0 0-11-11z${disc(16, 13.6, 6)}`} />
    <Part><circle cx="16" cy="13.6" r="3.2" /></Part>
  </Svg>
);

export const Maximize2Icon = (props) => (
  <LineSvg {...props}>
    <path d="M19 5h8v8M26.5 5.5 19 13" />
    <PartLine d="M13 27H5v-8M5.5 26.5 13 19" />
  </LineSvg>
);

export const MessageCircleIcon = (props) => (
  <Svg {...props}>
    <path d={`M16 4c7.5 0 13 4.9 13 11.3s-5.5 11.3-13 11.3c-1.3 0-2.6-.2-3.8-.5l-5.7 2.7a1.3 1.3 0 0 1-1.9-1.4l.9-4.7C3.9 20.7 3 18.1 3 15.3 3 8.9 8.5 4 16 4z${disc(10.5, 15.3, 1.7)}${disc(16, 15.3, 1.7)}${disc(21.5, 15.3, 1.7)}`} />
  </Svg>
);

export const MicIcon = (props) => (
  <LineSvg {...props}>
    <path d="M6 15.5a10 10 0 0 0 20 0M16 25.5V29" />
    <Part><path d={box(11.5, 2, 9, 17.5)} /></Part>
  </LineSvg>
);

export const MinusIcon = (props) => (
  <LineSvg {...props}>
    <path d="M6 16h20" />
  </LineSvg>
);

export const MonitorIcon = (props) => (
  <Svg {...props}>
    <path d={box(3, 4, 26, 18, 3.5)} />
    <Part><path d={box(9.5, 24.8, 13, 3.6)} /></Part>
  </Svg>
);

export const MoonIcon = (props) => (
  <Svg {...props}>
    <path d="M27.5 18.8A12 12 0 1 1 13.2 4.5a1 1 0 0 1 1.2 1.3 9.5 9.5 0 0 0 11.8 11.8 1 1 0 0 1 1.3 1.2z" />
  </Svg>
);

export const MoreVerticalIcon = (props) => (
  <Svg {...props}>
    <circle cx="16" cy="6" r="2.8" />
    <circle cx="16" cy="16" r="2.8" />
    <circle cx="16" cy="26" r="2.8" />
  </Svg>
);

export const PhoneIcon = (props) => (
  <Svg {...props}>
    <path d="M9.9 4H7a3.5 3.5 0 0 0-3.5 3.8C4.6 19 13 27.4 24.2 28.5A3.5 3.5 0 0 0 28 25v-3.3a2.5 2.5 0 0 0-1.9-2.4l-4.3-1.1a2.5 2.5 0 0 0-2.5.8l-1.5 1.8a19 19 0 0 1-6.6-6.6l1.8-1.5a2.5 2.5 0 0 0 .8-2.5l-1.5-4.3A2.5 2.5 0 0 0 9.9 4z" />
    <PartLine d="M20 5a7.5 7.5 0 0 1 7 7" />
  </Svg>
);

export const PieChartIcon = (props) => (
  <Svg {...props}>
    <path d="M14.5 5.5a12 12 0 1 0 12 12h-12z" />
    <Part><path d="M17.5 2.5a12 12 0 0 1 12 12h-12z" /></Part>
  </Svg>
);

export const PlusIcon = (props) => (
  <LineSvg {...props}>
    <path d="M16 5.5v21M5.5 16h21" />
  </LineSvg>
);

export const RefreshCwIcon = (props) => (
  <LineSvg {...props}>
    <path d="M26.7 13.5A11 11 0 0 0 7.3 9.3L4.5 12.5M4.5 5v7.5H12" />
    <PartLine d="M5.3 18.5a11 11 0 0 0 19.4 4.2l2.8-3.2M27.5 27v-7.5H20" />
  </LineSvg>
);

export const RepeatIcon = (props) => (
  <LineSvg {...props}>
    <path d="M21 3.5 26.5 9 21 14.5M25.5 9H10a5 5 0 0 0-5 5v1" />
    <PartLine d="M11 17.5 5.5 23l5.5 5.5M6.5 23H22a5 5 0 0 0 5-5v-1" />
  </LineSvg>
);

export const RotateCcwIcon = (props) => (
  <LineSvg {...props}>
    <path d="M4.8 5v8h8M5.3 13a11.2 11.2 0 1 1-.1 6" />
  </LineSvg>
);

export const RupeeIcon = (props) => (
  <LineSvg {...props}>
    <path d="M8 5h16M8 11.8h16M8.5 5H13a6.9 6.9 0 0 1 0 13.8H8.5L19.5 28" />
  </LineSvg>
);

export const ScissorsIcon = (props) => (
  <LineSvg {...props}>
    <circle cx="8" cy="23.5" r="3.8" />
    <path d="M11 20.8 27 6" />
    <circle className="mod-line" cx="8" cy="8.5" r="3.8" strokeWidth="3.3" />
    <PartLine d="M11 11.2 27 26" />
  </LineSvg>
);

export const SearchIcon = (props) => (
  <LineSvg {...props}>
    <circle cx="14" cy="14" r="8.7" />
    <PartLine d="M21 21l6.5 6.5" />
  </LineSvg>
);

export const SendIcon = (props) => (
  <Svg {...props}>
    <path d="M26.6 3.3 4 11.2a1.6 1.6 0 0 0-.1 3l8.6 3.9z" />
    <Part><path d="M28.7 5.4 13.9 19.5l3.9 8.6a1.6 1.6 0 0 0 3-.1z" /></Part>
  </Svg>
);

export const SettingsIcon = (props) => (
  <Svg {...props}>
    {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => (<path key={turn} d={box(13.4, 1.8, 5.2, 8, 1.6)} transform={`rotate(${turn} 16 16)`} />))}
    <path d={disc(16, 16, 10) + disc(16, 16, 5.4)} />
    <Part><circle cx="16" cy="16" r="3" /></Part>
  </Svg>
);

export const Share2Icon = (props) => (
  <LineSvg {...props}>
    <path d="M11 14.3 21 8.7M11 17.7l10 5.6" />
    <circle cx="8" cy="16" r="4.3" fill="currentColor" stroke="none" />
    <circle cx="24" cy="25" r="4.3" fill="currentColor" stroke="none" />
    <Part><circle cx="24" cy="7" r="4.3" /></Part>
  </LineSvg>
);

export const ShoppingBagIcon = (props) => (
  <Svg {...props}>
    <path d="M6 12.5h20l1.3 12.7a3.5 3.5 0 0 1-3.5 3.8H8.2a3.5 3.5 0 0 1-3.5-3.8z" />
    <PartLine d="M11 9V8a5 5 0 0 1 10 0v1" />
  </Svg>
);

export const ShuffleIcon = (props) => (
  <LineSvg {...props}>
    <path d="M20.5 5H27v6.5M26.5 5.5 5 27" />
    <PartLine d="M20.5 27H27v-6.5M26.5 26.5l-6.5-6.5M5 5l7 7" />
  </LineSvg>
);

export const SlidersIcon = (props) => (
  <LineSvg {...props}>
    <path d="M4.5 10h8M26 10h1.5M4.5 22H6M19.5 22h8" />
    <Part><circle cx="19" cy="10" r="3.9" /><circle cx="12.5" cy="22" r="3.9" /></Part>
  </LineSvg>
);

export const SmartphoneIcon = (props) => (
  <Svg {...props}>
    <path d={`M12 2.5h8a4 4 0 0 1 4 4V20H8V6.5a4 4 0 0 1 4-4z${box(13, 5.5, 6, 2.2)}`} />
    <Part><path d="M8 22.5h16v3a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4z" /></Part>
  </Svg>
);

export const StarIcon = (props) => (
  <LineSvg {...props}>
    <path d="M16 4l3.7 7.6 8.3 1.2-6 5.9 1.4 8.3L16 23.1 8.6 27 10 18.7l-6-5.9 8.3-1.2z" />
  </LineSvg>
);

export const SunIcon = (props) => (
  <LineSvg {...props}>
    <circle cx="16" cy="16" r="6.2" fill="currentColor" stroke="none" />
    <PartLine d="M16 3.5v2M16 26.5v2M3.5 16h2M26.5 16h2M7.2 7.2l1.4 1.4M23.4 23.4l1.4 1.4M7.2 24.8l1.4-1.4M23.4 8.6l1.4-1.4" />
  </LineSvg>
);

export const TagIcon = (props) => (
  <Svg {...props}>
    <path d={`M4 6.5A2.5 2.5 0 0 1 6.5 4h9A3.5 3.5 0 0 1 18 5l9.5 9.5a3.5 3.5 0 0 1 0 5l-8 8a3.5 3.5 0 0 1-5 0L5 18a3.5 3.5 0 0 1-1-2.5z${disc(10.5, 10.5, 2.5)}`} />
  </Svg>
);

export const Trash2Icon = (props) => (
  <Svg {...props}>
    <path d={`M6.8 13.2h18.4L24 26a3.5 3.5 0 0 1-3.5 3.2h-9A3.5 3.5 0 0 1 8 26z${box(11.8, 16.8, 2.4, 8.4)}${box(17.8, 16.8, 2.4, 8.4)}`} />
    <Part><path d="M12.5 2.5h7a1.5 1.5 0 0 1 1.5 1.5v2h5a2.3 2.3 0 0 1 0 4.6H6A2.3 2.3 0 0 1 6 6h5V4a1.5 1.5 0 0 1 1.5-1.5z" /></Part>
  </Svg>
);

export const TrendingUpIcon = (props) => (
  <LineSvg {...props}>
    <path d="M4 23.5l8.5-8.5 5.5 5.5L27 11" />
    <PartLine d="M20 10h8v8" />
  </LineSvg>
);

export const TruckIcon = (props) => (
  <Svg {...props}>
    <path d={box(2, 6, 16.5, 14.5, 2.5)} />
    <circle cx="9" cy="25.3" r="3" />
    <circle cx="24" cy="25.3" r="3" />
    <Part><path d="M20.9 10.5h3.7a2.5 2.5 0 0 1 2.1 1.1l2.9 4.3a2.5 2.5 0 0 1 .4 1.4v3.2h-9.1z" /></Part>
  </Svg>
);

export const TypeIcon = (props) => (
  <LineSvg {...props}>
    <path d="M6 9.5V6h20v3.5M16 6v20M12 26h8" />
  </LineSvg>
);

export const UploadCloudIcon = (props) => (
  <Svg {...props}>
    <path d="M9 26a7 7 0 0 1-.9-13.9 8.5 8.5 0 0 1 16.5 1.6A6.2 6.2 0 0 1 23.5 26zM16 13.5l-5 5.3h3.3V23h3.4v-4.2H21z" />
  </Svg>
);

export const UserIcon = (props) => (
  <Svg {...props}>
    <path d="M4.5 26.8a11.5 9.6 0 0 1 23 0 2.2 2.2 0 0 1-2.2 2.2H6.7a2.2 2.2 0 0 1-2.2-2.2z" />
    <Part><circle cx="16" cy="8.6" r="6.2" /></Part>
  </Svg>
);

export const UserXIcon = (props) => (
  <Svg {...props}>
    <circle cx="13" cy="9" r="5.8" />
    <path d="M2.5 26.8a10.5 9.4 0 0 1 21 0 2.2 2.2 0 0 1-2.2 2.2H4.7a2.2 2.2 0 0 1-2.2-2.2z" />
    <PartLine d="M23 8l6 6M29 8l-6 6" />
  </Svg>
);

export const WifiOffIcon = (props) => (
  <LineSvg {...props}>
    <path d="M4 13a17 17 0 0 1 24 0M9.5 19a9.5 9.5 0 0 1 11-1.7" />
    <circle cx="14.5" cy="25.5" r="2.4" fill="currentColor" stroke="none" />
    <PartLine d="M21.5 22l6 6M27.5 22l-6 6" />
  </LineSvg>
);

export const XIcon = (props) => (
  <LineSvg {...props}>
    <path d="M8 8l16 16M24 8 8 24" />
  </LineSvg>
);

// Menu drawings, for use outside the menus.
export const PackageIcon = plain(OrdersIcon);
export const CoffeeIcon = plain(HotelsIcon);
export const HomeIcon = plain(HouseIcon);
export const UsersIcon = plain(CustomersIcon);
export const BarChart2Icon = plain(ReportsIcon);
export const NavigationIcon = plain(RouteIcon);
