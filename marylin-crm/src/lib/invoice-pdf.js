/**
 * Module de génération et d'exportation de facture PDF pour Maryline CRM
 * Conçu pour les commandes de la boutique haute couture à Ouagadougou.
 */

import {
  formatCfa,
  formatShortDate,
  getOrderPaymentStatus,
  getPaymentMethodMeta,
  getPaymentStatusMeta,
  inferOrderCourier,
  inferOrderDeliveryZone,
} from './crm-metrics.js'

export function getInvoiceNumber(order) {
  if (!order) return 'FAC-0000'
  const rawNum = order.order_number || String(order.id || '0000')
  return rawNum.startsWith('FAC-') ? rawNum : `FAC-${rawNum}`
}

export function formatInvoiceDate(isoOrDateString) {
  if (!isoOrDateString) {
    return new Date().toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  }
  try {
    const d = new Date(isoOrDateString)
    if (isNaN(d.getTime())) return String(isoOrDateString)
    return d.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  } catch {
    return String(isoOrDateString)
  }
}

export function computeInvoiceCalculations(order) {
  if (!order) {
    return {
      subtotal: 0,
      discountCfa: 0,
      total: 0,
      amountPaid: 0,
      remaining: 0,
      isFullyPaid: false,
      isCod: false,
    }
  }

  const items = Array.isArray(order.items) ? order.items : []
  const subtotal = items.reduce((acc, item) => {
    const qty = Number(item.qty) || 1
    const price = Number(item.unit_price) || 0
    return acc + qty * price
  }, 0)

  const discountCfa = Number(order.discount_cfa) || 0
  const total = Number(order.total) || Math.max(0, subtotal - discountCfa)
  const paymentStatus = getOrderPaymentStatus(order)
  const isFullyPaid = paymentStatus === 'paid' || order.status === 'livree'

  let amountPaid = Number(order.amount_paid) || 0
  if (isFullyPaid) {
    amountPaid = total
  }

  const remaining = isFullyPaid ? 0 : Math.max(0, total - amountPaid)
  const isCod = remaining > 0

  return {
    subtotal: subtotal > 0 ? subtotal : total + discountCfa,
    discountCfa,
    total,
    amountPaid,
    remaining,
    isFullyPaid,
    isCod,
    statusMeta: getPaymentStatusMeta(paymentStatus),
    methodMeta: getPaymentMethodMeta(order.payment_method),
  }
}

export function buildInvoiceWhatsAppShareText(order) {
  if (!order) return ''
  const invoiceNo = getInvoiceNumber(order)
  const calc = computeInvoiceCalculations(order)
  const itemsText = (order.items || [])
    .map((item) => `• ${item.qty || 1}x ${item.product_name} (${item.variant || 'Standard'}) : ${formatCfa((item.qty || 1) * (item.unit_price || 0))}`)
    .join('\n')

  return [
    `✨ *MARYLINE BOUTIQUE OUAGADOUGOU* ✨`,
    `📄 *Facture N° ${invoiceNo}*`,
    `Cliente : ${order.customer_name || 'Cliente'}`,
    `Date : ${formatInvoiceDate(order.created_at || new Date().toISOString())}`,
    ``,
    `*Articles commandés :*`,
    itemsText || '• Confection boutique',
    calc.discountCfa > 0 ? `Remise accordée : -${formatCfa(calc.discountCfa)} (${order.discount_reason || 'Remise VIP'})` : '',
    `*Total net : ${formatCfa(calc.total)}*`,
    calc.remaining > 0
      ? `Acompte versé : ${formatCfa(calc.amountPaid)}\n👉 *Solde à payer à la livraison (COD) : ${formatCfa(calc.remaining)}*`
      : `✅ *Statut : Règlement intégralement encaissé*`,
    ``,
    `📍 Mode : ${order.delivery_method || inferOrderDeliveryZone(order)}`,
    inferOrderCourier(order) ? `🛵 Coursier / Expédition : ${inferOrderCourier(order)}` : '',
    `📞 Boutique Ouaga 2000 : +226 70 00 00 00`,
    `Merci de votre fidélité !`,
  ].filter(Boolean).join('\n')
}

