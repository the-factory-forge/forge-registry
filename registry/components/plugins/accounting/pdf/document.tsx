import {
  Document,
  Font,
  Image as PdfImage,
  Page,
  Text,
  View,
  StyleSheet,
} from "@react-pdf/renderer";

import {
  invoiceDocumentLabels,
  invoiceLabels,
  type InvoiceLabels,
} from "@/components/plugins/accounting/invoices/labels";
import {
  invoiceEditorValues,
  formatInvoiceNumber,
  type IssuedInvoice,
} from "@/components/plugins/accounting/invoices/model";
import { offerLabels, type OfferLabels } from "@/components/plugins/accounting/offers/labels";
import {
  lineAmounts,
  lineQuantity,
  type AccountingTotals,
  documentTotals,
  recipientAddressLines,
  formatOfferNumber,
  moneyFormatter,
  type IssuedOffer,
} from "@/components/plugins/accounting/offers/model";
import {
  liberationSansRegular,
  liberationSansBold,
} from "@/components/plugins/accounting/pdf/fonts";

Font.register({
  family: "Liberation Sans",
  fonts: [
    { src: "data:font/ttf;base64," + liberationSansRegular },
    { src: "data:font/ttf;base64," + liberationSansBold, fontWeight: 700 },
  ],
});

