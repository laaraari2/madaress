import { useEffect, useMemo, useState } from 'react'
import { deleteStudentPayment, fetchStudentPayments, recordStudentPayment } from '../../data/paymentsApi'
import Icon from '../ui/Icon'
import './StudentPayments.css'

const PRICE_REGISTRATION_KEY = 'institution-registration-fee'

const PERIODS = [
  { key: 'registration', ar: 'واجب التسجيل', fr: 'Frais d’inscription' },
  { key: '09', ar: 'شتنبر', fr: 'Septembre' },
  { key: '10', ar: 'أكتوبر', fr: 'Octobre' },
  { key: '11', ar: 'نونبر', fr: 'Novembre' },
  { key: '12', ar: 'دجنبر', fr: 'Décembre' },
  { key: '01', ar: 'يناير', fr: 'Janvier' },
  { key: '02', ar: 'فبراير', fr: 'Février' },
  { key: '03', ar: 'مارس', fr: 'Mars' },
  { key: '04', ar: 'أبريل', fr: 'Avril' },
  { key: '05', ar: 'ماي', fr: 'Mai' },
  { key: '06', ar: 'يونيو', fr: 'Juin' },
]

const copy = {
  ar: {
    title: 'الأداءات الشهرية',
    subtitle: 'اضغط على الشهر (أو عدة أشهر) لتسجيل الأداء أو طباعة التوصيل.',
    currency: 'درهم',
    totalPaidLabel: 'إجمالي المؤدّى',
    totalDueLabel: 'الواجب السنوي التقديري',
    discountTag: (text) => `تخفيض مطبّق: ${text}`,
    paid: 'مؤدّى',
    partial: 'جزئي',
    unpaid: 'غير مؤدّى',
    remaining: 'المتبقي',
    selectedCount: (n) => `${n} فترة محددة`,
    amountToPay: 'المبلغ المؤدّى الآن',
    remainingAfterPay: 'الباقي بعد هذه الدفعة',
    method: 'طريقة الأداء',
    methods: { cash: 'نقداً', check: 'شيك', transfer: 'تحويل بنكي' },
    receiptNumber: 'رقم التوصيل',
    receiptPlaceholder: 'مثال: PAY-2026-001',
    paidAt: 'تاريخ الأداء',
    notes: 'ملاحظة (اختياري)',
    submit: 'تسجيل الأداء',
    submitAndPrint: 'تسجيل وطباعة التوصيل',
    saving: 'جاري التسجيل...',
    clearSelection: 'إلغاء التحديد',
    historyTitle: 'سجل الأداءات المسجلة',
    historyEmpty: 'لم يتم تسجيل أي أداء لهذا التلميذ بعد.',
    colDate: 'التاريخ',
    colPeriod: 'الفترة',
    colMethod: 'الطريقة',
    colReceipt: 'رقم التوصيل',
    colAmount: 'المبلغ',
    colActions: 'إجراء',
    printAction: 'طباعة',
    deleteAction: 'حذف',
    receiptTitle: 'توصيل أداء شهري / مدرسي',
    receiptStudent: 'التلميذ(ة)',
    receiptClass: 'القسم',
    receiptMassar: 'رمز مسار',
    receiptTotal: 'المبلغ الإجمالي المؤدّى',
    accountantSig: 'توقيع وختم المكلفة بالحسابات',
    parentSig: 'توقيع ولي الأمر',
  },
  fr: {
    title: 'Paiements mensuels',
    subtitle: 'Sélectionnez un ou plusieurs mois pour enregistrer un paiement ou imprimer le reçu.',
    currency: 'DH',
    totalPaidLabel: 'Total payé',
    totalDueLabel: 'Total annuel estimé',
    discountTag: (text) => `Réduction appliquée : ${text}`,
    paid: 'Payé',
    partial: 'Partiel',
    unpaid: 'Impayé',
    remaining: 'Reste',
    selectedCount: (n) => `${n} période(s) sélectionnée(s)`,
    amountToPay: 'Montant payé maintenant',
    remainingAfterPay: 'Reste après ce paiement',
    method: 'Mode de paiement',
    methods: { cash: 'Espèces', check: 'Chèque', transfer: 'Virement' },
    receiptNumber: 'Numéro de reçu',
    receiptPlaceholder: 'Ex : PAY-2026-001',
    paidAt: 'Date de paiement',
    notes: 'Remarque (facultatif)',
    submit: 'Enregistrer',
    submitAndPrint: 'Enregistrer et imprimer',
    saving: 'Enregistrement...',
    clearSelection: 'Effacer',
    historyTitle: 'Historique des paiements',
    historyEmpty: 'Aucun paiement enregistré pour cet élève.',
    colDate: 'Date',
    colPeriod: 'Période',
    colMethod: 'Mode',
    colReceipt: 'Reçu N°',
    colAmount: 'Montant',
    colActions: 'Action',
    printAction: 'Imprimer',
    deleteAction: 'Supprimer',
    receiptTitle: 'Reçu de paiement scolaire',
    receiptStudent: 'Élève',
    receiptClass: 'Classe',
    receiptMassar: 'Code Massar',
    receiptTotal: 'Montant total payé',
    accountantSig: 'Cachet et signature de la comptable',
    parentSig: 'Signature du tuteur',
  },
}

