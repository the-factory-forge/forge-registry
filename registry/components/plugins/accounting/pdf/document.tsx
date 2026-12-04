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
    paddingVertical: 5,
    borderBottomWidth: 0.5,
    borderBottomColor: "#aaaaaa",
  },
  cell: { width: "14%", paddingLeft: 5, textAlign: "right" },
  description: { width: "32%", paddingRight: 5 },
  summary: { textAlign: "right", marginTop: 5 },
  footer: { position: "absolute", bottom: 20, right: 40, fontSize: 9 },
});
function AccountingDocument({
  document,
  labels: overrides,
  logo,
  formatNumber,
  frozenTotals,
}: {
  document: IssuedOffer;
  frozenTotals?: AccountingTotals;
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
          {l.issued} {formatNumber(document.number)}
        </Text>
        <Text style={style.heading}>{c.title}</Text>
        <Text>
          {l.date} · {date(c.date)}
        </Text>
        <Text>
          {l.validUntil} · {date(c.validUntil)}
        </Text>
        <View style={style.row} minPresenceAhead={25}>
          {[
            l.description,
            l.quantity,
            `${l.price} (${document.currency})`,
            l.discount,
            l.tax,
            `${l.net} (${document.currency})`,
          ].map((v, i) => (
            <Text key={v} style={i === 0 ? style.description : style.cell}>
              {v}
            </Text>
          ))}
        </View>
        {c.lines.map((line, i) => (
          <View key={i} style={style.row}>
            <Text style={style.description}>
              {line.section && line.section + "\n"}
              {line.description}
            </Text>
            {[
              lineQuantity(line, document.locale),
              formatAmount(line.priceMinor),
              decimal.format(line.discountBps / 100) + "%",
              decimal.format(line.taxBps / 100) + "%",
              formatAmount(lineAmounts(line).net),
            ].map((v, j) => (
              <Text key={j} style={style.cell}>
                {v}
              </Text>
            ))}
          </View>
        ))}
        <View wrap={false}>
          {totals.discount > 0 && (
            <Text style={style.summary}>
              {l.globalDiscount} {decimal.format((c.pricing?.discountBps ?? 0) / 100)}% −
              {money(totals.discount)}
            </Text>
          )}
          <Text style={style.summary}>
            {l.net} {money(totals.net)}
          </Text>
          {totals.taxes.map((t) => (
            <Text key={t.rate} style={style.summary}>
              {l.taxAmount} {decimal.format(t.rate / 100)}% {money(t.amount)}
            </Text>
          ))}
          {totals.adjustment !== 0 && (
            <Text style={style.summary}>
              {l.adjustment} {totals.adjustment > 0 ? "+" : ""}
              {money(totals.adjustment)}
            </Text>
          )}
          <Text style={style.summary}>
            {l.gross} {money(totals.gross)}
          </Text>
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
}: {
  invoice: IssuedInvoice;
  labels?: Partial<InvoiceLabels>;
  logo?: string;
}) {
  return (
    <AccountingDocument
      document={{ ...invoice, roundFinal: true, content: invoiceEditorValues(invoice.content) }}
      frozenTotals={invoice.totals}
      formatNumber={formatInvoiceNumber}
      labels={invoiceDocumentLabels({ ...invoiceLabels, ...labels })}
      logo={logo}
    />
  );
}
