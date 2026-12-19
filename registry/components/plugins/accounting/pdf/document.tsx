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
  lineQuantityParts,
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
  letterhead: { marginBottom: 24 },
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
    paddingVertical: 7,
    borderBottomWidth: 0.5,
    borderBottomColor: "#d0d3d5",
  },
  header: { fontSize: 9, fontWeight: 700, paddingVertical: 7, marginTop: 16 },
  cell: { width: "14%", paddingLeft: 7, textAlign: "right" },
  description: { paddingRight: 5 },
  quantity: { textAlign: "left", width: "18%" },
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
  const descriptionWidth = showLineTax ? 26 : 40;
  const descriptionStyle = [style.description, { width: `${descriptionWidth}%` }];
  const quantities = c.lines.map((line) => lineQuantityParts(line, document.locale));
  // Keep one divider for the whole document, allowing more room for large numbers.
  const valueWidth = Math.max(36, ...quantities.map(({ value }) => value.length * 5.6));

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
        {c.notes && (
          <View>
            <Text style={style.heading} minPresenceAhead={16}>
              {l.notes}
            </Text>
            <Text>{c.notes}</Text>
          </View>
        )}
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
            <View key={i} wrap={wrap}>
              {line.section && c.lines[i - 1]?.section !== line.section && (
                <Text
                  minPresenceAhead={30}
                  style={{
                    fontWeight: 700,
                    backgroundColor: "#f1f3f5",
                    color: "#26323d",
                    padding: 6,
                    marginTop: 5,
                  }}
                >
                  {line.section}
                </Text>
              )}
              <View style={style.row}>
                <Text
                  style={
                    line.section ? [...descriptionStyle, { paddingLeft: 14 }] : descriptionStyle
                  }
                  orphans={3}
                  widows={3}
                >
                  {title}

                  {detail.length > 0 && (
                    <Text style={style.lineContext}>{"\n" + detail.join("\n")}</Text>
                  )}
                </Text>
                <View style={[...quantityStyle, { flexDirection: "row" }]}>
                  <Text style={{ width: valueWidth, textAlign: "right" }}>
                    {quantities[i].value}
                  </Text>
                  <Text style={{ flex: 1, paddingLeft: 4 }}>{quantities[i].unit}</Text>
                </View>
                {[
                  formatAmount(line.priceMinor),
                  decimal.format(line.discountBps / 100) + "%",
                  ...(showLineTax ? [decimal.format(line.taxBps / 100) + "%"] : []),
                  formatAmount(lineAmounts(line).net),
                ].map((v, j) => (
                  <Text key={j} style={style.cell}>
                    {v}
                  </Text>
                ))}
              </View>
            </View>
          );
        })}
        <View style={[style.totals, { width: `${100 - descriptionWidth}%` }]} wrap={false}>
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
        {c.terms && (
          <View>
            <Text style={style.heading} minPresenceAhead={16}>
              {l.terms}
            </Text>
            <Text>{c.terms}</Text>
          </View>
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
  draft,
  offer,
  labels,
  logo,
}: {
  draft?: boolean;
  offer: IssuedOffer;
  labels?: Partial<OfferLabels>;
  logo?: string;
}) {
  return (
    <AccountingDocument
      draft={draft}
      document={offer}
      labels={draft ? { ...labels, issued: labels?.offer ?? offerLabels.offer } : labels}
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
