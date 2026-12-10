"use client";

import React, { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { CommandPalette, type PaletteCommand } from "@/components/command/CommandPalette";
import { InspectorDrawer } from "@/components/shell/InspectorDrawer";
import { SidebarNav } from "@/components/shell/SidebarNav";
import { TopBar } from "@/components/shell/TopBar";
import { PRIMARY_NAV_ITEMS } from "@/components/shell/navConfig";
import { useWorkspaceStore } from "@/stores/workspaceStore";

export function AppShell({
  title,
  subtitle,
  topBarActions,
  inspectorTitle = "Contextual Inspector",
  inspectorSubtitle,
  inspectorContent,
  noPadding = false,
  children,
}: {
  title: string;
  subtitle?: string;
  topBarActions?: React.ReactNode;
  inspectorTitle?: string;
  inspectorSubtitle?: string;
  inspectorContent?: React.ReactNode;
  noPadding?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    reducedMotionPref,
    experienceLevel,
    setExperienceLevel,
    commandPaletteOpen,
    setCommandPaletteOpen,
    inspectorOpen,
    setInspectorOpen,
  } = useWorkspaceStore();

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-reduced-motion", reducedMotionPref);
  }, [reducedMotionPref]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commandPaletteOpen, setCommandPaletteOpen]);

  const commands = useMemo<PaletteCommand[]>(() => {
    const navCmds: PaletteCommand[] = PRIMARY_NAV_ITEMS.map((item) => ({
      id: `nav:${item.id}`,
      label: `Go to ${item.label}`,
      category: "Navigation",
      keywords: item.description,
      run: () => router.push(item.href),
    }));
    return [
      ...navCmds,
      {
        id: "nav:legacy-workspace",
        label: "Open Legacy Unified Workspace",
        category: "Navigation",
        keywords: "workspace fallback",
        run: () => router.push("/workspace"),
      },
      {
        id: "pref:theme",
        label: `Switch to ${theme === "dark" ? "Light" : "Dark"} Theme`,
        category: "Appearance",
        run: toggleTheme,
      },
      {
        id: "mode:guided",
        label: "Switch to Guided Experience",
        category: "Experience",
        run: () => setExperienceLevel("guided"),
      },
      {
        id: "mode:professional",
        label: "Switch to Professional Experience",
        category: "Experience",
        run: () => setExperienceLevel("professional"),
      },
      {
        id: "mode:presentation",
        label: "Enter Presentation Mode",
        category: "Experience",
        run: () => setExperienceLevel("presentation"),
      },
    ];
  }, [router, theme, toggleTheme, setExperienceLevel]);

  return (
    <div
      className={
        experienceLevel === "presentation"
          ? "presentation-mode flex h-screen w-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]"
          : "flex h-screen w-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]"
      }
    >
      <SidebarNav />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar title={title} subtitle={subtitle} actions={topBarActions} />
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main className={noPadding ? "relative min-w-0 flex-1 overflow-hidden" : "min-w-0 flex-1 overflow-y-auto p-6"}>
            {children}
          </main>
          <InspectorDrawer
            open={inspectorOpen && Boolean(inspectorContent)}
            title={inspectorTitle}
            subtitle={inspectorSubtitle}
            onClose={() => setInspectorOpen(false)}
          >
            {inspectorContent}
          </InspectorDrawer>
        </div>
      </div>
      <CommandPalette
        open={commandPaletteOpen}
        commands={commands}
        reducedMotion={reducedMotionPref === "reduce"}
        onClose={() => setCommandPaletteOpen(false)}
      />
    </div>
  );
}
