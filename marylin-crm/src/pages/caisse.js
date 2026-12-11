import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import CrmShell from '../components/CrmShell'
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  CurrencyCfaIcon,
  SparklesIcon,
  WhatsappIcon,
} from '../components/Icons'
import { authFetch } from '../lib/client-auth'
import {
  CFA_DENOMINATIONS,
  buildCashClosingWhatsAppReport,
  computeCashClosingReconciliation,
  computeDenominationsTotal,
  formatCfa,
  formatCompactCfa,
} from '../lib/crm-metrics'
import { useTeamSession } from '../lib/team-session-context'

export default function CaissePage() {
  const teamSession = useTeamSession()
  const activeMember = teamSession?.activeMember

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [flashMsg, setFlashMsg] = useState('')

  // Data from API
  const [todayOrders, setTodayOrders] = useState([])
  const [crmExpectedTotal, setCrmExpectedTotal] = useState(0)
  const [expectedBreakdown, setExpectedBreakdown] = useState(null)
  const [closings, setClosings] = useState([])

  // Cash count state
  const [denominations, setDenominations] = useState({})
  const [startingFloat, setStartingFloat] = useState('20000') // default 20 000 CFA fond de caisse
  const [cashExpenses, setCashExpenses] = useState('0')
  const [expensesReason, setExpensesReason] = useState('')
  const [waveTotal, setWaveTotal] = useState('0')
  const [orangeMoneyTotal, setOrangeMoneyTotal] = useState('0')
  const [cardTotal, setCardTotal] = useState('0')
  const [notes, setNotes] = useState('')

  // Active view tab: 'express' (comptage) | 'history' (historique)
  const [activeTab, setActiveTab] = useState('express')
  // Modal for WhatsApp report view
  const [whatsappModalReport, setWhatsappModalReport] = useState(null)
  const [selectedClosingDetail, setSelectedClosingDetail] = useState(null)

  const flash = useCallback((msg) => {
    setFlashMsg(msg)
    window.setTimeout(() => setFlashMsg(''), 4500)
  }, [])

  const loadData = useCallback(async (targetDate) => {
    setLoading(true)
    try {
      const res = await authFetch(`/api/cash-register?date=${encodeURIComponent(targetDate)}`)
      if (res.ok) {
        const data = await res.json()
        setTodayOrders(Array.isArray(data.todayOrders) ? data.todayOrders : [])
        setCrmExpectedTotal(Number(data.crmExpectedTotal) || 0)
        setExpectedBreakdown(data.expectedBreakdown || null)
        setClosings(Array.isArray(data.closings) ? data.closings : [])
      }
    } catch (err) {
      console.error('Failed to load cash register data:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData(date)
  }, [date, loadData])

  // Denominations live calculation
  const denomTotals = useMemo(
    () => computeDenominationsTotal(denominations),
    [denominations]
  )

  // Full reconciliation
  const reconciliation = useMemo(
    () =>
      computeCashClosingReconciliation({
        denominations,
        startingFloat: Number(startingFloat) || 0,
        waveTotal: Number(waveTotal) || 0,
        orangeMoneyTotal: Number(orangeMoneyTotal) || 0,
        cardTotal: Number(cardTotal) || 0,
        cashExpenses: Number(cashExpenses) || 0,
        crmExpectedTotal,
      }),
    [denominations, startingFloat, waveTotal, orangeMoneyTotal, cardTotal, cashExpenses, crmExpectedTotal]
  )

  function updateDenominationCount(id, deltaOrValue, isDirectInput = false) {
    setDenominations((prev) => {
      const current = Math.max(0, Number(prev[id]) || 0)
      const next = isDirectInput ? Math.max(0, Number(deltaOrValue) || 0) : Math.max(0, current + deltaOrValue)
      return { ...prev, [id]: next }
    })
  }

  function handleResetForm() {
    setDenominations({})
    setStartingFloat('20000')
    setCashExpenses('0')
    setExpensesReason('')
    setWaveTotal('0')
    setOrangeMoneyTotal('0')
    setCardTotal('0')
    setNotes('')
    flash('Formulaire de comptage réinitialisé.')
  }

  async function handleSaveClosing() {
    if (saving) return
    setSaving(true)
    try {
      const agentName = activeMember?.name || 'Responsable Showroom'
      const reportText = buildCashClosingWhatsAppReport({
        reconciliation,
        agentName,
        boutiqueName: teamSession?.boutiqueName || 'MARYLINE',
        dateFormatted: new Date(date).toLocaleDateString('fr-FR'),
        notes: notes ? `${notes} ${expensesReason ? `(Dépenses : ${expensesReason})` : ''}` : expensesReason,
      })

      const payload = {
        date,
        agent_name: agentName,
        agent_id: activeMember?.id,
        denominations,
        counted_cash: reconciliation.countedCash,
        starting_float: reconciliation.startingFloat,
        cash_expenses: reconciliation.cashExpenses,
        net_cash_sales: reconciliation.netCashSales,
        wave_total: reconciliation.wave,
        orange_money_total: reconciliation.orangeMoney,
        card_total: reconciliation.card,
        total_collected: reconciliation.totalCollected,
        crm_expected_total: reconciliation.expectedTotal,
        discrepancy: reconciliation.discrepancy,
        status: reconciliation.status,
        orders_count: todayOrders.length,
        notes: notes ? `${notes} ${expensesReason ? `(Dépenses : ${expensesReason})` : ''}` : expensesReason,
        whatsapp_report: reportText,
      }

      const res = await authFetch('/api/cash-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        const data = await res.json()
        setClosings(data.closings || [])
        flash('Clôture de caisse enregistrée avec succès !')
        setWhatsappModalReport(reportText)
      } else {
        flash('Erreur lors de l’enregistrement de la clôture.')
      }
    } catch (err) {
      console.error(err)
      flash('Impossible d’enregistrer la clôture.')
    } finally {
      setSaving(false)
    }
  }

  function openWhatsAppLink(text) {
    const encoded = encodeURIComponent(text)
    const url = `https://wa.me/?text=${encoded}`
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }

  function handleDownloadPdfReport(reportText) {
    const printWindow = window.open('', '_blank', 'width=800,height=900')
    if (!printWindow) {
      flash('Veuillez autoriser les fenêtres popup pour télécharger le PDF.')
      return
    }
    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="fr">
      <head>
        <meta charset="utf-8">
        <title>Rapport de Clôture de Caisse - MARYLINE</title>
        <style>
          body { font-family: 'Helvetica Neue', Arial, sans-serif; padding: 32px; color: #1e293b; background: #fff; }
          .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px; }
          .logo { font-size: 22px; font-weight: bold; letter-spacing: 2px; color: #0f172a; }
          .subtitle { font-size: 13px; color: #64748b; margin-top: 4px; }
          .box { background: #f8fafc; border: 1px solid #e2e8f0; padding: 20px; border-radius: 12px; font-family: monospace; white-space: pre-wrap; font-size: 13px; line-height: 1.6; }
          .footer { margin-top: 32px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 16px; }
          @media print {
            button { display: none !important; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo">MARYLINE BOUTIQUE · OUAGADOUGOU</div>
          <div class="subtitle">Rapport Officiel de Clôture de Caisse & Rapprochement Financier</div>
        </div>
        <div class="box">${reportText}</div>
        <div style="margin-top: 32px; display: flex; justify-content: space-between;">
          <div>Signature Vendeur(se) : ........................................</div>
          <div>Visa Gérance (Maryline) : ........................................</div>
        </div>
        <div class="footer">Document officiel généré par Maryline CRM · ${new Date().toLocaleString('fr-FR')}</div>
        <div style="text-align: center; margin-top: 24px;">
          <button onclick="window.print()" style="background: #0f172a; color: #fff; padding: 12px 24px; border: none; border-radius: 8px; font-size: 14px; font-weight: bold; cursor: pointer;">Imprimer / Enregistrer en PDF</button>
        </div>
      </body>
      </html>
    `)
    printWindow.document.close()
  }

  return (
    <CrmShell
      active="caisse"
      breadcrumb="Caisse & Clôture du soir"
      leads={[]}
    >
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sub-header Bar: Date, Tab toggle, Status */}
        <div className="px-4 md:px-6 min-h-12 py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-emerald-100/90 text-emerald-800 flex items-center justify-center shrink-0">
              <CurrencyCfaIcon className="w-4 h-4" />
            </span>
            <div>
              <h1 className="text-[14.5px] font-display font-bold text-slate-900 leading-tight">
                Clôture de Caisse du Soir
              </h1>
              <p className="text-[11.5px] text-slate-500 leading-tight mt-0.5">
                Comptage express des espèces, Wave & Orange Money · Zéro calcul mental
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 rounded-xl liquid-glass-pill">
              <button
                type="button"
                onClick={() => setActiveTab('express')}
                className={`px-3 py-1 rounded-lg text-[12px] font-medium accordee-transition ${
                  activeTab === 'express'
                    ? 'liquid-glass-nav-active text-slate-950 font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Comptage du jour
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`px-3 py-1 rounded-lg text-[12px] font-medium accordee-transition ${
                  activeTab === 'history'
                    ? 'liquid-glass-nav-active text-slate-950 font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Historique ({closings.length})
              </button>
            </div>

            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] font-mono-num text-slate-800 outline-none"
            />
          </div>
        </div>

        {flashMsg && (
          <div className="mx-4 md:mx-6 mt-3 p-3 rounded-xl bg-emerald-500 text-white text-[12.5px] font-medium flex items-center justify-between shadow-md">
            <span>{flashMsg}</span>
            <button type="button" onClick={() => setFlashMsg('')}>
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Content Area */}
        <div className="p-4 md:p-6 space-y-5 flex-1 overflow-y-auto accordee-scroll">
          {/* Top Reconciliation Summary Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl liquid-glass-card space-y-1">
              <span className="text-[11.5px] text-slate-500 font-medium">CA Théorique CRM</span>
              <div className="text-[20px] font-mono-num font-bold text-slate-900" data-testid="caisse-expected-total">
                {formatCfa(crmExpectedTotal)}
              </div>
              <div className="text-[11px] text-slate-500" data-testid="caisse-orders-count">
                {todayOrders.length} commande{todayOrders.length > 1 ? 's' : ''} encaissée{todayOrders.length > 1 ? 's' : ''} ce jour
              </div>
              {expectedBreakdown && crmExpectedTotal > 0 && (
                <div className="text-[10.5px] font-mono-num text-emerald-800 pt-0.5 truncate">
                  Esp. {formatCompactCfa(expectedBreakdown.especes)} · Wave {formatCompactCfa(expectedBreakdown.wave)} · OM {formatCompactCfa(expectedBreakdown.orange_money)}
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl liquid-glass-card space-y-1">
              <span className="text-[11.5px] text-slate-500 font-medium">Total Réel Encaissé</span>
              <div className="text-[20px] font-mono-num font-bold text-slate-900">
                {formatCfa(reconciliation.totalCollected)}
              </div>
              <div className="text-[11px] text-slate-500">
                Espèces nettes + Wave + OM + Carte
              </div>
            </div>

            <div className="p-4 rounded-2xl liquid-glass-card space-y-1">
              <span className="text-[11.5px] text-slate-500 font-medium">Espèces en Tiroir</span>
              <div className="text-[20px] font-mono-num font-bold text-emerald-800">
                {formatCfa(reconciliation.countedCash)}
              </div>
              <div className="text-[11px] text-slate-500">
                Dont {formatCfa(reconciliation.startingFloat)} de fond de caisse
              </div>
            </div>

            <div
              className={`p-4 rounded-2xl border space-y-1 ${
                reconciliation.status === 'perfect'
                  ? 'bg-emerald-500/10 border-emerald-400 text-emerald-950'
                  : reconciliation.status === 'surplus'
                    ? 'bg-blue-500/10 border-blue-400 text-blue-950'
                    : 'bg-rose-500/10 border-rose-400 text-rose-950'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-semibold">Rapprochement</span>
                {reconciliation.status === 'perfect' && (
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px]">
                    <CheckIcon className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
              <div className="text-[19px] font-mono-num font-bold">
                {reconciliation.discrepancy === 0
                  ? 'Écart : 0 CFA'
                  : reconciliation.discrepancy > 0
                    ? `+${formatCfa(reconciliation.discrepancy)}`
                    : formatCfa(reconciliation.discrepancy)}
              </div>
              <div className="text-[11px] font-medium">
                {reconciliation.status === 'perfect'
                  ? 'Caisse conforme au franc près'
                  : reconciliation.status === 'surplus'
                    ? 'Excédent en caisse constaté'
                    : 'Manquant en caisse à justifier'}
              </div>
            </div>
          </div>

          {activeTab === 'express' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column (8 cols): Step 1 Cash Counting Grid + Step 2 Channels */}
              <div className="lg:col-span-8 space-y-5">
                {/* Section 1: Billets & Pièces (CFA) */}
                <section className="p-5 rounded-2xl liquid-glass-card space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/[0.06] pb-3">
                    <div>
                      <h2 className="text-[14px] font-semibold text-slate-900 flex items-center gap-2">
                        <span>1. Comptage des Espèces Physiques (CFA)</span>
                        <span className="text-[11.5px] font-normal text-slate-500">
                          (Tapez le nombre de billets / pièces)
                        </span>
                      </h2>
                    </div>
                    <div className="text-[12px] font-mono-num font-semibold text-emerald-800">
                      Total physique : {formatCfa(denomTotals.total)}
                    </div>
                  </div>

                  {/* Quick Preset Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 pb-2">
                    <span className="text-[11.5px] font-medium text-slate-500">Ajout rapide liasse :</span>
                    <button
                      type="button"
                      onClick={() => updateDenominationCount('b_10000', 10)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-[11px] font-mono-num font-semibold border border-emerald-200 hover:bg-emerald-100 transition-all"
                    >
                      +10 billets 10k
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDenominationCount('b_10000', 5)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-[11px] font-mono-num font-semibold border border-emerald-200 hover:bg-emerald-100 transition-all"
                    >
                      +5 billets 10k
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDenominationCount('b_5000', 10)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-[11px] font-mono-num font-semibold border border-emerald-200 hover:bg-emerald-100 transition-all"
                    >
                      +10 billets 5k
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDenominationCount('b_5000', 5)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-[11px] font-mono-num font-semibold border border-emerald-200 hover:bg-emerald-100 transition-all"
                    >
                      +5 billets 5k
                    </button>
                  </div>

                  {/* Banknotes Grid */}
                  <div>
                    <div className="text-[11.5px] font-semibold text-slate-600 uppercase tracking-wider mb-2">
                      Billets de banque ({formatCfa(denomTotals.totalBillets)})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                      {CFA_DENOMINATIONS.filter((d) => d.type === 'billet').map((d) => {
                        const qty = Number(denominations[d.id]) || 0
                        const sub = qty * d.value
                        return (
                          <div
                            key={d.id}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 transition-all ${
                              qty > 0
                                ? 'bg-white/95 border-emerald-400 shadow-sm'
                                : 'bg-white/60 border-white/90 hover:bg-white/80'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[13px] font-mono-num font-bold text-slate-900">
                                {d.label}
                              </div>
                              <div className="text-[11px] font-mono-num text-slate-500 mt-0.5">
                                = {formatCompactCfa(sub)}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateDenominationCount(d.id, -1)}
                                aria-label={`Diminuer ${d.label}`}
                                className="w-7 h-7 rounded-lg liquid-glass-pill text-[13px] font-bold text-slate-700 hover:bg-white flex items-center justify-center"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min="0"
                                value={qty || ''}
                                onChange={(e) => updateDenominationCount(d.id, e.target.value, true)}
                                placeholder="0"
                                aria-label={`Quantité de ${d.label}`}
                                className="w-12 h-7 px-1 text-center font-mono-num font-semibold text-[13px] rounded-lg liquid-glass-input outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => updateDenominationCount(d.id, 1)}
                                aria-label={`Augmenter ${d.label}`}
                                className="w-7 h-7 rounded-lg liquid-glass-pill text-[13px] font-bold text-slate-700 hover:bg-white flex items-center justify-center"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Coins Grid */}
                  <div className="pt-2 border-t border-slate-900/[0.05]">
                    <div className="text-[11.5px] font-semibold text-slate-600 uppercase tracking-wider mb-2">
                      Pièces de monnaie ({formatCfa(denomTotals.totalPieces)})
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
                      {CFA_DENOMINATIONS.filter((d) => d.type === 'piece').map((d) => {
                        const qty = Number(denominations[d.id]) || 0
                        return (
                          <div
                            key={d.id}
                            className={`p-2.5 rounded-xl border flex flex-col justify-between gap-1.5 text-center transition-all ${
                              qty > 0
                                ? 'bg-white/95 border-emerald-400 shadow-sm'
                                : 'bg-white/55 border-white/85'
                            }`}
                          >
                            <div className="text-[11.5px] font-mono-num font-bold text-slate-800 truncate">
                              {d.value} F
                            </div>
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => updateDenominationCount(d.id, -1)}
                                className="w-6 h-6 rounded-md liquid-glass-pill text-[11px] font-bold text-slate-700 flex items-center justify-center"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min="0"
                                value={qty || ''}
                                onChange={(e) => updateDenominationCount(d.id, e.target.value, true)}
                                placeholder="0"
                                className="w-9 h-6 text-center font-mono-num text-[11px] rounded-md liquid-glass-input outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => updateDenominationCount(d.id, 1)}
                                className="w-6 h-6 rounded-md liquid-glass-pill text-[11px] font-bold text-slate-700 flex items-center justify-center"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </section>

                {/* Section 2: Fond de caisse & Sorties / Menues dépenses */}
                <section className="p-5 rounded-2xl liquid-glass-card space-y-4">
                  <h2 className="text-[14px] font-semibold text-slate-900 border-b border-slate-900/[0.06] pb-2">
                    2. Ajustements Espèces (Fond de caisse & Dépenses du jour)
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block space-y-1">
                      <span className="text-[12px] font-medium text-slate-700">
                        Fond de caisse initial (CFA)
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Montant laissé en monnaie le matin (déduit du total)
                      </p>
                      <input
                        type="number"
                        min="0"
                        value={startingFloat}
                        onChange={(e) => setStartingFloat(e.target.value)}
                        placeholder="20000"
                        className="w-full h-9 px-3 rounded-xl liquid-glass-input text-[13.5px] font-mono-num outline-none"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[12px] font-medium text-slate-700">
                        Sorties / Menues dépenses payées en caisse (CFA)
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Ex: Taxi coursier, eau showroom (réintégrées aux ventes)
                      </p>
                      <input
                        type="number"
                        min="0"
                        value={cashExpenses}
                        onChange={(e) => setCashExpenses(e.target.value)}
                        placeholder="0"
                        className="w-full h-9 px-3 rounded-xl liquid-glass-input text-[13.5px] font-mono-num outline-none"
                      />
                    </label>
                  </div>

                  {Number(cashExpenses) > 0 && (
                    <label className="block space-y-1 pt-1">
                      <span className="text-[11.5px] font-medium text-slate-700">
                        Motif de la dépense
                      </span>
                      <input
                        type="text"
                        value={expensesReason}
                        onChange={(e) => setExpensesReason(e.target.value)}
                        placeholder="Ex: 3 000 CFA coursier livraison Ouaga 2000"
                        className="w-full h-8 px-3 rounded-lg liquid-glass-input text-[12px] outline-none"
                      />
                    </label>
                  )}
                </section>

                {/* Section 3: Canaux Mobiles & Numériques (Wave, Orange Money, Carte) */}
                <section className="p-5 rounded-2xl liquid-glass-card space-y-4">
                  <h2 className="text-[14px] font-semibold text-slate-900 border-b border-slate-900/[0.06] pb-2">
                    3. Paiements Électroniques Reçus (Wave, Orange Money, Carte)
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <label className="block space-y-1.5 p-3.5 rounded-xl bg-white/60 border border-white/90">
                      <div className="flex items-center justify-between text-[12px] font-semibold text-blue-900">
                        <span>Wave Boutique</span>
                        <span className="text-[10.5px] font-mono-num bg-blue-100/90 text-blue-800 px-1.5 py-0.5 rounded">
                          0% frais
                        </span>
                      </div>
                      <input
                        type="number"
                        min="0"
                        value={waveTotal}
                        onChange={(e) => setWaveTotal(e.target.value)}
                        placeholder="0"
                        className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[14px] font-mono-num font-bold text-slate-900 outline-none"
                      />
                    </label>

                    <label className="block space-y-1.5 p-3.5 rounded-xl bg-white/60 border border-white/90">
                      <div className="flex items-center justify-between text-[12px] font-semibold text-orange-900">
                        <span>Orange Money</span>
                        <span className="text-[10.5px] font-mono-num bg-orange-100/90 text-orange-800 px-1.5 py-0.5 rounded">
                          OM
                        </span>
                      </div>
                      <input
                        type="number"
                        min="0"
                        value={orangeMoneyTotal}
                        onChange={(e) => setOrangeMoneyTotal(e.target.value)}
                        placeholder="0"
                        className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[14px] font-mono-num font-bold text-slate-900 outline-none"
                      />
                    </label>

                    <label className="block space-y-1.5 p-3.5 rounded-xl bg-white/60 border border-white/90">
                      <div className="flex items-center justify-between text-[12px] font-semibold text-slate-900">
                        <span>Carte / Virement</span>
                        <span className="text-[10.5px] font-mono-num bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
                          TPE
                        </span>
                      </div>
                      <input
                        type="number"
                        min="0"
                        value={cardTotal}
                        onChange={(e) => setCardTotal(e.target.value)}
                        placeholder="0"
                        className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[14px] font-mono-num font-bold text-slate-900 outline-none"
                      />
                    </label>
                  </div>
                </section>
              </div>

              {/* Right Column (4 cols): Rapprochement Synthèse, Validation & WhatsApp */}
              <div className="lg:col-span-4 space-y-4">
                <div className="p-5 rounded-2xl liquid-glass-card sticky top-16 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-900/[0.06] pb-3">
                    <h3 className="text-[14px] font-semibold text-slate-900 flex items-center gap-1.5">
                      <SparklesIcon className="w-4 h-4 text-emerald-600" />
                      <span>Bilan de Clôture</span>
                    </h3>
                    <button
                      type="button"
                      onClick={handleResetForm}
                      className="text-[11px] text-slate-500 hover:text-red-600 underline"
                    >
                      Effacer tout
                    </button>
                  </div>

                  {/* Summary Breakdown */}
                  <div className="space-y-2 text-[12.5px]">
                    <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.04]">
                      <span className="text-slate-600">Espèces physiques comptées</span>
                      <span className="font-mono-num font-semibold text-slate-900">
                        {formatCfa(reconciliation.countedCash)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.04] text-slate-500 text-[11.5px]">
                      <span>- Fond de caisse déduit</span>
                      <span className="font-mono-num">
                        -{formatCfa(reconciliation.startingFloat)}
                      </span>
                    </div>

                    {reconciliation.cashExpenses > 0 && (
                      <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.04] text-slate-500 text-[11.5px]">
                        <span>+ Dépenses caisse réintégrées</span>
                        <span className="font-mono-num">
                          +{formatCfa(reconciliation.cashExpenses)}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between py-1.5 border-b border-slate-900/[0.06] font-semibold text-slate-800">
                      <span>Espèces nettes des ventes</span>
                      <span className="font-mono-num">
                        {formatCfa(reconciliation.netCashSales)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.04]">
                      <span className="text-slate-600">Wave</span>
                      <span className="font-mono-num font-semibold text-slate-900">
                        {formatCfa(reconciliation.wave)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.04]">
                      <span className="text-slate-600">Orange Money</span>
                      <span className="font-mono-num font-semibold text-slate-900">
                        {formatCfa(reconciliation.orangeMoney)}
                      </span>
                    </div>

                    {reconciliation.card > 0 && (
                      <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.04]">
                        <span className="text-slate-600">Carte / Virement</span>
                        <span className="font-mono-num font-semibold text-slate-900">
                          {formatCfa(reconciliation.card)}
                        </span>
                      </div>
                    )}

                    <div className="pt-2 flex items-center justify-between text-[14px] font-bold text-slate-950">
                      <span>Total Encaissé Réel</span>
                      <span className="font-mono-num text-emerald-800">
                        {formatCfa(reconciliation.totalCollected)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[12px] text-slate-500 font-mono-num">
                      <span>Attendu CRM ({todayOrders.length} cmd)</span>
                      <span>{formatCfa(crmExpectedTotal)}</span>
                    </div>
                  </div>

                  {/* Discrepancy Box */}
                  <div
                    className={`p-3.5 rounded-xl border space-y-1 ${
                      reconciliation.status === 'perfect'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : reconciliation.status === 'surplus'
                          ? 'bg-blue-50 border-blue-300 text-blue-900'
                          : 'bg-rose-50 border-rose-300 text-rose-900'
                    }`}
                  >
                    <div className="text-[12px] font-bold uppercase tracking-wide">
                      {reconciliation.status === 'perfect'
                        ? '🟢 Caisse Conforme'
                        : reconciliation.status === 'surplus'
                          ? '🔵 Excédent Constaté'
                          : '🔴 Déficit / Manquant'}
                    </div>
                    <div className="text-[15.5px] font-mono-num font-bold">
                      {reconciliation.discrepancy === 0
                        ? 'Écart : 0 CFA (Caisse parfaite)'
                        : `Écart : ${reconciliation.discrepancy > 0 ? '+' : ''}${formatCfa(reconciliation.discrepancy)}`}
                    </div>
                    <p className="text-[11.5px] leading-relaxed">
                      {reconciliation.status === 'perfect'
                        ? 'Toutes les ventes physiques et mobiles correspondent exactement.'
                        : reconciliation.status === 'surplus'
                          ? 'Le montant compté est supérieur au total des commandes enregistrées.'
                          : 'Il manque un montant par rapport aux commandes CRM du jour.'}
                    </p>
                  </div>

                  {/* Notes input */}
                  <label className="block space-y-1">
                    <span className="text-[11.5px] font-medium text-slate-700">
                      Commentaire / Note du vendeur
                    </span>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ex: RAS journée fluide, stock lin bien vérifié..."
                      className="w-full p-2.5 rounded-lg liquid-glass-input text-[12px] outline-none resize-none"
                    />
                  </label>

                  {/* Action Buttons */}
                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveClosing}
                      className="w-full h-11 px-4 rounded-xl liquid-glass-btn-primary text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 shadow-md hover:brightness-105 accordee-transition"
                    >
                      <CheckIcon className="w-4 h-4" />
                      <span>{saving ? 'Validation…' : 'Valider & Clôturer la Caisse'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const reportText = buildCashClosingWhatsAppReport({
                          reconciliation,
                          agentName: activeMember?.name || 'Commercial Showroom',
                          boutiqueName: teamSession?.boutiqueName || 'MARYLINE',
                          dateFormatted: new Date(date).toLocaleDateString('fr-FR'),
                          notes,
                        })
                        setWhatsappModalReport(reportText)
                      }}
                      className="w-full h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-medium inline-flex items-center justify-center gap-2 shadow-sm accordee-transition"
                    >
                      <WhatsappIcon className="w-4 h-4" />
                      <span>Aperçu Rapport WhatsApp</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* History Section */
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-slate-900">
                  Historique des Clôtures de Caisse ({closings.length})
                </h2>
                <span className="text-[12px] text-slate-500">
                  Archives certifiées par les vendeurs et gérants
                </span>
              </div>

              {closings.length === 0 ? (
                <div className="py-12 text-center liquid-glass-card rounded-2xl space-y-2">
                  <CurrencyCfaIcon className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-[13px] text-slate-600">
                    Aucune clôture de caisse enregistrée pour le moment.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('express')}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium"
                  >
                    Faire le premier comptage
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {closings.map((c) => {
                    const isPerfect = c.status === 'perfect' || c.discrepancy === 0
                    return (
                      <div
                        key={c.id}
                        className="p-4 rounded-2xl liquid-glass-card space-y-3 flex flex-col justify-between"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[13.5px] font-bold text-slate-900">
                                Clôture du {new Date(c.date).toLocaleDateString('fr-FR')}
                              </div>
                              <div className="text-[11.5px] text-slate-500">
                                Par {c.agent_name}
                              </div>
                            </div>

                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                isPerfect
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : c.discrepancy > 0
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {isPerfect
                                ? 'Caisse parfaite'
                                : c.discrepancy > 0
                                  ? `+${formatCompactCfa(c.discrepancy)}`
                                  : formatCompactCfa(c.discrepancy)}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[12px] p-2.5 rounded-xl bg-white/60 border border-white/80">
                            <div>
                              <div className="text-slate-500">Total Encaissé</div>
                              <div className="font-mono-num font-bold text-slate-900">
                                {formatCfa(c.total_collected)}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500">Attendu CRM</div>
                              <div className="font-mono-num font-semibold text-slate-700">
                                {formatCfa(c.crm_expected_total)}
                              </div>
                            </div>
                          </div>

                          <div className="text-[11.5px] text-slate-600 line-clamp-2">
                            Espèces : {formatCompactCfa(c.counted_cash)} · Wave : {formatCompactCfa(c.wave_total)} · OM : {formatCompactCfa(c.orange_money_total)}
                          </div>

                          {c.notes && (
                            <p className="text-[11.5px] text-slate-500 italic bg-white/50 p-2 rounded-lg border border-white/60">
                              « {c.notes} »
                            </p>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-900/[0.06] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedClosingDetail(c)}
                            className="text-[12px] font-medium text-emerald-800 hover:underline"
                          >
                            Détails des billets
                          </button>

                          <button
                            type="button"
                            onClick={() => openWhatsAppLink(c.whatsapp_report)}
                            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium"
                          >
                            <WhatsappIcon className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* WhatsApp Modal Preview */}
      {whatsappModalReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/30 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Rapport de caisse WhatsApp"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setWhatsappModalReport(null)
          }}
        >
          <div className="w-full max-w-lg liquid-glass-modal rounded-2xl overflow-hidden p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/80 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center">
                  <WhatsappIcon className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-[14.5px] font-semibold text-slate-900">
                    Rapport de Clôture WhatsApp
                  </h3>
                  <p className="text-[11.5px] text-slate-500">
                    Prêt à envoyer à Maryline et aux gérants
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWhatsappModalReport(null)}
                aria-label="Fermer"
                className="w-7 h-7 rounded-lg liquid-glass-pill flex items-center justify-center text-slate-600"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <pre className="p-3.5 rounded-xl bg-slate-950 text-emerald-400 font-mono text-[12px] leading-relaxed max-h-80 overflow-y-auto whitespace-pre-wrap select-all">
              {whatsappModalReport}
            </pre>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    navigator.clipboard.writeText(whatsappModalReport)
                    flash('Texte copié dans le presse-papier !')
                  }
                }}
                className="h-9 px-3.5 rounded-lg liquid-glass-pill text-[12.5px] font-medium text-slate-700"
              >
                Copier le texte
              </button>
              <button
                type="button"
                onClick={() => openWhatsAppLink(whatsappModalReport)}
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5"
              >
                <WhatsappIcon className="w-4 h-4" />
                <span>Ouvrir WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Closing Detail Drawer / Modal */}
      {selectedClosingDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/30 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Détail de la clôture"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedClosingDetail(null)
          }}
        >
          <div className="w-full max-w-lg liquid-glass-modal rounded-2xl overflow-hidden p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/80 pb-3">
              <div>
                <h3 className="text-[15px] font-semibold text-slate-900">
                  Détail de la Clôture · {new Date(selectedClosingDetail.date).toLocaleDateString('fr-FR')}
                </h3>
                <p className="text-[12px] text-slate-500">
                  Certifié par {selectedClosingDetail.agent_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClosingDetail(null)}
                className="w-7 h-7 rounded-lg liquid-glass-pill flex items-center justify-center text-slate-600"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="text-[12.5px] font-semibold text-slate-700">
                Décomposition des billets & pièces comptés :
              </div>
              <div className="grid grid-cols-2 gap-2 text-[12px]">
                {CFA_DENOMINATIONS.map((d) => {
                  const qty = selectedClosingDetail.denominations?.[d.id] || 0
                  if (!qty) return null
                  return (
                    <div
                      key={d.id}
                      className="p-2 rounded-lg bg-white/70 border border-white/90 flex items-center justify-between font-mono-num"
                    >
                      <span>{qty} × {d.label}</span>
                      <span className="font-bold">{formatCfa(qty * d.value)}</span>
                    </div>
                  )
                })}
              </div>

              <div className="p-3 rounded-xl bg-white/80 border border-white/90 space-y-1 text-[12.5px]">
                <div className="flex justify-between">
                  <span>Espèces en tiroir :</span>
                  <span className="font-mono-num font-bold">{formatCfa(selectedClosingDetail.counted_cash)}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>- Fond de caisse :</span>
                  <span className="font-mono-num">-{formatCfa(selectedClosingDetail.starting_float)}</span>
                </div>
                {selectedClosingDetail.cash_expenses > 0 && (
                  <div className="flex justify-between text-slate-500">
                    <span>+ Dépenses caisse :</span>
                    <span className="font-mono-num">+{formatCfa(selectedClosingDetail.cash_expenses)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Wave :</span>
                  <span className="font-mono-num font-semibold">{formatCfa(selectedClosingDetail.wave_total)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Orange Money :</span>
                  <span className="font-mono-num font-semibold">{formatCfa(selectedClosingDetail.orange_money_total)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-900/[0.06] font-bold text-slate-900">
                  <span>Total Encaissé Réel :</span>
                  <span className="font-mono-num text-emerald-800">{formatCfa(selectedClosingDetail.total_collected)}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedClosingDetail(null)}
                className="h-8 px-4 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </CrmShell>
  )
}
