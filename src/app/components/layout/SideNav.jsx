"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FiPlus } from "react-icons/fi";

import AccountMenu from "../auth/AccountMenu";
import { AccountsIcon, DuesIcon, HotelsIcon, PlacesIcon, ShopIcon } from "../dashboard/QuickIcons";
import { cn } from "../ui/kit";
import { CustomersIcon, HomeIcon, OrdersIcon, ReportsIcon, RouteIcon } from "./TabIcons";

// Desktop only (lg and up): the whole app menu in a charcoal sidebar, in place
// of the phone's top bar and bottom bar.
const groups = [
  {
    title: "Daily work",
    items: [
      { label: "Home", href: "/", icon: HomeIcon, exact: true },
      { label: "Orders", href: "/deliveries", icon: OrdersIcon },
      { label: "Route", href: "/today", icon: RouteIcon },
      { label: "Customers", href: "/customers", icon: CustomersIcon },
      { label: "Dues by area", href: "/dues", icon: DuesIcon },
    ],
  },
  {
    title: "Business",
    items: [
      { label: "Hotels", href: "/hotels", icon: HotelsIcon },
      { label: "Accounts", href: "/accounts", icon: AccountsIcon },
      { label: "Tell the shop", href: "/summary", icon: ShopIcon },
      { label: "Reports", href: "/reports", icon: ReportsIcon },
      { label: "Places", href: "/places", icon: PlacesIcon },
    ],
  },
];

const isActive = (pathname, item) => {
  if (item.exact) return pathname === item.href;
  if (item.href === "/deliveries") {
    return pathname === "/deliveries" || (pathname?.startsWith("/deliveries/") && pathname !== "/deliveries/new");
  }
  return pathname === item.href || pathname?.startsWith(`${item.href}/`);
};

export default function SideNav() {
  const pathname = usePathname();
  const onNew = pathname === "/deliveries/new";

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-chrome text-on-chrome-muted lg:flex">
      <Link href="/" className="flex items-center gap-3 px-5 pb-5 pt-6">
        <Image src="/logo.svg" alt="" width={40} height={40} priority unoptimized className="size-10 shrink-0" />
        <span className="text-lg font-bold tracking-tight text-on-chrome">CMA Delivery</span>
      </Link>

      <div className="px-4">
        <Link
          href="/deliveries/new"
          className={cn(
            "flex h-12 items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-on-brand shadow-lg transition hover:bg-brand-hover active:scale-[0.98]",
            onNew && "ring-2 ring-white/30",
          )}
        >
          <FiPlus size={20} strokeWidth={2.75} />
          New delivery
        </Link>
      </div>

      <nav aria-label="Main" className="mt-5 flex-1 space-y-5 overflow-y-auto px-3">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-on-chrome-muted/60">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(pathname, item);

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      // Icon cut-outs take the colour of the row behind them.
                      style={{ "--cut": active ? "color-mix(in srgb, white 10%, var(--chrome))" : "var(--chrome)" }}
                      className={cn(
                        "mod relative flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition",
                        active ? "bg-white/10 text-on-chrome" : "hover:bg-white/5 hover:text-on-chrome",
                      )}
                    >
                      {/* Red marker on the open page (the 10% accent). */}
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-full bg-brand transition-opacity",
                          active ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <span className="shrink-0"><Icon size={23} /></span>
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="flex items-center gap-2 border-t border-white/10 px-4 py-4">
        <AccountMenu up />
        <span className="ml-1 text-sm">Account</span>
      </div>
    </aside>
  );
}
