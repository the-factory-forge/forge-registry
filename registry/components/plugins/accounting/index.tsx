import type { ComponentType, ReactNode } from "react";

import { Link, type LinkProps } from "@/components/link";
import { cn } from "@/components/utils/cn";
export * from "@/components/plugins/accounting/offers";
export * from "@/components/plugins/accounting/invoices/model";
export * from "@/components/plugins/accounting/invoices/list";
export * from "@/components/plugins/accounting/invoices/detail";
export * from "@/components/plugins/accounting/invoices/editor";
export * from "@/components/plugins/accounting/invoices/labels";
export interface AccountingProps {
  section: "offers" | "invoices";
  hrefs: { offers: string; invoices: string };
  children: ReactNode;
  labels?: Partial<{ accounting: string; offers: string; invoices: string }>;
  linkComponent?: ComponentType<LinkProps>;
}
export function Accounting({
  section,
  hrefs,
  children,
  labels,
  linkComponent: A = Link,
}: AccountingProps) {
  const l = { accounting: "Accounting", offers: "Offers", invoices: "Invoices", ...labels };
  return (
    <div className="min-w-0 space-y-4">
      <nav aria-label={l.accounting} className="flex overflow-x-auto border-b border-border">
        {(["offers", "invoices"] as const).map((key) => (
          <A
            key={key}
            href={hrefs[key]}
            aria-current={section === key ? "page" : undefined}
            className={cn(
              "shrink-0 border-b-2 border-transparent px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
              section === key && "border-primary text-primary",
            )}
          >
            {l[key]}
          </A>
        ))}
      </nav>
      {children}
    </div>
  );
}
