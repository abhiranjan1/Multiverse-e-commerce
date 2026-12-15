"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface SidebarItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

function isActivePath(pathname: string | null, href: string) {
  if (!pathname) return false;
  if (href === "/admin" || href === "/vendor") return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
}

export default function Sidebar({ title, items }: { title: string; items: SidebarItem[] }) {
  const pathname = usePathname();

  return (
    <aside className="sidebar">
      <p className="sidebar-section-label">{title}</p>
      <nav className="stack gap-1">
        {items.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <Link key={item.href} href={item.href} className={`sidebar-link ${active ? "sidebar-link-active" : ""}`}>
              <span className="sidebar-icon">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

// Icons used to live here as a plain exported object, but exporting
// non-component values from a "use client" module (this file) breaks
// Next's static export ("Could not find the module ... in the React
// Client Manifest"). They now live in components/SidebarIcons.tsx, a
// plain server-safe module — import Icons from there directly, not from
// this file (a re-export here would hit the exact same bug, since this
// whole module is still marked "use client").
