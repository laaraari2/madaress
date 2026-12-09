import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  deleteSchoolExpense,
  deleteStudentPayment,
  fetchFinanceOverview,
  recordSchoolExpense,
  recordStudentPayment,
} from '../../data/paymentsApi'
import Icon from '../ui/Icon'
import './Finance.css'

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
    eyebrow: 'التدبير المالي والصندوق',
    title: 'المالية والأداءات',
    subtitle: 'متابعة المتأخرين عن الأداء، تسجيل الأداءات السريعة، وسجل التوصيلات.',
    currency: 'درهم',
    kpis: {
      today: 'مداخيل اليوم',
      year: 'إجمالي المداخيل (السنة)',
      collected: 'نسبة التحصيل (الفترة)',
      late: 'متأخرون / جزئي (الفترة)',
    },
    methods: { cash: 'نقداً', check: 'شيك', transfer: 'تحويل بنكي' },
    netStrip: { expenses: 'المصاريف', net: 'الرصيد الصافي' },
    tabs: { tracking: 'متابعة الأداءات والمتأخرين', receipts: 'سجل التوصيلات والمداخيل', expenses: 'المصاريف والنفقات' },
    exportExcel: 'تصدير Excel',
    exporting: 'جاري التصدير...',
    printReport: 'طباعة التقرير',
    addExpense: '+ تسجيل مصروف',
    expenseCategories: {
      salaries: 'رواتب وأجور',
      utilities: 'ماء وكهرباء وإنترنت',
      rent: 'كراء',
      maintenance: 'صيانة وإصلاح',
      supplies: 'لوازم ومعدات',
      transport: 'نقل ووقود',
      other: 'مصاريف أخرى',
    },
    expenseModal: {
      title: 'تسجيل مصروف جديد',
      category: 'نوع المصروف',
      description: 'البيان / الوصف',
      descriptionPlaceholder: 'مثال: فاتورة الكهرباء لشهر دجنبر',
      amount: 'المبلغ',
      reference: 'المرجع / الفاتورة (اختياري)',
      date: 'التاريخ',
      save: 'حفظ المصروف',
    },
    emptyExpenses: 'لا توجد مصاريف مسجلة بعد.',
    colCategory: 'الفئة',
    colDescription: 'البيان',
    filters: {
      period: 'الفترة / الشهر',
      allClasses: 'جميع الأقسام',
      allStatuses: 'جميع الحالات',
      unpaid: 'غير مؤدّى',
      partial: 'جزئي',
      paid: 'مؤدّى',
      searchPlaceholder: 'ابحث بالاسم، رمز مسار أو رقم التوصيل...',
    },
    cols: {
      student: 'التلميذ',
      className: 'القسم',
      due: 'المستحق',
      paid: 'المؤدّى',
      remaining: 'المتبقي',
      status: 'الحالة',
      action: 'إجراء',
      date: 'التاريخ',
      period: 'الفترة',
      method: 'الطريقة',
      receipt: 'رقم التوصيل',
      amount: 'المبلغ',
    },
    payNow: 'أداء الآن',
    settled: 'مؤدّى ✓',
    print: 'طباعة',
    delete: 'حذف',
    emptyTracking: 'لا يوجد تلاميذ مطابقون للبحث.',
    emptyReceipts: 'لا توجد توصيلات مسجلة بعد.',
    modal: {
      title: 'تسجيل أداء سريع',
      amountPaid: 'المبلغ المؤدّى الآن',
      remaining: 'الباقي بعد الدفعة',
      method: 'طريقة الأداء',
      receipt: 'رقم التوصيل',
      receiptPlaceholder: 'مثال: PAY-2026-001',
      paidAt: 'تاريخ الأداء',
      notes: 'ملاحظة (اختياري)',
      save: 'تسجيل الأداء',
      saveAndPrint: 'تسجيل وطباعة التوصيل',
      cancel: 'إلغاء',
      saving: 'جاري الحفظ...',
    },
    receipt: {
      title: 'توصيل أداء مدرسي',
      accountantSig: 'توقيع وختم المكلفة بالحسابات',
      parentSig: 'توقيع ولي الأمر',
    },
  },
  fr: {
    eyebrow: 'Gestion financière & Caisse',
    title: 'Finances et paiements',
    subtitle: 'Suivi des impayés, encaissement rapide et historique des reçus.',
    currency: 'DH',
    kpis: {
      today: 'Recettes du jour',
      year: 'Total annuel encaissé',
      collected: 'Taux de recouvrement',
      late: 'Impayés / Partiels',
    },
    methods: { cash: 'Espèces', check: 'Chèque', transfer: 'Virement' },
    netStrip: { expenses: 'Dépenses', net: 'Solde net' },
    tabs: { tracking: 'Suivi des paiements & retards', receipts: 'Historique des reçus', expenses: 'Dépenses' },
    exportExcel: 'Exporter Excel',
    exporting: 'Exportation...',
    printReport: 'Imprimer le rapport',
    addExpense: '+ Nouvelle dépense',
    expenseCategories: {
      salaries: 'Salaires',
      utilities: 'Eau, électricité & internet',
      rent: 'Loyer',
      maintenance: 'Maintenance',
      supplies: 'Fournitures',
      transport: 'Transport & carburant',
      other: 'Autres dépenses',
    },
    expenseModal: {
      title: 'Enregistrer une dépense',
      category: 'Catégorie',
      description: 'Libellé / Description',
      descriptionPlaceholder: 'Ex : Facture électricité décembre',
      amount: 'Montant',
      reference: 'Référence / Facture (facultatif)',
      date: 'Date',
      save: 'Enregistrer',
    },
    emptyExpenses: 'Aucune dépense enregistrée.',
    colCategory: 'Catégorie',
    colDescription: 'Description',
    filters: {
      period: 'Période / Mois',
      allClasses: 'Toutes les classes',
      allStatuses: 'Tous les statuts',
      unpaid: 'Impayé',
      partial: 'Partiel',
      paid: 'Payé',
      searchPlaceholder: 'Rechercher par nom, Massar ou N° de reçu...',
    },
    cols: {
      student: 'Élève',
      className: 'Classe',
      due: 'Dû',
      paid: 'Payé',
      remaining: 'Reste',
      status: 'Statut',
      action: 'Action',
      date: 'Date',
      period: 'Période',
      method: 'Mode',
      receipt: 'Reçu N°',
      amount: 'Montant',
    },
    payNow: 'Encaisser',
    settled: 'Payé ✓',
    print: 'Imprimer',
    delete: 'Supprimer',
    emptyTracking: 'Aucun élève ne correspond aux filtres.',
    emptyReceipts: 'Aucun reçu enregistré.',
    modal: {
      title: 'Encaissement rapide',
      amountPaid: 'Montant payé maintenant',
      remaining: 'Reste après paiement',
      method: 'Mode de paiement',
      receipt: 'Numéro de reçu',
      receiptPlaceholder: 'Ex : PAY-2026-001',
      paidAt: 'Date de paiement',
      notes: 'Remarque (facultatif)',
      save: 'Enregistrer',
      saveAndPrint: 'Enregistrer et imprimer',
      cancel: 'Annuler',
      saving: 'Enregistrement...',
    },
    receipt: {
      title: 'Reçu de paiement scolaire',
      accountantSig: 'Cachet et signature de la comptable',
      parentSig: 'Signature du tuteur',
    },
  },
}

