"use client";

import Image from "next/image";
import Link from "next/link";

import AccountMenu from "../auth/AccountMenu";

// Phone top bar: logo and the profile menu (Settings, Log out).
export default function Navbar() {
  return (
    <header className="sticky top-0 z-50 bg-chrome pt-[env(safe-area-inset-top)] lg:hidden">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <Image src="/logo.svg" alt="" width={36} height={36} priority unoptimized className="size-9 shrink-0" />
          <span className="truncate text-[17px] font-bold tracking-tight text-on-chrome">
            CMA Delivery
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
