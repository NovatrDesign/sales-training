"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

type ShellState = { collapsed: boolean; drawerOpen: boolean; toggle: () => void; closeDrawer: () => void };
const Ctx = createContext<ShellState>({ collapsed: false, drawerOpen: false, toggle: () => {}, closeDrawer: () => {} });
export const useShell = () => useContext(Ctx);

/**
 * Responsive sidebar (Handoff §3): ≥1280 full sidebar (toggle collapses to rail); 1024–1279 icon
 * rail; <1024 overlay drawer opened from the toggle.
 */
export function ShellProvider({ portal, children }: { portal: "trainee" | "trainer" | "admin"; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    document.documentElement.dataset.portal = portal; // so portalled modals pick up the theme
    return () => {
      document.documentElement.dataset.portal = "trainee"; // sign-in and other pages outside the shell
    };
  }, [portal]);
  useEffect(() => setDrawerOpen(false), [pathname]);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("lms:sidebar-collapsed") === "1");
    } catch {}
  }, []);

  const toggle = () => {
    if (window.matchMedia("(max-width: 1023px)").matches) setDrawerOpen((o) => !o);
    else
      setCollapsed((c) => {
        try {
          localStorage.setItem("lms:sidebar-collapsed", c ? "0" : "1");
        } catch {}
        return !c;
      });
  };
  return <Ctx.Provider value={{ collapsed, drawerOpen, toggle, closeDrawer: () => setDrawerOpen(false) }}>{children}</Ctx.Provider>;
}
