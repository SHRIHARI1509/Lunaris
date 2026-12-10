import type { LucideIcon } from "lucide-react";
import {
  Activity,
  CheckSquare,
  Compass,
  FileBarChart2,
  FlaskConical,
  Globe,
  Home,
  Settings,
  ShieldAlert,
} from "lucide-react";

export interface NavItemSpec {
  id: string;
  label: string;
  shortLabel: string;
  href: string;
  description: string;
  icon: LucideIcon;
  group: "core" | "mission" | "system";
}

export const PRIMARY_NAV_ITEMS: NavItemSpec[] = [
  {
    id: "overview",
    label: "Overview",
    shortLabel: "Overview",
    href: "/",
    description: "Planetary intelligence entry & recent analyses",
    icon: Home,
    group: "core",
  },
  {
    id: "explorer",
    label: "Lunar Explorer",
    shortLabel: "Explorer",
    href: "/explorer",
    description: "Interactive Moon globe, 2D regional & 3D DEM terrain",
    icon: Globe,
    group: "core",
  },
  {
    id: "analysis",
    label: "Analysis Studio",
    shortLabel: "Analysis",
    href: "/analysis",
    description: "Guided upload, inference runner & boulder catalogue",
    icon: FlaskConical,
    group: "core",
  },
  {
    id: "hazards",
    label: "Hazard Intelligence",
    shortLabel: "Hazards",
    href: "/hazards",
    description: "Dynamic hazard thresholds, terrain, uncertainty & evidence",
    icon: ShieldAlert,
    group: "core",
  },
  {
    id: "mission",
    label: "Mission Planner",
    shortLabel: "Mission",
    href: "/mission",
    description: "SE(2) landing sites, footprint geometry & rover A*",
    icon: Compass,
    group: "mission",
  },
  {
    id: "simulation",
    label: "Simulation Lab",
    shortLabel: "Simulation",
    href: "/simulation",
    description: "Monte Carlo / Sobol dispersion & baseline comparisons",
    icon: Activity,
    group: "mission",
  },
  {
    id: "verification",
    label: "Verification Studio",
    shortLabel: "Verify",
    href: "/verification",
    description: "Human adjudication queue, polygon editor & revisions",
    icon: CheckSquare,
    group: "mission",
  },
  {
    id: "reports",
    label: "Reports & Exports",
    shortLabel: "Reports",
    href: "/reports",
    description: "SHA-256 sealed scientific bundles & provenance",
    icon: FileBarChart2,
    group: "system",
  },
  {
    id: "settings",
    label: "Settings",
    shortLabel: "Settings",
    href: "/settings",
    description: "Theme, experience level, motion & system info",
    icon: Settings,
    group: "system",
  },
];
