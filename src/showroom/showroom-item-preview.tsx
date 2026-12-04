import type { ReactNode } from "react";

import { LivePreview } from "@/showroom/live-preview";

export function ShowroomItemPreview({
  id,
  title,
  item,
  children,
}: {
  id: string;
  title: string;
  item: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2
        id={id}
        className="mb-3 scroll-mt-[calc(var(--showroom-header-height)+1rem)] text-lg font-semibold"
      >
        {title}
      </h2>
      <LivePreview labelledBy={id} title={title} item={item}>
        {children}
      </LivePreview>
    </section>
  );
}
