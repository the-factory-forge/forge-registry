import {
  SettingsIcon,
  ClipboardCheckIcon,
  BotMessageSquareIcon,
  createLucideIcon,
  Clock3Icon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  FolderKanbanIcon,
  CalculatorIcon,
  HardDriveIcon,
  NewspaperIcon,
  PackageIcon,
  MailIcon,
  ShieldCheckIcon,
  UserRoundIcon,
  UsersIcon,
  UtensilsCrossedIcon,
} from "lucide-react";

const SupportIcon = createLucideIcon("support", [
  [
    "path",
    {
      d: "M3.3 9a8.75 8.75 0 0 1 17.4 0q1.2 0 1.2 1.2v5.1q0 1.2-1.2 1.2h-2.9V9h1a6.9 6.9 0 0 0-13.6 0h1v7.5H3.3q-1.2 0-1.2-1.2v-5.1Q2.1 9 3.3 9Z",
      fill: "currentColor",
      stroke: "none",
      key: "headphones",
    },
  ],
  ["path", { d: "M19.7 16Q18.7 22 14.25 22", strokeWidth: "1", key: "boom" }],
  ["circle", { cx: "14.25", cy: "22", r: "1", fill: "currentColor", stroke: "none", key: "mic" }],
]);

/** Shared plugin identities for titles and host-owned navigation. */
export const pluginIcons = {
  settings: SettingsIcon,
  interventions: ClipboardCheckIcon,
  agents: BotMessageSquareIcon,
  auth: ShieldCheckIcon,
  blogs: NewspaperIcon,
  customers: UserRoundIcon,
  drive: HardDriveIcon,
  employees: UsersIcon,
  timeTracking: Clock3Icon,
  menus: UtensilsCrossedIcon,
  mailing: MailIcon,
  accounting: CalculatorIcon,
  products: PackageIcon,
  projects: FolderKanbanIcon,
  calendar: CalendarRangeIcon,
  reservations: CalendarDaysIcon,
  supports: SupportIcon,
};