const toMoney = (value) => {
  const num = Number.parseFloat(String(value ?? '').replace(',', '.'))
  return Number.isFinite(num) && num >= 0 ? num : 0
}

const formatMoney = (value) => {
  const rounded = Math.round(value * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2)
}

export default function StudentPayments({
  locale,
  student,
  classes,
  levels,
  pricing,
  services,
  institutionIdentity,
  quickPaySignal = 0,
}) {
  const t = copy[locale] || copy.ar
  const [payments, setPayments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedKeys, setSelectedKeys] = useState([])
  const [amountInput, setAmountInput] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [receiptNumber, setReceiptNumber] = useState('')
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10))
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [printData, setPrintData] = useState(null)

  useEffect(() => {
    let active = true
    fetchStudentPayments(student.id)
      .then((list) => {
        if (active) {
          setPayments(list)
          setError('')
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [student.id])

  const studentClass = useMemo(
    () => classes.find((c) => c.id === student.classId) || null,
    [classes, student.classId],
  )
  const studentLevel = useMemo(() => {
    if (!studentClass) return null
    return levels.find((l) => l.code === studentClass.levelCode && l.cycleCode === studentClass.cycleCode)
      || levels.find((l) => l.code === studentClass.levelCode)
      || null
  }, [levels, studentClass])

  const baseRegistrationFee = useMemo(
    () => (student.registrationType === 'new' ? toMoney(pricing?.[PRICE_REGISTRATION_KEY]) : 0),
    [pricing, student.registrationType],
  )
  const baseMonthlyTuition = useMemo(() => {
    if (!studentLevel) return 0
    return toMoney(pricing?.[JSON.stringify([studentLevel.cycleCode, studentLevel.code])])
  }, [pricing, studentLevel])
  const monthlyServicesTotal = useMemo(
    () => (student.serviceIds || []).reduce((sum, key) => sum + toMoney(services?.[key]?.amount), 0),
    [student.serviceIds, services],
  )

  const netFees = useMemo(() => {
    const dType = student.discountType || 'none'
    const dVal = toMoney(student.discountValue)
    const dScope = student.discountScope || 'tuition'

    let regNet = baseRegistrationFee
    let monthGross = baseMonthlyTuition + monthlyServicesTotal
    let monthNet = monthGross

    if (dType !== 'none' && dVal > 0) {
      if (dScope === 'tuition') {
        const disc = dType === 'percent' ? baseMonthlyTuition * (Math.min(100, dVal) / 100) : Math.min(baseMonthlyTuition, dVal)
        monthNet = Math.max(0, monthGross - disc)
      } else if (dScope === 'tuition_and_registration') {
        const monthDisc = dType === 'percent' ? baseMonthlyTuition * (Math.min(100, dVal) / 100) : Math.min(baseMonthlyTuition, dVal)
        const regDisc = dType === 'percent' ? baseRegistrationFee * (Math.min(100, dVal) / 100) : Math.min(baseRegistrationFee, dVal)
        monthNet = Math.max(0, monthGross - monthDisc)
        regNet = Math.max(0, baseRegistrationFee - regDisc)
      } else {
        const monthDisc = dType === 'percent' ? monthGross * (Math.min(100, dVal) / 100) : Math.min(monthGross, dVal)
        const regDisc = dType === 'percent' ? baseRegistrationFee * (Math.min(100, dVal) / 100) : Math.min(baseRegistrationFee, dVal)
        monthNet = Math.max(0, monthGross - monthDisc)
        regNet = Math.max(0, baseRegistrationFee - regDisc)
      }
    }

    return { registration: Math.round(regNet * 100) / 100, monthly: Math.round(monthNet * 100) / 100 }
  }, [baseRegistrationFee, baseMonthlyTuition, monthlyServicesTotal, student.discountType, student.discountValue, student.discountScope])

  const paidByPeriod = useMemo(() => {
    const map = {}
    for (const p of payments) {
      map[p.periodKey] = (map[p.periodKey] || 0) + Number(p.amountPaid || 0)
    }
    return map
  }, [payments])

  const periodCards = useMemo(() => (
    PERIODS.map((period) => {
      const due = period.key === 'registration' ? netFees.registration : netFees.monthly
      const paid = Math.round((paidByPeriod[period.key] || 0) * 100) / 100
      const remaining = Math.max(0, Math.round((due - paid) * 100) / 100)
      const status = (due === 0 && paid === 0) ? 'unpaid' : remaining === 0 && paid > 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid'
      return { ...period, due, paid, remaining, status }
    })
  ), [netFees, paidByPeriod])

  const registrationCard = useMemo(
    () => periodCards.find((p) => p.key === 'registration') || null,
    [periodCards],
  )
  const monthCards = useMemo(
    () => periodCards.filter((p) => p.key !== 'registration'),
    [periodCards],
  )

  const totalAnnualDue = useMemo(
    () => periodCards.reduce((sum, item) => sum + item.due, 0),
    [periodCards],
  )
  const totalPaidAll = useMemo(
    () => payments.reduce((sum, item) => sum + Number(item.amountPaid || 0), 0),
    [payments],
  )

  const selectedRemainingTotal = useMemo(() => (
    periodCards
      .filter((p) => selectedKeys.includes(p.key))
      .reduce((sum, p) => sum + (p.remaining > 0 ? p.remaining : p.due), 0)
  ), [periodCards, selectedKeys])

  useEffect(() => {
    if (!quickPaySignal || loading) return
    const frame = window.requestAnimationFrame(() => {
      const firstUnpaid = periodCards.find((p) => p.status !== 'paid' && p.due > 0) || periodCards.find((p) => p.status !== 'paid')
      if (!firstUnpaid) return
      setSelectedKeys((prev) => (prev.length ? prev : [firstUnpaid.key]))
      const targetAmt = firstUnpaid.remaining > 0 ? firstUnpaid.remaining : firstUnpaid.due
      setAmountInput((prev) => (prev ? prev : (targetAmt > 0 ? formatMoney(targetAmt) : '')))
    })
    return () => window.cancelAnimationFrame(frame)
  }, [quickPaySignal, loading, periodCards])

  const togglePeriod = (key) => {
    setSelectedKeys((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      const nextTotal = periodCards
        .filter((p) => next.includes(p.key))
        .reduce((sum, p) => sum + (p.remaining > 0 ? p.remaining : p.due), 0)
      setAmountInput(nextTotal > 0 ? formatMoney(nextTotal) : '')
      return next
    })
  }

  const handleRecordPayment = async (printAfter = false) => {
    if (!selectedKeys.length) return
    const totalToPay = toMoney(amountInput)
    if (totalToPay <= 0) return

    // Distribute totalToPay across selected periods in order
    let left = totalToPay
    const selectedCards = periodCards.filter((p) => selectedKeys.includes(p.key))
    const items = []
    selectedCards.forEach((card, index) => {
      if (left <= 0) return
      const target = card.remaining > 0 ? card.remaining : card.due
      const isLast = index === selectedCards.length - 1
      const payForPeriod = isLast ? left : Math.min(left, target > 0 ? target : left)
      if (payForPeriod > 0) {
        items.push({
          periodKey: card.key,
          amountDue: card.due,
          amountPaid: Math.round(payForPeriod * 100) / 100,
        })
        left = Math.max(0, Math.round((left - payForPeriod) * 100) / 100)
      }
    })

    if (!items.length) return
    const finalReceipt = receiptNumber.trim() || `PAY-${new Date().getFullYear()}-${String(payments.length + 1).padStart(3, '0')}`

    setSaving(true)
    setError('')
    try {
      const updated = await recordStudentPayment(student.id, {
        items,
        paymentMethod,
        receiptNumber: finalReceipt,
        paidAt,
        notes,
      })
      setPayments(updated)
      if (printAfter) {
        triggerReceiptPrint({
          receiptNumber: finalReceipt,
          paidAt,
          paymentMethod,
          items,
          total: totalToPay,
        })
      }
      setSelectedKeys([])
      setAmountInput('')
      setReceiptNumber('')
      setNotes('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setSaving(false)
    }
  }

  const handleDeletePayment = async (paymentId) => {
    setError('')
    try {
      const updated = await deleteStudentPayment(student.id, paymentId)
      setPayments(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  const triggerReceiptPrint = (data) => {
    setPrintData(data)
    document.body.classList.add('printing-payment-receipt')
    window.requestAnimationFrame(() => {
      window.print()
      window.setTimeout(() => {
        document.body.classList.remove('printing-payment-receipt')
      }, 300)
    })
  }

  const printExistingPayment = (payment) => {
    triggerReceiptPrint({
      receiptNumber: payment.receiptNumber || '—',
      paidAt: payment.paidAt,
      paymentMethod: payment.paymentMethod,
      items: [{ periodKey: payment.periodKey, amountPaid: payment.amountPaid }],
      total: payment.amountPaid,
    })
  }

  const periodName = (key) => {
    const found = PERIODS.find((p) => p.key === key)
    return found ? (locale === 'fr' ? found.fr : found.ar) : key
  }

  const discountLabel = student.discountType && student.discountType !== 'none' && Number(student.discountValue) > 0
    ? `${student.discountType === 'percent' ? `${student.discountValue}%` : `${student.discountValue} ${t.currency}`}${student.discountReason ? ` — ${student.discountReason}` : ''}`
    : ''

  return (
    <>
      <section className="student-payments-card no-print">
        <div className="student-payments-head">
          <div>
            <h2>{t.title}</h2>
            <p>{t.subtitle}</p>
          </div>
          <div className="student-payments-totals">
            <div className="pay-kpi">
              <span>{t.totalPaidLabel}</span>
              <strong className="is-paid"><bdi dir="ltr">{formatMoney(totalPaidAll)}</bdi> {t.currency}</strong>
            </div>
            <div className="pay-kpi">
              <span>{t.totalDueLabel}</span>
              <strong><bdi dir="ltr">{formatMoney(totalAnnualDue)}</bdi> {t.currency}</strong>
            </div>
          </div>
        </div>

        {discountLabel && (
          <div className="pay-discount-banner">{t.discountTag(discountLabel)}</div>
        )}

        {error && <p className="student-import-feedback error" role="alert">{error}</p>}

        {loading ? (
          <p className="student-document-empty">...</p>
        ) : (
          <>
            {registrationCard && (
              <button
                type="button"
                className={`pay-period-card pay-registration-bar status-${registrationCard.status}${selectedKeys.includes(registrationCard.key) ? ' is-selected' : ''}`}
                onClick={() => togglePeriod(registrationCard.key)}
              >
                <div className="pay-period-top">
                  <strong>{locale === 'fr' ? registrationCard.fr : registrationCard.ar}</strong>
                  <span className={`pay-status-pill ${registrationCard.status}`}>
                    {registrationCard.status === 'paid' ? `${t.paid} ✓` : registrationCard.status === 'partial' ? t.partial : t.unpaid}
                  </span>
                </div>
                <div className="pay-period-amounts">
                  <span><bdi dir="ltr">{formatMoney(registrationCard.paid)} / {formatMoney(registrationCard.due)}</bdi> {t.currency}</span>
                  {registrationCard.remaining > 0 && registrationCard.paid > 0 && (
                    <small>{t.remaining}: <bdi dir="ltr">{formatMoney(registrationCard.remaining)}</bdi> {t.currency}</small>
                  )}
                </div>
              </button>
            )}

            <div className="pay-periods-grid">
              {monthCards.map((card) => {
                const selected = selectedKeys.includes(card.key)
                return (
                  <button
                    key={card.key}
                    type="button"
                    className={`pay-period-card status-${card.status}${selected ? ' is-selected' : ''}`}
                    onClick={() => togglePeriod(card.key)}
                  >
                    <div className="pay-period-top">
                      <strong>{locale === 'fr' ? card.fr : card.ar}</strong>
                      <span className={`pay-status-pill ${card.status}`}>
                        {card.status === 'paid' ? `${t.paid} ✓` : card.status === 'partial' ? t.partial : t.unpaid}
                      </span>
                    </div>
                    <div className="pay-period-amounts">
                      <span><bdi dir="ltr">{formatMoney(card.paid)} / {formatMoney(card.due)}</bdi> {t.currency}</span>
                      {card.remaining > 0 && card.paid > 0 && (
                        <small>{t.remaining}: <bdi dir="ltr">{formatMoney(card.remaining)}</bdi> {t.currency}</small>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>

            {selectedKeys.length > 0 && (
              <div className="pay-action-panel">
                <div className="pay-action-head">
                  <strong>{t.selectedCount(selectedKeys.length)}</strong>
                  <span>{formatMoney(selectedRemainingTotal)} {t.currency}</span>
                  <button type="button" className="pay-clear-btn" onClick={() => { setSelectedKeys([]); setAmountInput('') }}>
                    {t.clearSelection}
                  </button>
                </div>

                <div className="pay-action-grid">
                  <label>
                    <span>{t.amountToPay} ({t.currency})</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      dir="ltr"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                    />
                  </label>

                  <label>
                    <span>{t.remainingAfterPay} ({t.currency})</span>
                    <input
                      type="text"
                      readOnly
                      dir="ltr"
                      value={formatMoney(Math.max(0, selectedRemainingTotal - toMoney(amountInput)))}
                    />
                  </label>

                  <label>
                    <span>{t.method}</span>
                    <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                      <option value="cash">{t.methods.cash}</option>
                      <option value="check">{t.methods.check}</option>
                      <option value="transfer">{t.methods.transfer}</option>
                    </select>
                  </label>

                  <label>
                    <span>{t.receiptNumber}</span>
                    <input
                      dir="ltr"
                      placeholder={t.receiptPlaceholder}
                      value={receiptNumber}
                      onChange={(e) => setReceiptNumber(e.target.value)}
                    />
                  </label>

                  <label>
                    <span>{t.paidAt}</span>
                    <input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
                  </label>

                  <label className="pay-notes-field">
                    <span>{t.notes}</span>
                    <input value={notes} onChange={(e) => setNotes(e.target.value)} />
                  </label>
                </div>

                <div className="pay-action-buttons">
                  <button
                    type="button"
                    className="students-save-button"
                    disabled={saving || toMoney(amountInput) <= 0}
                    onClick={() => handleRecordPayment(false)}
                  >
                    {saving ? t.saving : t.submit}
                  </button>
                  <button
                    type="button"
                    className="students-import-button"
                    disabled={saving || toMoney(amountInput) <= 0}
                    onClick={() => handleRecordPayment(true)}
                  >
                    {t.submitAndPrint}
                  </button>
                </div>
              </div>
            )}

            <div className="pay-history-section">
              <h3>{t.historyTitle}</h3>
              {payments.length === 0 ? (
                <p className="student-document-empty">{t.historyEmpty}</p>
              ) : (
                <div className="pay-history-wrap">
                  <table className="pay-history-table">
                    <thead>
                      <tr>
                        <th>{t.colDate}</th>
                        <th>{t.colPeriod}</th>
                        <th>{t.colMethod}</th>
                        <th>{t.colReceipt}</th>
                        <th>{t.colAmount}</th>
                        <th>{t.colActions}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td dir="ltr">{p.paidAt}</td>
                          <td>{periodName(p.periodKey)}</td>
                          <td>{t.methods[p.paymentMethod] || p.paymentMethod}</td>
                          <td dir="ltr">{p.receiptNumber || '—'}</td>
                          <td><strong><bdi dir="ltr">{formatMoney(p.amountPaid)}</bdi> {t.currency}</strong></td>
                          <td>
                            <div className="pay-row-actions">
                              <button type="button" title={t.printAction} aria-label={t.printAction} onClick={() => printExistingPayment(p)}><Icon name="print" size={17} /></button>
                              <button type="button" className="is-delete" title={t.deleteAction} aria-label={t.deleteAction} onClick={() => handleDeletePayment(p.id)}><Icon name="trash" size={17} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {printData && (
        <section className="pay-print-receipt" aria-hidden="true">
          <div className="reg-receipt-header">
            <div className="reg-receipt-brand">
              {institutionIdentity?.logo && <img src={institutionIdentity.logo} alt="" />}
              <div>
                <strong>{institutionIdentity?.name || (locale === 'ar' ? 'المؤسسة التعليمية' : 'Établissement scolaire')}</strong>
                <small>LM EDU · School Management System</small>
              </div>
            </div>
            <div className="reg-receipt-meta">
              <h2>{t.receiptTitle}</h2>
              <p>{t.receiptNumber}: <b dir="ltr">{printData.receiptNumber}</b></p>
              <p>{t.paidAt}: <b dir="ltr">{printData.paidAt}</b></p>
            </div>
          </div>

          <dl className="reg-receipt-info">
            <div><dt>{t.receiptStudent}</dt><dd>{`${student.firstName} ${student.surname}`.trim()}</dd></div>
            <div><dt>{t.receiptMassar}</dt><dd dir="ltr">{student.massarNumber}</dd></div>
            <div><dt>{t.receiptClass}</dt><dd>{student.className}</dd></div>
            <div><dt>{t.method}</dt><dd>{t.methods[printData.paymentMethod] || printData.paymentMethod}</dd></div>
          </dl>

          <table className="reg-receipt-table">
            <tbody>
              {printData.items.map((item) => (
                <tr key={item.periodKey}>
                  <td>{periodName(item.periodKey)}</td>
                  <td dir="ltr">{formatMoney(item.amountPaid)} {t.currency}</td>
                </tr>
              ))}
              <tr className="reg-receipt-total-row">
                <th>{t.receiptTotal}</th>
                <th dir="ltr">{formatMoney(printData.total)} {t.currency}</th>
              </tr>
            </tbody>
          </table>

          <div className="reg-receipt-signatures">
            <div><span>{t.accountantSig}</span></div>
            <div><span>{t.parentSig}</span></div>
          </div>
        </section>
      )}
    </>
  )
}
