"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import toast, { resolveValue, ToastBar, useToaster } from "react-hot-toast";

import { swipeAxis, swipeExit, swipeLimit, swipeOffset } from "@/lib/swipe";

const TOAST_OPTIONS = {
  duration: 3500,
  style: {
    background: "var(--surface)",
    border: "1px solid var(--line)",
    borderRadius: "14px",
    color: "var(--ink)",
    boxShadow: "var(--shadow-lg)",
    fontSize: "15px",
    fontWeight: 500,
  },
  success: {
    iconTheme: { primary: "var(--brand)", secondary: "var(--surface)" },
  },
  error: {
    iconTheme: { primary: "var(--danger-solid)", secondary: "var(--surface)" },
  },
};

const POSITION = "top-center";
const GAP = 8;
const AWAY = {
  left: "translate3d(-110vw, 0, 0)",
  right: "translate3d(110vw, 0, 0)",
  up: "translate3d(0, -160%, 0)",
};

/**
 * One toast. It follows the finger, fades as it goes, and is cleared by a swipe
 * left, right or up (or a quick flick); let go early and it springs back.
 * Its time doesn't run out while a finger is on it. Buttons in it still work:
 * only a real swipe is kept from counting as a tap.
 */
function SwipeToast({ item, onHold, onRelease, children }) {
  const node = useRef(null);
  const drag = useRef(null);
  const swiped = useRef(false); // the click that ends a swipe must not press a button
  // Which showing was swiped away: the same toast can be shown again later.
  const [gone, setGone] = useState(null); // { shownAt, way }
  const away = gone?.shownAt === item.createdAt ? gone.way : null;

  const paint = (transform, opacity, transition) => {
    const style = node.current?.style;
    if (!style) return;
    style.transform = transform;
    style.opacity = opacity;
    style.transition = transition;
  };

  const down = (event) => {
    if (drag.current || !item.visible || (event.pointerType === "mouse" && event.button !== 0)) return;
    swiped.current = false;
    drag.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      axis: null,
      offset: { x: 0, y: 0 },
      size: { width: node.current.offsetWidth, height: node.current.offsetHeight },
      last: { at: event.timeStamp, x: event.clientX, y: event.clientY },
      velocity: 0,
      past: false,
    };
    onHold();
  };

  const move = (event) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.startX;
    const dy = event.clientY - d.startY;

    if (!d.axis) {
      d.axis = swipeAxis(dx, dy);
      if (!d.axis) return;
      swiped.current = true;
      node.current.setPointerCapture?.(event.pointerId);
    }

    const time = event.timeStamp - d.last.at;
    if (time > 0) {
      const step = d.axis === "x" ? event.clientX - d.last.x : event.clientY - d.last.y;
      d.velocity = d.velocity * 0.4 + (step / time) * 0.6;
      d.last = { at: event.timeStamp, x: event.clientX, y: event.clientY };
    }

    d.offset = swipeOffset(d.axis, dx, dy);
    const { x, y } = d.offset;
    const moved = d.axis === "x" ? Math.abs(x) : Math.max(0, -y);
    const limit = swipeLimit(d.axis, d.size);
    const past = moved >= limit;
    // A light tick when letting go would clear it.
    if (past && !d.past && event.pointerType !== "mouse") navigator.vibrate?.(8);
    d.past = past;
    paint(`translate3d(${x}px, ${y}px, 0)`, String(Math.max(0.5, 1 - (moved / limit) * 0.2)), "none");
  };

  const end = (event) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    onRelease();
    if (!d.axis) return;

    // A finger that stopped before letting go is not a flick.
    const velocity = event.timeStamp - d.last.at > 80 ? 0 : d.velocity;
    const way = event.type === "pointercancel" ? null : swipeExit(d.axis, d.offset, velocity, d.size);
    if (way) {
      setGone({ shownAt: item.createdAt, way });
      toast.dismiss(item.id);
    } else {
      paint("", "", "transform 380ms cubic-bezier(.2,1.4,.4,1), opacity 200ms ease-out");
    }
  };

  // Taken away while held (e.g. the undo time ran out): count it as let go.
  useEffect(() => {
    if (item.visible || !drag.current) return;
    drag.current = null;
    onRelease();
  }, [item.visible, onRelease]);

  // Leave the way it was swiped; when shown again, start from its normal place.
  useEffect(() => {
    if (!away) {
      paint("", "", "");
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    paint(still ? node.current.style.transform : AWAY[away], "0", "transform 260ms ease-out, opacity 220ms ease-out");
  }, [away, item.createdAt]);

  return (
    <div
      ref={node}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onClickCapture={(event) => {
        if (!swiped.current) return;
        swiped.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      className={`touch-none select-none ${item.visible ? "pointer-events-auto cursor-grab active:cursor-grabbing" : ""}`}
    >
      {children(Boolean(away))}
    </div>
  );
}

/** Places a toast under the ones above it, and tells the list how tall it is. */
function ToastPlace({ id, offset, front, onHeight, children }) {
  const measure = useCallback(
    (el) => {
      if (!el) return undefined;
      const update = () => onHeight(id, el.offsetHeight);
      update();
      const observer = new ResizeObserver(update);
      observer.observe(el);
      return () => observer.disconnect();
    },
    [id, onHeight],
  );

  return (
    <div
      ref={measure}
      className="absolute inset-x-0 top-0 flex justify-center transition-transform duration-[230ms] ease-[cubic-bezier(.21,1.02,.73,1)] motion-reduce:transition-none"
      style={{ transform: `translateY(${offset}px)`, zIndex: front ? 1 : 0 }}
    >
      {children}
    </div>
  );
}

/**
 * The app's toasts: react-hot-toast keeps the list, drawn here so that every
 * toast can be swiped away.
 */
export default function AppToaster() {
  const { toasts, handlers } = useToaster(TOAST_OPTIONS);
  const { startPause, endPause, updateHeight, calculateOffset } = handlers;
  const anyVisible = toasts.some((item) => item.visible);

  // A toast that goes away under the finger or mouse (e.g. its Undo button)
  // can't say "released", and the ones after it would stay on screen forever.
  useEffect(() => {
    if (!anyVisible) endPause();
  }, [anyVisible, endPause]);

  return (
    <div
      className="pointer-events-none fixed inset-x-4 z-[9999]"
      style={{ top: "calc(env(safe-area-inset-top) + 64px)" }}
      onPointerEnter={(event) => event.pointerType === "mouse" && startPause()}
      onPointerLeave={(event) => event.pointerType === "mouse" && endPause()}
    >
      {toasts.map((item) => (
        <ToastPlace
          key={item.id}
          id={item.id}
          offset={calculateOffset(item, { gutter: GAP, defaultPosition: POSITION })}
          front={item.visible}
          onHeight={updateHeight}
        >
          <SwipeToast item={item} onHold={startPause} onRelease={endPause}>
            {(swipedAway) =>
              item.type === "custom" ? (
                resolveValue(item.message, item)
              ) : (
                // Swiped away: it leaves with the finger, not with the usual exit.
                <ToastBar
                  toast={swipedAway ? { ...item, style: { ...item.style, animation: "none" } } : item}
                  position={POSITION}
                />
              )
            }
          </SwipeToast>
        </ToastPlace>
      ))}
    </div>
  );
}
