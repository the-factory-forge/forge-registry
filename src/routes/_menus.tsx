import { createFileRoute, Outlet } from "@tanstack/react-router";

import { MenusPreviewProvider } from "@/showroom/menus/menus-preview-provider";

export const Route = createFileRoute("/_menus")({
  component: () => (
    <MenusPreviewProvider>
      <Outlet />
    </MenusPreviewProvider>
  ),
});