const toMoney = (value) => {
  const num = Number.parseFloat(String(value ?? '').replace(',', '.'))
  return Number.isFinite(num) && num >= 0 ? num : 0
}

const formatMoney = (value) => {
  const rounded = Math.round(Number(value || 0) * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2)
}

function getDefaultPeriodKey() {
  const m = String(new Date().getMonth() + 1).padStart(2, '0')
  return PERIODS.some((p) => p.key === m) ? m : '09'
}

async function resolveExcelLogo(logoSrc) {
  if (!logoSrc) return null
  const match = String(logoSrc).match(/^data:image\/(png|jpeg|jpg);base64,/i)
  if (match) {
    return { base64: logoSrc, extension: match[1].toLowerCase() === 'jpg' ? 'jpeg' : match[1].toLowerCase() }
  }
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth || 128
        canvas.height = img.naturalHeight || 128
        const ctx = canvas.getContext('2d')
        ctx?.drawImage(img, 0, 0)
        resolve({ base64: canvas.toDataURL('image/png'), extension: 'png' })
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = logoSrc
  })
}

export default function Finance({ locale }) {
  const t = copy[locale] || copy.ar
  const [periodKey, setPeriodKey] = useState(getDefaultPeriodKey)
  const [activeTab, setActiveTab] = useState('tracking')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [payTarget, setPayTarget] = useState(null)
  const [amountInput, setAmountInput] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [receiptNumber, setReceiptNumber] = useState('')
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10))
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [printData, setPrintData] = useState(null)
  const [expenseModalOpen, setExpenseModalOpen] = useState(false)
  const [expenseDraft, setExpenseDraft] = useState(() => ({
    category: 'utilities',
    description: '',
    amount: '',
    paymentMethod: 'cash',
    expenseDate: new Date().toISOString().slice(0, 10),
    reference: '',
  }))

  const loadOverview = useCallback(async (selectedPeriod = periodKey) => {
    setLoading(true)
    setError('')
    try {
      const result = await fetchFinanceOverview(selectedPeriod, locale)
      setData(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setLoading(false)
    }
  }, [periodKey, locale])

  useEffect(() => {
    let active = true
    fetchFinanceOverview(periodKey, locale)
      .then((result) => {
        if (active) {
          setData(result)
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
  }, [periodKey, locale])

  const periodLabel = useCallback((key) => {
    const found = PERIODS.find((p) => p.key === key)
    return found ? (locale === 'fr' ? found.fr : found.ar) : key
  }, [locale])

  const studentStatuses = useMemo(() => data?.studentStatuses || [], [data])
  const payments = useMemo(() => data?.payments || [], [data])
  const expenses = useMemo(() => data?.expenses || [], [data])
  const classes = useMemo(() => data?.classes || [], [data])

  const trackingStats = useMemo(() => {
    const total = studentStatuses.length
    const paidCount = studentStatuses.filter((s) => s.status === 'paid').length
    const lateRows = studentStatuses.filter((s) => s.status === 'unpaid' || s.status === 'partial')
    const lateRemaining = lateRows.reduce((sum, s) => sum + s.remaining, 0)
    const rate = total ? Math.round((paidCount / total) * 100) : 0
    return { total, paidCount, lateCount: lateRows.length, lateRemaining, rate }
  }, [studentStatuses])

  const filteredStatuses = useMemo(() => {
    const q = search.trim().toLowerCase()
    return studentStatuses.filter((row) => {
      if (classFilter && row.classId !== classFilter) return false
      if (statusFilter && row.status !== statusFilter) return false
      if (q) {
        const matches = row.studentName.toLowerCase().includes(q)
          || row.massarNumber.toLowerCase().includes(q)
          || row.className.toLowerCase().includes(q)
        if (!matches) return false
      }
      return true
    })
  }, [studentStatuses, classFilter, statusFilter, search])

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase()
    return payments.filter((p) => {
      if (q) {
        const matches = p.studentName.toLowerCase().includes(q)
          || p.massarNumber.toLowerCase().includes(q)
          || p.receiptNumber.toLowerCase().includes(q)
          || p.className.toLowerCase().includes(q)
        if (!matches) return false
      }
      return true
    })
  }, [payments, search])

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase()
    return expenses.filter((item) => {
      if (!q) return true
      const catLabel = (t.expenseCategories[item.category] || item.category).toLowerCase()
      return item.description.toLowerCase().includes(q)
        || item.reference.toLowerCase().includes(q)
        || catLabel.includes(q)
    })
  }, [expenses, search, t.expenseCategories])

  const handleSaveExpense = async (event) => {
    event.preventDefault()
    const amt = toMoney(expenseDraft.amount)
    if (amt <= 0) return
    setSaving(true)
    setError('')
    try {
      await recordSchoolExpense({ ...expenseDraft, amount: amt })
      setExpenseModalOpen(false)
      setExpenseDraft({
        category: 'utilities',
        description: '',
        amount: '',
        paymentMethod: 'cash',
        expenseDate: new Date().toISOString().slice(0, 10),
        reference: '',
      })
      await loadOverview(periodKey)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteExpense = async (expenseId) => {
    setError('')
    try {
      await deleteSchoolExpense(expenseId)
      await loadOverview(periodKey)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  const exportActiveTabExcel = async () => {
    setExporting(true)
    setError('')
    try {
      const { default: ExcelJS } = await import('exceljs')
      const workbook = new ExcelJS.Workbook()
      workbook.creator = identity.name || 'LM EDU'
      workbook.created = new Date()

      const isAr = locale === 'ar'
      const currency = isAr ? 'درهم' : 'DH'
      const todayStr = new Date().toISOString().slice(0, 10)
      const sheet = workbook.addWorksheet(t.tabs[activeTab] || 'Finance', {
        views: [{ rightToLeft: isAr, state: 'frozen', ySplit: 7 }],
        pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
      })

      let columns = []
      let rows = []
      let moneyColIndexes = []
      let statusValues = []
      let reportTitle = t.tabs[activeTab]

      if (activeTab === 'tracking') {
        const titleMap = {
          unpaid: isAr ? 'لائحة التلاميذ المتأخرين في الأداء' : 'Liste des élèves en retard de paiement',
          partial: isAr ? 'لائحة التلاميذ ذوي الأداء الجزئي' : 'Liste des élèves avec paiement partiel',
          paid: isAr ? 'لائحة التلاميذ المؤدين' : 'Liste des élèves réglés',
        }
        const baseTitle = titleMap[statusFilter] || (isAr ? 'لائحة تتبع الأداءات الشهرية' : 'Suivi des paiements mensuels')
        const classLabel = classFilter ? classes.find((c) => c.id === classFilter)?.name : ''
        reportTitle = `${baseTitle} — ${periodLabel(periodKey)}${classLabel ? ` (${classLabel})` : ''}`
        columns = [
          { header: '#', width: 6 },
          { header: t.cols.student, width: 26 },
          { header: isAr ? 'رقم مسار' : 'Code Massar', width: 16 },
          { header: t.cols.className, width: 16 },
          { header: isAr ? 'الهاتف' : 'Téléphone', width: 16 },
          { header: `${t.cols.due} (${currency})`, width: 16 },
          { header: `${t.cols.paid} (${currency})`, width: 16 },
          { header: `${t.cols.remaining} (${currency})`, width: 16 },
          { header: t.cols.status, width: 14 },
        ]
        moneyColIndexes = [6, 7, 8]
        rows = filteredStatuses.map((row, idx) => {
          statusValues.push(row.status)
          return [
            idx + 1,
            row.studentName,
            row.massarNumber || '—',
            row.className,
            row.phone || '—',
            Number(row.due || 0),
            Number(row.paid || 0),
            Number(row.remaining || 0),
            row.status === 'paid' ? t.filters.paid : row.status === 'partial' ? t.filters.partial : t.filters.unpaid,
          ]
        })
      } else if (activeTab === 'receipts') {
        reportTitle = isAr ? 'سجل التوصيلات والمداخيل' : 'Journal des reçus et recettes'
        columns = [
          { header: '#', width: 6 },
          { header: t.cols.date, width: 14 },
          { header: t.cols.student, width: 26 },
          { header: t.cols.className, width: 16 },
          { header: t.cols.period, width: 16 },
          { header: t.cols.method, width: 14 },
          { header: t.cols.receipt, width: 18 },
          { header: `${t.cols.amount} (${currency})`, width: 16 },
        ]
        moneyColIndexes = [8]
        rows = filteredPayments.map((p, idx) => [
          idx + 1,
          p.paidAt,
          p.studentName,
          p.className,
          periodLabel(p.periodKey),
          t.methods[p.paymentMethod] || p.paymentMethod,
          p.receiptNumber || '—',
          Number(p.amountPaid || 0),
        ])
      } else {
        reportTitle = isAr ? 'سجل المصاريف والنفقات' : 'Journal des dépenses'
        columns = [
          { header: '#', width: 6 },
          { header: t.cols.date, width: 14 },
          { header: t.colCategory, width: 20 },
          { header: t.colDescription, width: 32 },
          { header: t.cols.method, width: 14 },
          { header: t.cols.receipt, width: 16 },
          { header: `${t.cols.amount} (${currency})`, width: 16 },
        ]
        moneyColIndexes = [7]
        rows = filteredExpenses.map((item, idx) => [
          idx + 1,
          item.expenseDate,
          t.expenseCategories[item.category] || item.category,
          item.description,
          t.methods[item.paymentMethod] || item.paymentMethod,
          item.reference || '—',
          Number(item.amount || 0),
        ])
      }

      const colCount = columns.length
      const lastCol = String.fromCharCode(64 + colCount)
      columns.forEach((col, i) => {
        sheet.getColumn(i + 1).width = col.width
      })

      // Institution Header Block (Rows 1-3)
      const textStartCol = identity.logo ? 'B' : 'A'
      sheet.mergeCells(`${textStartCol}1:${lastCol}1`)
      sheet.mergeCells(`${textStartCol}2:${lastCol}2`)
      sheet.mergeCells(`${textStartCol}3:${lastCol}3`)
      if (identity.logo) {
        sheet.mergeCells('A1:A3')
      }

      sheet.getRow(1).height = 26
      sheet.getRow(2).height = 20
      sheet.getRow(3).height = 18
      sheet.getRow(4).height = 8

      for (let r = 1; r <= 3; r += 1) {
        for (let c = 1; c <= colCount; c += 1) {
          sheet.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
          if (r === 3) {
            sheet.getCell(r, c).border = { bottom: { style: 'medium', color: { argb: 'FF1E40AF' } } }
          }
        }
      }

      const instTitleCell = sheet.getCell(`${textStartCol}1`)
      instTitleCell.value = identity.name || (isAr ? 'المؤسسة التعليمية' : 'Établissement scolaire')
      instTitleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF0F172A' } }
      instTitleCell.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' }

      const yearLabel = identity.academicYear
        ? `${isAr ? 'السنة الدراسية' : 'Année scolaire'} : ${identity.academicYear}`
        : ''
      const cityPhone = [identity.city, identity.phone].filter(Boolean).join(' · ')
      const metaCell = sheet.getCell(`${textStartCol}2`)
      metaCell.value = [yearLabel, cityPhone].filter(Boolean).join('   |   ')
      metaCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF475569' } }
      metaCell.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' }

      const exportInfoCell = sheet.getCell(`${textStartCol}3`)
      exportInfoCell.value = isAr
        ? `تاريخ الاستخراج: ${todayStr}   |   العدد الإجمالي: ${rows.length}`
        : `Date d'export : ${todayStr}   |   Total : ${rows.length}`
      exportInfoCell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF64748B' } }
      exportInfoCell.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' }

      const logoData = await resolveExcelLogo(identity.logo)
      if (logoData) {
        const imageId = workbook.addImage(logoData)
        sheet.addImage(imageId, {
          tl: { col: 0.15, row: 0.15 },
          ext: { width: 58, height: 58 },
        })
      }

      // Report Title Banner (Row 5)
      sheet.mergeCells(`A5:${lastCol}5`)
      const bannerRow = sheet.getRow(5)
      bannerRow.height = 30
      const bannerCell = sheet.getCell('A5')
      bannerCell.value = reportTitle
      bannerCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } }
      bannerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }
      bannerCell.alignment = { vertical: 'middle', horizontal: 'center' }
      sheet.getRow(6).height = 8

      // Table Header (Row 7)
      const headerRow = sheet.getRow(7)
      headerRow.height = 25
      columns.forEach((col, i) => {
        const cell = headerRow.getCell(i + 1)
        cell.value = col.header
        cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E3A8A' } }
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } }
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFBFDBFE' } },
          bottom: { style: 'medium', color: { argb: 'FF3B82F6' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        }
      })

      // Data Rows (Starting at Row 8)
      const dataStartRow = 8
      const statusStyles = {
        paid: { fg: 'FFDCFCE7', font: 'FF15803D' },
        partial: { fg: 'FFFEF3C7', font: 'FFB45309' },
        unpaid: { fg: 'FFFEE2E2', font: 'FFB91C1C' },
      }
      rows.forEach((rowVals, rowIdx) => {
        const r = sheet.getRow(dataStartRow + rowIdx)
        r.height = 22
        const zebraFg = rowIdx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF'
        rowVals.forEach((val, colIdx) => {
          const cell = r.getCell(colIdx + 1)
          cell.value = val
          cell.font = { name: 'Calibri', size: 10.5, color: { argb: 'FF0F172A' } }
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFg } }
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          }
          if (moneyColIndexes.includes(colIdx + 1)) {
            cell.numFmt = '#,##0.00'
            cell.alignment = { vertical: 'middle', horizontal: 'center' }
          } else if (colIdx === 0) {
            cell.alignment = { vertical: 'middle', horizontal: 'center' }
          } else {
            cell.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' }
          }
          if (activeTab === 'tracking' && colIdx === colCount - 1) {
            const st = statusStyles[statusValues[rowIdx]]
            if (st) {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.fg } }
              cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: st.font } }
              cell.alignment = { vertical: 'middle', horizontal: 'center' }
            }
          }
        })
      })

      // Totals Row
      if (rows.length > 0) {
        const dataEndRow = dataStartRow + rows.length - 1
        const totalRow = sheet.getRow(dataEndRow + 1)
        totalRow.height = 24
        for (let c = 1; c <= colCount; c += 1) {
          const cell = totalRow.getCell(c)
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }
          cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } }
          cell.border = {
            top: { style: 'medium', color: { argb: 'FF1E3A8A' } },
            bottom: { style: 'medium', color: { argb: 'FF1E3A8A' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          }
          if (c === 2) {
            cell.value = isAr ? 'المجموع الإجمالي' : 'Total général'
            cell.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' }
          } else if (moneyColIndexes.includes(c)) {
            const colLtr = String.fromCharCode(64 + c)
            cell.value = { formula: `SUM(${colLtr}${dataStartRow}:${colLtr}${dataEndRow})` }
            cell.numFmt = '#,##0.00'
            cell.alignment = { vertical: 'middle', horizontal: 'center' }
          }
        }
      }

      const buffer = await workbook.xlsx.writeBuffer()
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `lm-edu-finance-${activeTab}-${todayStr}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  const printActiveReport = () => {
    document.body.classList.add('printing-finance-report')
    window.requestAnimationFrame(() => {
      window.print()
      window.setTimeout(() => {
        document.body.classList.remove('printing-finance-report')
      }, 300)
    })
  }

  const openPayModal = (row) => {
    setPayTarget(row)
    const targetAmt = row.remaining > 0 ? row.remaining : row.due
    setAmountInput(targetAmt > 0 ? formatMoney(targetAmt) : '')
    setPaymentMethod('cash')
    setReceiptNumber('')
    setPaidAt(new Date().toISOString().slice(0, 10))
    setNotes('')
  }

  const triggerReceiptPrint = (receipt) => {
    setPrintData(receipt)
    document.body.classList.add('printing-finance-receipt')
    window.requestAnimationFrame(() => {
      window.print()
      window.setTimeout(() => {
        document.body.classList.remove('printing-finance-receipt')
      }, 300)
    })
  }

  const handleQuickPay = async (printAfter = false) => {
    if (!payTarget) return
    const paidVal = toMoney(amountInput)
    if (paidVal <= 0) return

    const finalReceipt = receiptNumber.trim() || `PAY-${new Date().getFullYear()}-${String(payments.length + 1).padStart(3, '0')}`
    setSaving(true)
    setError('')
    try {
      await recordStudentPayment(payTarget.studentId, {
        items: [{ periodKey, amountDue: payTarget.due, amountPaid: paidVal }],
        paymentMethod,
        receiptNumber: finalReceipt,
        paidAt,
        notes,
      })
      const targetSnapshot = payTarget
      setPayTarget(null)
      await loadOverview(periodKey)
      if (printAfter) {
        triggerReceiptPrint({
          studentName: targetSnapshot.studentName,
          massarNumber: targetSnapshot.massarNumber,
          className: targetSnapshot.className,
          periodKey,
          receiptNumber: finalReceipt,
          paidAt,
          paymentMethod,
          amountPaid: paidVal,
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setSaving(false)
    }
  }

  const handleDeletePayment = async (payment) => {
    setError('')
    try {
      await deleteStudentPayment(payment.studentId, payment.id)
      await loadOverview(periodKey)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  const summary = data?.summary || {
    todayTotal: 0,
    yearTotal: 0,
    todayExpenses: 0,
    yearExpenses: 0,
    netBalance: 0,
    byMethod: { cash: 0, check: 0, transfer: 0 },
  }
  const identity = data?.institutionIdentity || { name: '', logo: '' }

  return (
    <div className="finance-page">
      <header className="finance-heading no-print">
        <div>
          <p className="students-eyebrow">{t.eyebrow}</p>
          <h1>{t.title}</h1>
          <p className="finance-subtitle">{t.subtitle}</p>
        </div>
        <div className="finance-heading-controls">
          <button
            type="button"
            className="students-import-button"
            disabled={exporting || loading}
            onClick={exportActiveTabExcel}
          >
            {exporting ? t.exporting : t.exportExcel}
          </button>
          <button
            type="button"
            className="students-import-button"
            disabled={loading}
            onClick={printActiveReport}
          >
            {t.printReport}
          </button>
          <button
            type="button"
            className="students-add-button"
            onClick={() => setExpenseModalOpen(true)}
          >
            {t.addExpense}
          </button>
          <label className="finance-period-picker">
            <span>{t.filters.period}</span>
            <select value={periodKey} onChange={(e) => setPeriodKey(e.target.value)}>
              {PERIODS.map((p) => (
                <option key={p.key} value={p.key}>{locale === 'fr' ? p.fr : p.ar}</option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {error && <p className="student-import-feedback error no-print" role="alert">{error}</p>}

      <section className="finance-kpis no-print">
        <article className="finance-kpi-card">
          <div className="finance-kpi-icon is-green"><Icon name="chart" size={20} /></div>
          <div>
            <span>{t.kpis.today}</span>
            <strong dir="ltr">{formatMoney(summary.todayTotal)} {t.currency}</strong>
          </div>
        </article>
        <article className="finance-kpi-card">
          <div className="finance-kpi-icon is-blue"><Icon name="chart" size={20} /></div>
          <div>
            <span>{t.kpis.year}</span>
            <strong dir="ltr">{formatMoney(summary.yearTotal)} {t.currency}</strong>
          </div>
        </article>
        <article className="finance-kpi-card">
          <div className="finance-kpi-icon is-blue"><Icon name="check" size={20} /></div>
          <div>
            <span>{t.kpis.collected}</span>
            <strong dir="ltr">{trackingStats.rate}% ({trackingStats.paidCount}/{trackingStats.total})</strong>
          </div>
        </article>
        <article className="finance-kpi-card">
          <div className="finance-kpi-icon is-amber"><Icon name="alert" size={20} /></div>
          <div>
            <span>{t.kpis.late}</span>
            <strong dir="ltr">{trackingStats.lateCount} · {formatMoney(trackingStats.lateRemaining)} {t.currency}</strong>
          </div>
        </article>
      </section>

      <div className="finance-methods-strip no-print">
        <span>{t.methods.cash}: <b dir="ltr">{formatMoney(summary.byMethod.cash)} {t.currency}</b></span>
        <span>{t.methods.check}: <b dir="ltr">{formatMoney(summary.byMethod.check)} {t.currency}</b></span>
        <span>{t.methods.transfer}: <b dir="ltr">{formatMoney(summary.byMethod.transfer)} {t.currency}</b></span>
        <span className="is-expense">{t.netStrip.expenses}: <b dir="ltr">- {formatMoney(summary.yearExpenses)} {t.currency}</b></span>
        <span className="is-net">{t.netStrip.net}: <b dir="ltr">{formatMoney(summary.netBalance)} {t.currency}</b></span>
      </div>

      <div className="profile-tabs no-print" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'tracking'}
          className={`profile-tab${activeTab === 'tracking' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('tracking')}
        >
          {t.tabs.tracking}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'receipts'}
          className={`profile-tab${activeTab === 'receipts' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('receipts')}
        >
          {t.tabs.receipts} ({payments.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'expenses'}
          className={`profile-tab${activeTab === 'expenses' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('expenses')}
        >
          {t.tabs.expenses} ({expenses.length})
        </button>
      </div>

      <section className="finance-panel">
        <div className="finance-toolbar no-print">
          <input
            type="search"
            placeholder={t.filters.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {activeTab === 'tracking' && (
            <>
              <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
                <option value="">{t.filters.allClasses}</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">{t.filters.allStatuses}</option>
                <option value="unpaid">{t.filters.unpaid}</option>
                <option value="partial">{t.filters.partial}</option>
                <option value="paid">{t.filters.paid}</option>
              </select>
            </>
          )}
        </div>

        {loading ? (
          <p className="finance-empty">...</p>
        ) : activeTab === 'tracking' ? (
          filteredStatuses.length === 0 ? (
            <p className="finance-empty">{t.emptyTracking}</p>
          ) : (
            <div className="finance-table-wrap">
              <table className="finance-table">
                <thead>
                  <tr>
                    <th>{t.cols.student}</th>
                    <th>{t.cols.className}</th>
                    <th>{t.cols.due}</th>
                    <th>{t.cols.paid}</th>
                    <th>{t.cols.remaining}</th>
                    <th>{t.cols.status}</th>
                    <th>{t.cols.action}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStatuses.map((row) => (
                    <tr key={row.studentId}>
                      <td><strong>{row.studentName}</strong></td>
                      <td>{row.className}</td>
                      <td dir="ltr">{formatMoney(row.due)} {t.currency}</td>
                      <td dir="ltr">{formatMoney(row.paid)} {t.currency}</td>
                      <td dir="ltr"><strong>{formatMoney(row.remaining)} {t.currency}</strong></td>
                      <td>
                        <span className={`pay-status-pill ${row.status}`}>
                          {row.status === 'paid' ? t.settled : row.status === 'partial' ? t.filters.partial : t.filters.unpaid}
                        </span>
                      </td>
                      <td>
                        {row.status !== 'paid' ? (
                          <button type="button" className="finance-pay-btn" onClick={() => openPayModal(row)}>
                            {t.payNow}
                          </button>
                        ) : (
                          <span className="finance-done-mark">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'receipts' ? (
          filteredPayments.length === 0 ? (
            <p className="finance-empty">{t.emptyReceipts}</p>
          ) : (
            <div className="finance-table-wrap">
              <table className="finance-table">
                <thead>
                  <tr>
                    <th>{t.cols.date}</th>
                    <th>{t.cols.student}</th>
                    <th>{t.cols.className}</th>
                    <th>{t.cols.period}</th>
                    <th>{t.cols.method}</th>
                    <th>{t.cols.receipt}</th>
                    <th>{t.cols.amount}</th>
                    <th className="no-print">{t.cols.action}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map((p) => (
                    <tr key={p.id}>
                      <td dir="ltr">{p.paidAt}</td>
                      <td><strong>{p.studentName}</strong></td>
                      <td>{p.className}</td>
                      <td>{periodLabel(p.periodKey)}</td>
                      <td>{t.methods[p.paymentMethod] || p.paymentMethod}</td>
                      <td dir="ltr">{p.receiptNumber || '—'}</td>
                      <td dir="ltr"><strong>{formatMoney(p.amountPaid)} {t.currency}</strong></td>
                      <td className="no-print">
                        <div className="pay-row-actions">
                          <button type="button" title={t.print} aria-label={t.print} onClick={() => triggerReceiptPrint(p)}><Icon name="print" size={17} /></button>
                          <button type="button" className="is-delete" title={t.delete} aria-label={t.delete} onClick={() => handleDeletePayment(p)}><Icon name="trash" size={17} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredExpenses.length === 0 ? (
          <p className="finance-empty">{t.emptyExpenses}</p>
        ) : (
          <div className="finance-table-wrap">
            <table className="finance-table">
              <thead>
                <tr>
                  <th>{t.cols.date}</th>
                  <th>{t.colCategory}</th>
                  <th>{t.colDescription}</th>
                  <th>{t.cols.method}</th>
                  <th>{t.cols.receipt}</th>
                  <th>{t.cols.amount}</th>
                  <th className="no-print">{t.cols.action}</th>
                </tr>
              </thead>
              <tbody>
                {filteredExpenses.map((item) => (
                  <tr key={item.id}>
                    <td dir="ltr">{item.expenseDate}</td>
                    <td><strong>{t.expenseCategories[item.category] || item.category}</strong></td>
                    <td>{item.description || '—'}</td>
                    <td>{t.methods[item.paymentMethod] || item.paymentMethod}</td>
                    <td dir="ltr">{item.reference || '—'}</td>
                    <td dir="ltr"><strong>{formatMoney(item.amount)} {t.currency}</strong></td>
                    <td className="no-print">
                      <div className="pay-row-actions">
                        <button type="button" className="is-delete" title={t.delete} aria-label={t.delete} onClick={() => handleDeleteExpense(item.id)}><Icon name="trash" size={17} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {expenseModalOpen && (
        <div className="student-section-dialog-backdrop no-print">
          <form className="student-section-dialog" role="dialog" aria-modal="true" onSubmit={handleSaveExpense}>
            <div className="student-section-dialog-heading">
              <div><h2>{t.expenseModal.title}</h2></div>
            </div>
            <div className="pay-action-grid" style={{ marginTop: 16 }}>
              <label>
                <span>{t.expenseModal.category}</span>
                <select value={expenseDraft.category} onChange={(e) => setExpenseDraft({ ...expenseDraft, category: e.target.value })}>
                  {Object.entries(t.expenseCategories).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t.expenseModal.amount} ({t.currency})</span>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  dir="ltr"
                  value={expenseDraft.amount}
                  onChange={(e) => setExpenseDraft({ ...expenseDraft, amount: e.target.value })}
                />
              </label>
              <label>
                <span>{t.modal.method}</span>
                <select value={expenseDraft.paymentMethod} onChange={(e) => setExpenseDraft({ ...expenseDraft, paymentMethod: e.target.value })}>
                  <option value="cash">{t.methods.cash}</option>
                  <option value="check">{t.methods.check}</option>
                  <option value="transfer">{t.methods.transfer}</option>
                </select>
              </label>
              <label>
                <span>{t.expenseModal.date}</span>
                <input type="date" value={expenseDraft.expenseDate} onChange={(e) => setExpenseDraft({ ...expenseDraft, expenseDate: e.target.value })} />
              </label>
              <label className="pay-notes-field">
                <span>{t.expenseModal.description}</span>
                <input
                  required
                  placeholder={t.expenseModal.descriptionPlaceholder}
                  value={expenseDraft.description}
                  onChange={(e) => setExpenseDraft({ ...expenseDraft, description: e.target.value })}
                />
              </label>
              <label className="pay-notes-field">
                <span>{t.expenseModal.reference}</span>
                <input
                  dir="ltr"
                  value={expenseDraft.reference}
                  onChange={(e) => setExpenseDraft({ ...expenseDraft, reference: e.target.value })}
                />
              </label>
            </div>
            <div className="student-section-dialog-actions">
              <button className="students-cancel-button" type="button" disabled={saving} onClick={() => setExpenseModalOpen(false)}>
                {t.modal.cancel}
              </button>
              <button className="students-save-button" type="submit" disabled={saving}>
                {saving ? t.modal.saving : t.expenseModal.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {payTarget && (
        <div className="student-section-dialog-backdrop no-print">
          <section className="student-section-dialog" role="dialog" aria-modal="true">
            <div className="student-section-dialog-heading">
              <div>
                <h2>{t.modal.title} — {payTarget.studentName}</h2>
                <p>{payTarget.className} · {periodLabel(periodKey)}</p>
              </div>
            </div>

            <div className="pay-action-grid" style={{ marginTop: 16 }}>
              <label>
                <span>{t.modal.amountPaid} ({t.currency})</span>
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
                <span>{t.modal.remaining} ({t.currency})</span>
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  value={formatMoney(Math.max(0, (payTarget.remaining > 0 ? payTarget.remaining : payTarget.due) - toMoney(amountInput)))}
                />
              </label>
              <label>
                <span>{t.modal.method}</span>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                  <option value="cash">{t.methods.cash}</option>
                  <option value="check">{t.methods.check}</option>
                  <option value="transfer">{t.methods.transfer}</option>
                </select>
              </label>
              <label>
                <span>{t.modal.receipt}</span>
                <input
                  dir="ltr"
                  placeholder={t.modal.receiptPlaceholder}
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(e.target.value)}
                />
              </label>
              <label>
                <span>{t.modal.paidAt}</span>
                <input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
              </label>
              <label>
                <span>{t.modal.notes}</span>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
            </div>

            <div className="student-section-dialog-actions">
              <button className="students-cancel-button" type="button" disabled={saving} onClick={() => setPayTarget(null)}>
                {t.modal.cancel}
              </button>
              <button className="students-import-button" type="button" disabled={saving || toMoney(amountInput) <= 0} onClick={() => handleQuickPay(true)}>
                {t.modal.saveAndPrint}
              </button>
              <button className="students-save-button" type="button" disabled={saving || toMoney(amountInput) <= 0} onClick={() => handleQuickPay(false)}>
                {saving ? t.modal.saving : t.modal.save}
              </button>
            </div>
          </section>
        </div>
      )}

      {printData && (
        <section className="finance-print-receipt" aria-hidden="true">
          <div className="reg-receipt-header">
            <div className="reg-receipt-brand">
              {identity.logo && <img src={identity.logo} alt="" />}
              <div>
                <strong>{identity.name || (locale === 'ar' ? 'المؤسسة التعليمية' : 'Établissement scolaire')}</strong>
                <small>LM EDU · School Management System</small>
              </div>
            </div>
            <div className="reg-receipt-meta">
              <h2>{t.receipt.title}</h2>
              <p>{t.cols.receipt}: <b dir="ltr">{printData.receiptNumber || '—'}</b></p>
              <p>{t.cols.date}: <b dir="ltr">{printData.paidAt}</b></p>
            </div>
          </div>

          <dl className="reg-receipt-info">
            <div><dt>{t.cols.student}</dt><dd>{printData.studentName}</dd></div>
            <div><dt>{t.cols.className}</dt><dd>{printData.className}</dd></div>
            <div><dt>{t.cols.period}</dt><dd>{periodLabel(printData.periodKey)}</dd></div>
            <div><dt>{t.cols.method}</dt><dd>{t.methods[printData.paymentMethod] || printData.paymentMethod}</dd></div>
          </dl>

          <table className="reg-receipt-table">
            <tbody>
              <tr className="reg-receipt-total-row">
                <th>{t.cols.amount}</th>
                <th dir="ltr">{formatMoney(printData.amountPaid)} {t.currency}</th>
              </tr>
            </tbody>
          </table>

          <div className="reg-receipt-signatures">
            <div><span>{t.receipt.accountantSig}</span></div>
            <div><span>{t.receipt.parentSig}</span></div>
          </div>
        </section>
      )}
    </div>
  )
}
