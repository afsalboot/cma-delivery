"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PlusIcon } from "@/app/components/ui/icons";

import useKeyboardOpen from "@/hooks/useKeyboardOpen";

import { cn } from "../ui/kit";
import { CustomersIcon, HomeIcon, OrdersIcon, ReportsIcon } from "./TabIcons";

const menus = [
  // `also`: pages without their own tab light up their parent tab.
  {
    label: "Home",
    href: "/",
    icon: HomeIcon,
    also: ["/dues", "/summary", "/hotels", "/places", "/today", "/settings"],
  },
  { label: "Orders", href: "/deliveries", icon: OrdersIcon },
  { label: "New delivery", href: "/deliveries/new", icon: PlusIcon, featured: true },
  { label: "Customers", href: "/customers", icon: CustomersIcon },
  { label: "Reports", href: "/reports", icon: ReportsIcon, also: ["/accounts"] },
];

const isActive = (pathname, menu) => {
  if (menu.href === "/") {
    return (
      pathname === "/" ||
      menu.also.some(
        (path) => pathname === path || pathname?.startsWith(`${path}/`),
      )
    );
  }

  if (menu.href === "/deliveries") {
    return (
      pathname === "/deliveries" ||
      (pathname?.startsWith("/deliveries/") && pathname !== "/deliveries/new")
    );
  }

  return (
    pathname === menu.href ||
    pathname?.startsWith(`${menu.href}/`) ||
    menu.also?.some((path) => pathname?.startsWith(path))
  );
};

// Full-screen pages where the bar steps aside: New delivery (Save bar),
// Settings, and the hotels section (list, and each hotel with its own action bar).
export const hidesBottomBar = (pathname) =>
  pathname === "/deliveries/new" || pathname === "/settings" || /^\/hotels(\/[^/]+)?$/.test(pathname || "");