const style = StyleSheet.create({
  // Inherited numeric line height compounds when ReactPDF relayouts the dynamic footer.
  page: { padding: 40, paddingBottom: 50, fontSize: 10, fontFamily: "Liberation Sans" },
  letterhead: { marginBottom: 32 },
  logo: {
    width: 148,
    height: 44,
    objectFit: "contain",
    objectPosition: "left center",
    marginBottom: 9,
  },
  sender: { width: "48%" },
  senderName: { fontWeight: 700 },
  recipient: { alignSelf: "flex-end", width: "43%", marginTop: 14 },
  title: { fontSize: 22, marginBottom: 14 },
  heading: { fontSize: 12, fontWeight: 700, marginTop: 14, marginBottom: 5 },
  row: {
    flexDirection: "row",
    paddingVertical: 9,
    borderBottomWidth: 0.5,
    borderBottomColor: "#d0d3d5",
  },
  header: { fontSize: 9, fontWeight: 700, paddingVertical: 7, marginTop: 16 },
  cell: { width: "14%", paddingLeft: 7, textAlign: "right" },
  description: { paddingRight: 12 },
  quantity: { textAlign: "left" },
  lineTitle: { fontWeight: 700 },
  lineContext: { fontSize: 9, color: "#50565b" },
  totals: { alignSelf: "flex-end", paddingLeft: 7, marginTop: 18 },
  summary: { flexDirection: "row", justifyContent: "space-between", marginTop: 7 },
  summaryLabel: { flex: 1, paddingRight: 12 },
  summaryAmount: { textAlign: "right" },
  total: {
    borderTopWidth: 1,
    borderTopColor: "#50565b",
    paddingTop: 9,
    marginTop: 10,
    fontSize: 12,
    fontWeight: 700,
  },
  footer: { position: "absolute", bottom: 20, right: 40, fontSize: 9 },
});
function AccountingDocument({
  document,
  labels: overrides,
  logo,
  formatNumber,
  frozenTotals,
  draft,
}: {
  document: IssuedOffer;
  frozenTotals?: AccountingTotals;
  draft?: boolean;
  logo?: string;
  formatNumber: (number: number) => string;
  labels?: Partial<OfferLabels>;
}) {
  const l = { ...offerLabels, ...overrides };
  const { recipient: r, content: c } = document;
  const { format: money, formatAmount } = moneyFormatter(document.currency, document.locale);
  const decimal = new Intl.NumberFormat(document.locale, { maximumFractionDigits: 3 });
  const date = (value: string) =>
    new Intl.DateTimeFormat(document.locale, { dateStyle: "medium", timeZone: "UTC" }).format(
      new Date(value + "T00:00:00Z"),
    );
  const totals =
    frozenTotals ?? documentTotals(c.lines, document.currency, c.pricing ?? !!document.roundFinal);
  const showLineTax = new Set(c.lines.map((line) => line.taxBps)).size > 1;
  const descriptionStyle = [style.description, { width: showLineTax ? "30%" : "44%" }];
  const quantityStyle = [style.cell, style.quantity];
  return (
    <Document
      title={c.title}
      author={document.issuer}
      creationDate={new Date(document.issuedAt)}
      modificationDate={new Date(document.issuedAt)}
    >
      <Page size="A4" style={style.page}>
        <View style={style.letterhead}>
          {logo && <PdfImage src={logo} style={style.logo} />}
          <View style={style.sender}>
            <Text style={style.senderName}>{document.issuer}</Text>
            {document.issuerAddress && <Text>{document.issuerAddress}</Text>}
          </View>
          <View style={style.recipient}>
            {recipientAddressLines(r).map((line, i) => (
              <Text key={i}>{line}</Text>
            ))}
          </View>
        </View>
        <Text style={style.title}>
          {l.issued}
          {draft ? " · " + l.draft : " " + formatNumber(document.number)}
        </Text>
        <Text style={style.heading}>{c.title}</Text>
        <Text>
          {l.date} · {date(c.date)}
        </Text>
        <Text>
          {l.validUntil} · {date(c.validUntil)}
        </Text>
        <View style={[style.row, style.header]} minPresenceAhead={45}>
          {[
            l.description,
            l.quantity,
            `${l.price} (${document.currency})`,
            l.discount,
            ...(showLineTax ? [l.tax] : []),
            `${l.net} (${document.currency})`,
          ].map((v, i) => (
            <Text key={v} style={i === 0 ? descriptionStyle : i === 1 ? quantityStyle : style.cell}>
              {v}
            </Text>
          ))}
        </View>
        {c.lines.map((line, i) => {
          const [title, ...detail] = line.description.split(/\r?\n/);
          const text = line.description + "\n" + (line.section ?? "");
          // Keep bounded short rows intact; long or newline-heavy text must remain paginable.
          const wrap = text.length > 500 || text.split("\n").length > 10;
          return (
            <View key={i} style={style.row} wrap={wrap}>
              <Text style={descriptionStyle} orphans={3} widows={3}>
                <Text style={style.lineTitle}>{title}</Text>
                {line.section && <Text style={style.lineContext}>{"\n" + line.section}</Text>}
                {detail.length > 0 && (
                  <Text style={style.lineContext}>{"\n" + detail.join("\n")}</Text>
                )}
              </Text>
              {[
                lineQuantity(line, document.locale),
                formatAmount(line.priceMinor),
                decimal.format(line.discountBps / 100) + "%",
                ...(showLineTax ? [decimal.format(line.taxBps / 100) + "%"] : []),
                formatAmount(lineAmounts(line).net),
              ].map((v, j) => (
                <Text key={j} style={j === 0 ? quantityStyle : style.cell}>
                  {v}
                </Text>
              ))}
            </View>
          );
        })}
        <View style={[style.totals, { width: showLineTax ? "70%" : "56%" }]} wrap={false}>
          {totals.discount > 0 && (
            <View style={style.summary}>
              <Text style={style.summaryLabel}>
                {l.globalDiscount.replace(/\s*\(%\)$/, "")}:{" "}
                {decimal.format((c.pricing?.discountBps ?? 0) / 100)}%
              </Text>
              <Text style={style.summaryAmount}>−{money(totals.discount)}</Text>
            </View>
          )}
          <View style={style.summary}>
            <Text style={style.summaryLabel}>{l.net}</Text>
            <Text style={style.summaryAmount}>{money(totals.net)}</Text>
          </View>
          {totals.taxes.map((t) => (
            <View key={t.rate} style={style.summary}>
              <Text style={style.summaryLabel}>
                {l.taxAmount} {decimal.format(t.rate / 100)}%
              </Text>
              <Text style={style.summaryAmount}>{money(t.amount)}</Text>
            </View>
          ))}
          {totals.adjustment !== 0 && (
            <View style={style.summary}>
              <Text style={style.summaryLabel}>{l.adjustment}</Text>
              <Text style={style.summaryAmount}>
                {totals.adjustment > 0 ? "+" : ""}
                {money(totals.adjustment)}
              </Text>
            </View>
          )}
          <View style={[style.summary, style.total]}>
            <Text style={style.summaryLabel}>{l.gross}</Text>
            <Text style={style.summaryAmount}>{money(totals.gross)}</Text>
          </View>
        </View>
        {[
          [l.terms, c.terms],
          [l.notes, c.notes],
        ].map(
          ([heading, value]) =>
            value && (
              <View key={heading}>
                <Text style={style.heading} minPresenceAhead={16}>
                  {heading}
                </Text>
                <Text>{value}</Text>
              </View>
            ),
        )}
        <Text
          fixed
          style={style.footer}
          render={({ pageNumber, totalPages }) => pageNumber + " / " + totalPages}
        />
      </Page>
    </Document>
  );
}

export function OfferDocument({
  offer,
  labels,
  logo,
}: {
  offer: IssuedOffer;
  labels?: Partial<OfferLabels>;
  logo?: string;
}) {
  return (
    <AccountingDocument
      document={offer}
      labels={labels}
      logo={logo}
      formatNumber={formatOfferNumber}
    />
  );
}
export function InvoiceDocument({
  invoice,
  labels,
  logo,
  draft,
}: {
  invoice: IssuedInvoice;
  draft?: boolean;
  labels?: Partial<InvoiceLabels>;
  logo?: string;
}) {
  return (
    <AccountingDocument
      document={{ ...invoice, roundFinal: true, content: invoiceEditorValues(invoice.content) }}
      frozenTotals={invoice.totals}
      draft={draft}
      formatNumber={formatInvoiceNumber}
      labels={invoiceDocumentLabels({ ...invoiceLabels, ...labels })}
      logo={logo}
    />
  );
}
