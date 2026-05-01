import QRCode from "react-qr-code";
import { formatCurrency } from "@/lib/formatCurrency";
import type { ThermalReceiptModel } from "@/modules/print/thermalReceiptModel";
import "@/styles/thermal-print.css";

function fmt(amount: number, code: ThermalReceiptModel["currencyCode"]) {
  return formatCurrency(amount, typeof code === "string" ? code : undefined);
}

export function ThermalReceipt(props: ThermalReceiptModel) {
  const widthClass = props.paperWidthMm === 58 ? "thermal-w-58" : "thermal-w-80";
  const qrPayload = props.saleId;
  const itemsSum = props.items.reduce((acc, row) => acc + row.lineTotal, 0);
  const hasTaxBreakdown = props.taxLines.length > 0;

  return (
    <article className={`thermal-sheet ${widthClass}`} lang="es">
      <div className="thermal-logo-wrap">
        {props.logoUrl ? (
          <img src={props.logoUrl} alt="" referrerPolicy="no-referrer" />
        ) : (
          <div className="thermal-logo-fallback">{props.companyName}</div>
        )}
      </div>

      {props.logoUrl ? <p className="thermal-center thermal-title">{props.companyName}</p> : null}
      <p className="thermal-center thermal-muted">{props.documentTitle}</p>
      <p className="thermal-center thermal-muted">
        {[props.branchName, props.addressLine?.trim()].filter(Boolean).join(" · ")}
      </p>
      {props.phoneLine && <p className="thermal-center thermal-muted">Tel. {props.phoneLine}</p>}
      {props.companyRnc && <p className="thermal-center thermal-muted">RNC / NIF: {props.companyRnc}</p>}
      <p className="thermal-center thermal-meta">{props.printedAtLabel}</p>

      <hr className="thermal-divider" />

      {props.isFiscalReceipt && props.customer ? (
        <section>
          <p className="thermal-title thermal-center">Cliente (factura)</p>
          <p className="thermal-center">{props.customer.name}</p>
          {props.customer.fiscalId && (
            <p className="thermal-center thermal-muted">Fiscal: {props.customer.fiscalId}</p>
          )}
          {props.customer.address && <p className="thermal-muted thermal-center">{props.customer.address}</p>}
          {props.customer.phone && <p className="thermal-muted thermal-center">Tel. {props.customer.phone}</p>}
          <hr className="thermal-divider" />
        </section>
      ) : null}

      <table className="thermal-table">
        <thead>
          <tr>
            <th className="thermal-col-qty">Cant</th>
            <th className="thermal-col-desc">Descripción</th>
            <th className="thermal-col-price">Precio</th>
            <th className="thermal-col-total">Total</th>
          </tr>
        </thead>
        <tbody>
          {props.items.map((row, idx) => (
            <tr key={`${row.description}-${idx}`}>
              <td className="thermal-col-qty">{String(row.qty)}</td>
              <td className="thermal-col-desc">{row.description}</td>
              <td className="thermal-col-price">{fmt(row.unitPrice, props.currencyCode)}</td>
              <td className="thermal-col-total">{fmt(row.lineTotal, props.currencyCode)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="thermal-totals">
        {!hasTaxBreakdown ? (
          <div className="thermal-totals-row">
            <span>Subtotal</span>
            <strong>{fmt(itemsSum, props.currencyCode)}</strong>
          </div>
        ) : null}
        {hasTaxBreakdown ? (
          <div className="thermal-totals-row">
            <span>Total venta</span>
            <strong>{fmt(itemsSum, props.currencyCode)}</strong>
          </div>
        ) : null}
        {hasTaxBreakdown ? (
          <p className="thermal-muted thermal-center thermal-meta">
            Impuesto sobre total cobrado (referencia fiscal)
          </p>
        ) : null}
        {props.taxLines.map((tl) => (
          <div className="thermal-totals-row" key={tl.label}>
            <span>{tl.label}</span>
            <strong>{fmt(tl.amount, props.currencyCode)}</strong>
          </div>
        ))}
        <div className="thermal-totals-row thermal-totals-grand">
          <span>TOTAL</span>
          <strong>{fmt(props.grandTotal, props.currencyCode)}</strong>
        </div>
      </div>

      {props.paymentMethodLabel ? (
        <p className="thermal-center thermal-meta" style={{ marginTop: "6px" }}>
          Pago: {props.paymentMethodLabel}
        </p>
      ) : null}

      <footer className="thermal-footer">
        {props.footerWatermark ? (
          <p
            className="thermal-center thermal-title"
            style={{
              letterSpacing: "0.12em",
              fontSize: "10px",
              color: "#b91c1c",
              border: "1px dashed #991b1b",
              padding: "4px 6px",
              marginBottom: "8px",
              fontWeight: 800
            }}
          >
            {props.footerWatermark}
          </p>
        ) : null}
        <p>¡Gracias por su compra!</p>
        <p className="thermal-meta">ID venta · {props.saleId}</p>
        <div className="thermal-qr">
          <QRCode value={qrPayload} size={props.paperWidthMm === 58 ? 88 : 104} level="M" bgColor="#FFFFFF" fgColor="#000000" />
        </div>
      </footer>
    </article>
  );
}