export default function BottomBar() {
  const pathname = usePathname();
  const keyboardOpen = useKeyboardOpen();

  // New delivery: the + button keeps its burst animation before the bar leaves.
  const onNewPage = pathname === "/deliveries/new";
  const fullScreen = hidesBottomBar(pathname);
  // The keyboard covers the bottom of the screen; free that space for the form too.
  const hidden = keyboardOpen || fullScreen;
  // Counts taps on +; each tap replays the spin and the burst of dots.
  const [burst, setBurst] = useState(0);
  // Confetti that spreads over the screen after the burst.
  const [confetti, setConfetti] = useState(null);

  useEffect(() => {
    if (!confetti) return undefined;
    const timer = setTimeout(() => setConfetti(null), 1900);
    return () => clearTimeout(timer);
  }, [confetti]);

  const handlePlusTap = (event) => {
    setBurst((count) => count + 1);

    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const rect = event.currentTarget
      .querySelector("span")
      ?.getBoundingClientRect();
    if (!rect) return;

    const reach = Math.max(window.innerWidth, window.innerHeight);
    setConfetti({
      id: Date.now(),
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      pieces: Array.from({ length: 36 }, (_, index) => {
        // Mostly upward (the button sits at the bottom), fanned across the screen.
        const angle = (-180 + Math.random() * 180) * (Math.PI / 180);
        const distance = reach * (0.35 + Math.random() * 0.6);
        const size = 8 + Math.random() * 8;

        return {
          dx: Math.cos(angle) * distance,
          dy: Math.sin(angle) * distance,
          rotate: Math.round(Math.random() * 540 - 270),
          size,
          round: index % 3 === 0,
          // Same red as the + button.
          color: "var(--brand)",
          // Leaves the button together with the dot burst, a few at a time.
          delay: Math.random() * 0.08,
        };
      }),
    });
  };

  // Lets CSS drop bottom-pinned UI (the Save bar) while the bar is away.
  useEffect(() => {
    const root = document.documentElement;

    if (fullScreen) {
      root.dataset.bar = "hidden";
    } else {
      delete root.dataset.bar;
    }

    return () => {
      delete root.dataset.bar;
    };
  }, [fullScreen]);

  const activeIndex = menus.findIndex(
    (menu) => !menu.featured && isActive(pathname, menu),
  );

  return (
    <>
      {confetti && (
        <div
          key={confetti.id}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
        >
          {confetti.pieces.map((piece, index) => (
            <span
              key={index}
              className={cn(
                "particle",
                piece.round ? "rounded-full" : "rounded-[2px]",
              )}
              style={{
                "--x": `${confetti.x}px`,
                "--y": `${confetti.y}px`,
                "--dx": `${piece.dx}px`,
                "--dy": `${piece.dy}px`,
                "--r": `${piece.rotate}deg`,
                "--d": `${piece.delay}s`,
                width: piece.size,
                height: piece.round ? piece.size : piece.size * 0.55,
                background: piece.color,
              }}
            />
          ))}
        </div>
      )}
      <nav
        aria-label="Main"
        aria-hidden={hidden || undefined}
        inert={hidden || undefined}
        className={cn(
          "fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.625rem)] z-40 mx-auto max-w-md lg:hidden rounded-[1.75rem] border border-line bg-surface/90 shadow-lg backdrop-blur-xl transition-[translate,opacity] duration-300 ease-out motion-reduce:transition-none",
          hidden &&
            "pointer-events-none translate-y-[calc(100%+2rem)] opacity-0",
          // Opening New delivery: wait for the + burst to finish before sliding away
          // (the form focuses the name box, so the keyboard opens at the same time).
          onNewPage && "delay-300",
        )}
      >
        <div className="relative grid h-16 grid-cols-5 items-center px-1.5">
          {/* Green bubble that slides to the open tab. */}
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-y-2 left-1.5 w-[calc((100%-0.75rem)/5)] px-1 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.34,1.4,0.64,1)] motion-reduce:transition-none",
              activeIndex < 0 && "opacity-0",
            )}
            style={{
              transform: `translateX(${Math.max(activeIndex, 0) * 100}%)`,
            }}
          >
            <span className="block h-full w-full rounded-2xl bg-brand-soft" />
          </span>

          {menus.map((menu) => {
            const Icon = menu.icon;
            const active = isActive(pathname, menu);

            if (menu.featured) {
              return (
                <Link
                  key={menu.href}
                  href={menu.href}
                  aria-label={menu.label}
                  aria-current={active ? "page" : undefined}
                  onClick={handlePlusTap}
                  className="relative z-10 flex justify-center"
                >
                  <span
                    className={cn(
                      "plus-glow relative -mt-7 grid size-14 place-items-center rounded-full border-4 border-app bg-brand text-on-brand shadow-lg transition duration-300 active:scale-90",
                      active && "bg-brand-hover",
                    )}
                  >
                    <span
                      key={burst}
                      className={cn(
                        "grid place-items-center",
                        burst > 0 && "plus-spin",
                      )}
                    >
                      <Icon size={26} strokeWidth={2.75} />
                    </span>

                    {/* Dots that burst out of the button on tap. */}
                    {burst > 0 && (
                      <span
                        key={`dots-${burst}`}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                      >
                        {Array.from({ length: 8 }, (_, index) => (
                          <span
                            key={index}
                            className="burst-dot"
                            style={{ "--a": `${index * 45}deg` }}
                          />
                        ))}
                      </span>
                    )}
                  </span>
                </Link>
              );
            }

            return (
              <Link
                key={menu.href}
                href={menu.href}
                aria-label={menu.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative z-10 flex h-full flex-col items-center justify-center transition-colors duration-300 active:scale-95",
                  active ? "text-ink" : "text-muted hover:text-ink",
                )}
              >
                {/* Re-mounted when the tab opens so its icon animation (tab-anim) plays again. */}
                <span
                  key={active ? "on" : "off"}
                  className={cn(
                    "grid place-items-center",
                    active && "tab-anim",
                  )}
                >
                  <Icon size={active ? 24 : 27} />
                </span>
                <span
                  className={cn(
                    "overflow-hidden text-[11px] font-bold leading-tight tracking-tight text-brand-text max-[359px]:text-[10px] transition-all duration-300",
                    active ? "mt-0.5 max-h-4 opacity-100" : "max-h-0 opacity-0",
                  )}
                >
                  {menu.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