export function generateOrderInvoiceHtml(order, options = {}) {
  const invoiceNo = getInvoiceNumber(order)
  const invoiceDate = formatInvoiceDate(order?.created_at || new Date().toISOString())
  const deliveryDate = order?.expected_date ? formatShortDate(order.expected_date) : 'À convenir'
  const calc = computeInvoiceCalculations(order)
  const zone = inferOrderDeliveryZone(order)
  const courier = inferOrderCourier(order)
  const items = Array.isArray(order?.items) && order.items.length > 0
    ? order.items
    : [{ product_name: 'Article sur mesure boutique', qty: 1, unit_price: calc.total, variant: 'Sur-mesure' }]

  const boutiqueName = options.boutiqueName || 'MARYLINE BOUTIQUE'
  const boutiqueSubtitle = options.boutiqueSubtitle || 'Haute Couture & Prêt-à-Porter Féminin d’Exception'
  const boutiqueAddress = options.boutiqueAddress || 'Avenue Pascal Zagré, Zone Ouaga 2000 · Ouagadougou, Burkina Faso'
  const boutiqueContacts = options.boutiqueContacts || 'Tél / WhatsApp : +226 70 00 00 00 / +226 76 00 00 00 · RCCM : BF-OUA-01-2024-B12'

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Facture_${invoiceNo}_${(order?.customer_name || 'Client').replace(/\s+/g, '_')}</title>
  <style>
    @page {
      size: A4;
      margin: 15mm 15mm 15mm 15mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background-color: #ffffff;
      line-height: 1.45;
      font-size: 13px;
    }
    .print-bar {
      position: sticky;
      top: 0;
      z-index: 100;
      background: #090d16;
      color: #ffffff;
      padding: 12px 20px;
      margin: -24px -24px 24px -24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      box-shadow: 0 4px 14px rgba(0,0,0,0.15);
    }
    .print-btn {
      background: #10b981;
      color: #ffffff;
      font-weight: 600;
      font-size: 13px;
      padding: 8px 18px;
      border: none;
      border-radius: 8px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      transition: background 0.15s ease;
    }
    .print-btn:hover {
      background: #059669;
    }
    .close-btn {
      background: #334155;
      color: #ffffff;
      font-weight: 500;
      font-size: 13px;
      padding: 8px 14px;
      border: none;
      border-radius: 8px;
      cursor: pointer;
    }
    .close-btn:hover {
      background: #475569;
    }
    .container {
      max-width: 800px;
      margin: 0 auto;
    }
    /* Header layout */
    .header-table {
      width: 100%;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .brand-title {
      font-family: Georgia, serif;
      font-size: 26px;
      font-weight: 700;
      letter-spacing: 2.5px;
      color: #0f172a;
      text-transform: uppercase;
      margin: 0;
    }
    .brand-subtitle {
      font-size: 12px;
      font-weight: 600;
      color: #ec4899;
      letter-spacing: 0.8px;
      margin-top: 2px;
      text-transform: uppercase;
    }
    .brand-meta {
      font-size: 11.5px;
      color: #475569;
      margin-top: 4px;
      line-height: 1.4;
    }
    .invoice-badge-box {
      text-align: right;
    }
    .invoice-title {
      font-family: Georgia, serif;
      font-size: 22px;
      font-weight: bold;
      color: #0f172a;
      margin: 0;
      letter-spacing: 1px;
    }
    .invoice-number {
      font-family: monospace;
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      background: #f1f5f9;
      padding: 3px 8px;
      border-radius: 6px;
      display: inline-block;
      margin-top: 4px;
    }
    .invoice-badge {
      display: inline-block;
      margin-top: 6px;
      padding: 4px 10px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .badge-paid {
      background: #ecfdf5;
      color: #065f46;
      border: 1px solid #a7f3d0;
    }
    .badge-cod {
      background: #fffbeb;
      color: #92400e;
      border: 1px solid #fde68a;
    }
    .badge-partial {
      background: #f0fdf4;
      color: #166534;
      border: 1px solid #bbf7d0;
    }

    /* Info cards */
    .info-grid {
      display: flex;
      gap: 16px;
      margin-bottom: 22px;
    }
    .info-card {
      flex: 1;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
    }
    .info-label {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #64748b;
      margin-bottom: 6px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 4px;
    }
    .customer-name {
      font-size: 15px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 3px;
    }
    .info-line {
      font-size: 12px;
      color: #334155;
      margin-top: 2px;
    }

    /* Table */
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    .items-table th {
      background: #0f172a;
      color: #ffffff;
      font-size: 11.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      padding: 9px 12px;
      text-align: left;
    }
    .items-table th.text-right {
      text-align: right;
    }
    .items-table th.text-center {
      text-align: center;
    }
    .items-table td {
      padding: 10px 12px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 12.5px;
      color: #1e293b;
      vertical-align: top;
    }
    .items-table td.text-right {
      text-align: right;
    }
    .items-table td.text-center {
      text-align: center;
    }
    .item-desc {
      font-weight: 600;
      color: #0f172a;
    }
    .item-variant {
      font-size: 11px;
      color: #64748b;
      margin-top: 2px;
    }

    /* Totals block */
    .summary-section {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 22px;
    }
    .totals-table {
      width: 320px;
      border-collapse: collapse;
    }
    .totals-table td {
      padding: 6px 8px;
      font-size: 12.5px;
    }
    .totals-label {
      color: #64748b;
      text-align: right;
    }
    .totals-val {
      text-align: right;
      font-family: monospace;
      font-weight: 600;
      color: #0f172a;
    }
    .total-grand-row {
      background: #f8fafc;
      border-top: 2px solid #0f172a;
      border-bottom: 2px solid #0f172a;
    }
    .total-grand-row td {
      padding: 9px 8px;
      font-size: 14px;
      font-weight: 700;
    }
    .total-grand-val {
      color: #047857;
      font-size: 16px;
    }
    .total-remaining-row {
      background: #fffbeb;
      border: 1px solid #fde68a;
    }
    .total-remaining-row td {
      padding: 8px 8px;
      color: #92400e;
      font-weight: 700;
    }

    /* Conditions & Signatures */
    .footer-section {
      border-top: 1px solid #e2e8f0;
      padding-top: 16px;
      margin-top: 20px;
    }
    .notes-box {
      font-size: 11px;
      color: #64748b;
      background: #f8fafc;
      border-left: 3px solid #ec4899;
      padding: 8px 12px;
      margin-bottom: 24px;
      line-height: 1.5;
    }
    .signatures-grid {
      display: flex;
      justify-content: space-between;
      gap: 30px;
      margin-top: 28px;
      page-break-inside: avoid;
    }
    .signature-block {
      flex: 1;
      text-align: center;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      padding: 14px 10px;
      min-height: 85px;
      background: #ffffff;
    }
    .signature-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      color: #475569;
      margin-bottom: 40px;
    }
    .signature-dots {
      font-size: 11px;
      color: #94a3b8;
    }
    .bottom-disclaimer {
      text-align: center;
      font-size: 10px;
      color: #94a3b8;
      margin-top: 24px;
      letter-spacing: 0.3px;
    }

    @media print {
      body {
        padding: 0;
        background: #ffffff;
      }
      .print-bar {
        display: none !important;
      }
      .container {
        max-width: 100%;
      }
    }
  </style>
</head>
<body>

  <div class="print-bar">
    <div style="display: flex; align-items: center; gap: 10px;">
      <span style="font-size: 16px;">📄</span>
      <div>
        <div style="font-weight: 600; font-size: 13px;">Facture ${invoiceNo} · ${order?.customer_name || 'Cliente'}</div>
        <div style="font-size: 11px; color: #94a3b8;">Prête pour l’impression directe ou l’enregistrement au format PDF</div>
      </div>
    </div>
    <div style="display: flex; align-items: center; gap: 8px;">
      <button class="print-btn" onclick="window.print()">
        <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M5 7V3h10v4M5 14H3a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-2"/>
          <rect x="5" y="11" width="10" height="6" rx="1"/>
        </svg>
        <span>Imprimer / Enregistrer en PDF</span>
      </button>
      <button class="close-btn" onclick="window.close()">Fermer</button>
    </div>
  </div>

  <div class="container">
    <table class="header-table">
      <tr>
        <td style="vertical-align: top;">
          <h1 class="brand-title">${boutiqueName}</h1>
          <div class="brand-subtitle">${boutiqueSubtitle}</div>
          <div class="brand-meta">
            ${boutiqueAddress}<br>
            ${boutiqueContacts}
          </div>
        </td>
        <td class="invoice-badge-box" style="vertical-align: top;">
          <h2 class="invoice-title">FACTURE</h2>
          <div class="invoice-number">${invoiceNo}</div>
          <div>
            ${
              calc.isFullyPaid
                ? '<span class="invoice-badge badge-paid">✓ Encaissé intégralement</span>'
                : calc.amountPaid > 0
                  ? `<span class="invoice-badge badge-partial">Acompte réglé · Solde COD : ${formatCfa(calc.remaining)}</span>`
                  : `<span class="invoice-badge badge-cod">À encaisser à la livraison : ${formatCfa(calc.remaining)}</span>`
            }
          </div>
        </td>
      </tr>
    </table>

    <div class="info-grid">
      <div class="info-card">
        <div class="info-label">Facturé à (Cliente)</div>
        <div class="customer-name">${order?.customer_name || 'Cliente boutique'}</div>
        <div class="info-line">📞 <strong>${order?.customer_phone || 'Non renseigné'}</strong></div>
        <div class="info-line">📍 Zone : ${zone}</div>
        <div class="info-line">🛵 Livraison : ${order?.delivery_method || 'Retrait boutique Ouaga 2000'}</div>
        ${order?.tracking_ref ? `<div class="info-line">🏷️ Réf. suivi / repère : ${order.tracking_ref}</div>` : ''}
      </div>

      <div class="info-card">
        <div class="info-label">Informations Facture</div>
        <div class="info-line"><strong>Date d'émission :</strong> ${invoiceDate}</div>
        <div class="info-line"><strong>Livraison prévue :</strong> ${deliveryDate}</div>
        <div class="info-line"><strong>Statut commande :</strong> ${order?.status ? order.status.toUpperCase() : 'CONFIRMÉE'}</div>
        <div class="info-line"><strong>Mode de règlement :</strong> ${calc.methodMeta?.label || 'Espèces'}</div>
        ${courier ? `<div class="info-line"><strong>Livreur / Transport :</strong> ${courier}</div>` : ''}
      </div>
    </div>

    <table class="items-table">
      <thead>
        <tr>
          <th style="width: 38px;" class="text-center">#</th>
          <th>Désignation de l'article</th>
          <th style="width: 100px;">Variante</th>
          <th style="width: 110px;" class="text-right">Prix Unitaire</th>
          <th style="width: 60px;" class="text-center">Qté</th>
          <th style="width: 120px;" class="text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        ${items
          .map((item, index) => {
            const qty = Number(item.qty) || 1
            const unitPrice = Number(item.unit_price) || 0
            const rowTotal = qty * unitPrice
            return `
              <tr>
                <td class="text-center" style="color: #64748b;">${index + 1}</td>
                <td>
                  <div class="item-desc">${item.product_name || 'Article Maryline'}</div>
                </td>
                <td>
                  <div class="item-variant">${item.variant || 'Standard'}</div>
                </td>
                <td class="text-right" style="font-family: monospace;">${formatCfa(unitPrice)}</td>
                <td class="text-center font-mono">${qty}</td>
                <td class="text-right font-mono" style="font-weight: 600;">${formatCfa(rowTotal)}</td>
              </tr>
            `
          })
          .join('')}
      </tbody>
    </table>

    <div class="summary-section">
      <table class="totals-table">
        <tr>
          <td class="totals-label">Sous-total :</td>
          <td class="totals-val">${formatCfa(calc.subtotal)}</td>
        </tr>
        ${
          calc.discountCfa > 0
            ? `
          <tr>
            <td class="totals-label" style="color: #047857;">Remise accordée (${order?.discount_reason || 'VIP'}) :</td>
            <td class="totals-val" style="color: #047857;">-${formatCfa(calc.discountCfa)}</td>
          </tr>
        `
            : ''
        }
        <tr class="total-grand-row">
          <td class="totals-label" style="color: #0f172a;">Total net à payer :</td>
          <td class="totals-val total-grand-val">${formatCfa(calc.total)}</td>
        </tr>
        ${
          calc.amountPaid > 0 && calc.remaining > 0
            ? `
          <tr>
            <td class="totals-label">Acompte déjà réglé :</td>
            <td class="totals-val">-${formatCfa(calc.amountPaid)}</td>
          </tr>
        `
            : ''
        }
        ${
          calc.remaining > 0
            ? `
          <tr class="total-remaining-row">
            <td class="totals-label" style="color: #92400e;">Solde dû à la livraison :</td>
            <td class="totals-val" style="color: #92400e; font-size: 14px;">${formatCfa(calc.remaining)}</td>
          </tr>
        `
            : `
          <tr>
            <td class="totals-label" style="color: #065f46;">Statut :</td>
            <td class="totals-val" style="color: #065f46;">Payé en totalité ✓</td>
          </tr>
        `
        }
      </table>
    </div>

    ${order?.notes ? `<div class="notes-box"><strong>Note particulière :</strong> ${order.notes}</div>` : ''}

    <div class="footer-section">
      <div class="notes-box">
        <strong>Conditions Générales :</strong> Tout vêtement confectionné ou ajusté sur-mesure ne peut faire l’objet d’un remboursement. Les retouches éventuelles sont prises en charge sous 48h sur présentation de cette facture. Tout solde restant dû (COD) est payable au comptant au coursier par espèces ou mobile money (Orange Money / Wave).
      </div>

      <div class="signatures-grid">
        <div class="signature-block">
          <div class="signature-title">Bon pour accord & Réception Cliente</div>
          <div class="signature-dots">Date & Signature : ...................................</div>
        </div>
        <div class="signature-block">
          <div class="signature-title">Pour la Direction MARYLINE</div>
          <div class="signature-dots">Cachet Officiel & Visa Gérance</div>
        </div>
      </div>

      <div class="bottom-disclaimer">
        Document commercial officiel généré par Maryline CRM · Merci de votre confiance et bienvenue dans l’univers Maryline !
      </div>
    </div>
  </div>

  <script>
    // Déclenchement automatique de l'impression après chargement complet
    window.addEventListener('load', function() {
      // Court délai pour assurer le rendu complet des polices
      setTimeout(function() {
        if (window.opener && !window.closed) {
          // Si ouvert en popup, on propose l'impression immédiatement
          window.print();
        }
      }, 350);
    });
  </script>
</body>
</html>`
}

export function exportOrderInvoicePdf(order, options = {}) {
  if (typeof window === 'undefined') return false

  const invoiceNo = getInvoiceNumber(order)
  const printWindow = window.open('', '_blank', 'width=880,height=960,menubar=no,toolbar=no,status=no')

  if (!printWindow) {
    return false
  }

  const html = generateOrderInvoiceHtml(order, options)
  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
  return true
}
