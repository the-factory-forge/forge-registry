import { useState } from "react";

import { AccountingSettings } from "@/components/connectors/accounting-settings";
import {
  accountingIssuer,
  type ConfirmedPayment,
} from "@/components/connectors/accounting-settings/model";
import { Settings } from "@/components/plugins/settings";

import { ShowroomPreview } from "./showroom-preview";
export function SettingsPreview({ billing = false }: { billing?: boolean }) {
  const [company, setCompany] = useState({
    name: "Atelier du Lac",
    street: "Rue du Lac",
    number: "8",
    zip: "1000",
    city: "Lausanne",
    country: "CH",
    email: "info@example.test",
    phone: "+41 21 555 01 10",
  });
  const [payment, setPayment] = useState<ConfirmedPayment | null>(null);
  return (
    <ShowroomPreview notice="Local example. Changes reset on reload.">
      <Settings
        locale="en"
        company={company}
        onSave={async (value) => setCompany(value)}
        initialSection={billing}
        section={{
          label: "Accounting",
          render: (controls) => (
            <AccountingSettings
              controls={controls}
              company={company}
              locale="en"
              payment={payment}
              onSave={async ({ iban, terms }) =>
                setPayment({ ...accountingIssuer(company), iban, terms })
              }
            />
          ),
        }}
      />
    </ShowroomPreview>
  );
}
