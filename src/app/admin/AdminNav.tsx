"use client";

/** The admin sidebar (a scrolling tab row on phones), highlighting the current page */

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Users, Filter, ImageIcon, Hammer, HardHat, ArrowUpRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/customers", label: "Customers & revenue", icon: Users },
  { href: "/admin/funnel", label: "Funnel & traffic", icon: Filter },
  { href: "/admin/renders", label: "Renders & health", icon: ImageIcon },
  { href: "/admin/leads", label: "Leads & projects", icon: Hammer },
  { href: "/admin/partners", label: "Builder partners", icon: HardHat },
];

export default function AdminNav() {
  const pathname = usePathname() ?? "/admin";
  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  return (
    <nav className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
      <p className="hidden px-3 pb-3 text-[11px] font-bold uppercase tracking-[0.2em] text-terracotta lg:block">Reno Ready · Admin</p>
      {ITEMS.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href}
          className={cn(
            "flex flex-shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
            active(href) ? "bg-charcoal text-white" : "text-charcoal/65 hover:bg-white hover:text-charcoal",
          )}>
          <Icon size={15} strokeWidth={2.25} />
          {label}
          <Pending />
        </Link>
      ))}
      <Link href="/" className="hidden items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold text-charcoal/45 hover:text-charcoal lg:mt-4 lg:flex">
        <ArrowUpRight size={15} /> Back to the site
      </Link>
    </nav>
  );
}

/** A spinner on the link that was just clicked, until its page arrives */
function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <Loader2 size={13} className="ml-auto animate-spin" aria-label="Loading" /> : null;
}
