import { createFileRoute, Outlet } from "@tanstack/react-router";

import { BlogsPreviewProvider } from "@/showroom/blogs/blogs-preview";
import { getShowroomBlogsMock } from "@/showroom/shared-categories";

export const Route = createFileRoute("/_blogs")({
  gcTime: 0,
  context: () => ({ blogsMock: getShowroomBlogsMock() }),
  component: () => (
    <BlogsPreviewProvider>
      <Outlet />
    </BlogsPreviewProvider>
  ),
});
