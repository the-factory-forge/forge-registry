"use client";
import {
  AccountingDirectory,
  type DirectoryControls,
} from "@/components/plugins/accounting/directory";
import { offerLabels, type OfferLabels } from "@/components/plugins/accounting/offers/labels";
import {
  offerDefaultSort,
  offerSortFields,
  offerStatuses,
  formatOfferNumber,
  type OfferStatus,
  type OfferRow,
} from "@/components/plugins/accounting/offers/model";
import { StatusBadge } from "@/components/plugins/customers/ui";
const offerStatusClass = {
  draft: "bg-muted text-muted-foreground",
  pending: "bg-status-pending text-status-pending-foreground",
  accepted: "bg-status-success text-status-success-foreground",
  declined: "bg-status-canceled text-status-canceled-foreground",
};

export function OfferBadge({ status, labels }: { status: OfferStatus; labels: OfferLabels }) {
  return (
    <StatusBadge
      value={status}
      options={offerStatuses.map((value) => ({ value, label: labels[value] }))}
      label={labels.status}
      className={offerStatusClass[status]}
      successMessage=""
      errorMessage=""
    />
  );
}

export interface OffersListProps extends DirectoryControls<
  OfferStatus,
  (typeof offerSortFields)[number]
> {
  rows: readonly OfferRow[];
  getOfferHref: (id: string) => string;
  labels?: Partial<OfferLabels>;
}
export function OffersList(props: OffersListProps) {
  const l = { ...offerLabels, ...props.labels };
  return (
    <AccountingDirectory
      {...props}
      labels={l}
      getDocumentHref={props.getOfferHref}
      directoryKey="offers"
      sortFields={offerSortFields}
      defaultSort={offerDefaultSort}
      fieldLabels={l}
      endDateField="validUntil"
      options={offerStatuses.map((value) => ({
        value,
        label: l[value],
        className: offerStatusClass[value],
      }))}
      badge={(status) => <OfferBadge status={status} labels={l} />}
      formatNumber={formatOfferNumber}
    />
  );
}
