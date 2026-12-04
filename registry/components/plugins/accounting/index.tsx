import type { ComponentType, ReactNode } from "react";

import type { LinkProps } from "@/components/link";
import { Tabs } from "@/components/tabs";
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
export function Accounting({ section, hrefs, children, labels, linkComponent }: AccountingProps) {
  const l = { accounting: "Accounting", offers: "Offers", invoices: "Invoices", ...labels };
  return (
    <div className="min-w-0 space-y-4">
      <Tabs
        label={l.accounting}
        value={section}
        linkComponent={linkComponent}
        items={(["offers", "invoices"] as const).map((value) => ({
          value,
          label: l[value],
          href: hrefs[value],
        }))}
      />
      {children}
    </div>
  );
}
