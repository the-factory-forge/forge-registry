import {
  BotMessageSquareIcon,
  CircleHelpIcon,
  Clock3Icon,
  CalendarDaysIcon,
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

/** Shared plugin identities for titles and host-owned navigation. */
export const pluginIcons = {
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
  reservations: CalendarDaysIcon,
  supports: CircleHelpIcon,
};
