"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FiBarChart2,
  FiHome,
  FiPackage,
  FiPlus,
  FiUsers,
} from "react-icons/fi";

import useKeyboardOpen from "@/hooks/useKeyboardOpen";

import { cn } from "../ui/kit";

const menus = [
  // `also`: pages without their own tab light up their parent tab.
  { label: "Home", href: "/", icon: FiHome, also: ["/dues", "/summary", "/hotels", "/places", "/today"] },
  { label: "Orders", href: "/deliveries", icon: FiPackage },
  { label: "New order", href: "/deliveries/new", icon: FiPlus, featured: true },
  { label: "Customers", href: "/customers", icon: FiUsers },
  { label: "Reports", href: "/reports", icon: FiBarChart2, also: ["/accounts"] },
];

const isActive = (pathname, menu) => {
  if (menu.href === "/") {
    return pathname === "/" || menu.also.some((path) => pathname === path || pathname?.startsWith(`${path}/`));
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

export default function BottomBar() {
  const pathname = usePathname();
  const keyboardOpen = useKeyboardOpen();

  // The keyboard covers the bottom of the screen; free that space for the form.
  if (keyboardOpen) {
    return null;
  }

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg"
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-1">
        {menus.map((menu) => {
          const Icon = menu.icon;
          const active = isActive(pathname, menu);

          if (menu.featured) {
            return (
              <Link
                key={menu.href}
                href={menu.href}
                aria-label={menu.label}
                className="flex flex-col items-center justify-center gap-0.5"
              >
                <span
                  className={cn(
                    "grid h-10 w-14 place-items-center rounded-2xl bg-brand text-on-brand shadow-card transition active:scale-95",
                    active && "ring-4 ring-brand/25",
                  )}
                >
                  <Icon size={22} strokeWidth={2.5} />
                </span>
                <span className="text-[11px] font-semibold text-brand-text">New</span>
              </Link>
            );
          }

          return (
            <Link
              key={menu.href}
              href={menu.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-full flex-col items-center justify-center gap-1 transition",
                active ? "text-brand-text" : "text-subtle hover:text-ink",
              )}
            >
              <span
                className={cn(
                  "grid h-7 w-12 place-items-center rounded-full transition",
                  active && "bg-brand-soft",
                )}
              >
                <Icon size={20} strokeWidth={active ? 2.5 : 2} />
              </span>
              <span className={cn("text-[11px]", active ? "font-bold" : "font-medium")}>
                {menu.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
