import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  createStaffMember,
  deletePayrollEntry,
  deleteStaffAbsence,
  deleteStaffDocument,
  deleteStaffMember,
  fetchPayrollOverview,
  fetchStaffList,
  fetchStaffProfile,
  importStaffRows,
  recordPayrollEntry,
  recordStaffAbsence,
  setStaffMonthlyHours,
  updateStaffMember,
  upsertStaffDocument,
} from '../../data/staffApi'
import StaffProfile from './StaffProfile'
import Icon from '../ui/Icon'
import './Staff.css'

const PAYROLL_PERIODS = [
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
  { key: '07', ar: 'يوليوز', fr: 'Juillet' },
  { key: '08', ar: 'غشت', fr: 'Août' },
]

const copy = {
  ar: {
    title: 'الموظفون',
    subtitle: 'تدبير الأساتذة، الإداريين، السائقين، المساعدات والأعوان، الوثائق والغياب والرواتب.',
    addStaff: 'إضافة موظف',
    payrollBtn: 'الرواتب الشهرية',
    backToStaff: 'العودة إلى لائحة الموظفين',
    exportExcel: 'تصدير Excel',
    exporting: 'جاري التصدير...',
    searchPlaceholder: 'ابحث بالاسم، CIN، الهاتف أو المهمة...',
    currency: 'درهم',
    tabs: {
      teachers: 'الأساتذة',
      administrators: 'الإداريون',
      drivers: 'السائقون',
      assistants_agents: 'المساعدات و الأعوان',
    },
    categories: {
      teacher_permanent: 'أستاذ قار',
      teacher_hourly: 'أستاذ غير قار (بالساعة)',
      administrator: 'إداري',
      driver: 'سائق',
      bus_assistant: 'مساعدة النقل المدرسي',
      agent: 'عون',
    },
    subFilters: {
      all: 'الكل',
      teacher_permanent: 'قارّون',
      teacher_hourly: 'غير قارّين',
      bus_assistant: 'مساعدات النقل',
      agent: 'الأعوان',
    },
    cols: {
      name: 'الاسم الكامل',
      category: 'الفئة',
      roleTitle: 'المادة / المهمة / الحافلة',
      cin: 'CIN',
      phone: 'الهاتف',
      docs: 'الوثائق',
      absences: 'الغياب',
      salary: 'الأجر',
      status: 'الحالة',
      actions: 'إجراء',
    },
    statuses: { active: 'نشط', inactive: 'متوقف' },
    methods: { cash: 'نقداً', check: 'شيك', transfer: 'تحويل بنكي' },
    absenceTypes: { justified: 'غياب مبرر', unjustified: 'غياب غير مبرر', late: 'تأخر' },
    payrollStatuses: { paid: 'تم الصرف', partial: 'جزئي / تسبيق', unpaid: 'لم يُصرف' },
    profileTabs: {
      info: 'الملف الشخصي',
      documents: 'الوثائق الإدارية',
      absences: 'تتبع الغياب',
      payroll: 'الرواتب والتسبيقات',
    },
    empty: 'لا توجد بيانات مطابقة.',
    edit: 'تعديل',
    delete: 'حذف',
    open: 'ملف الموظف',
    confirmDelete: 'هل تريد حذف هذا الموظف؟',
    form: {
      addTitle: 'إضافة موظف جديد',
      editTitle: 'تعديل بيانات الموظف',
      fullName: 'الاسم الكامل',
      category: 'الفئة',
      roleTitle: 'المادة / المنصب / رقم الحافلة',
      cin: 'رقم البطاقة الوطنية (CIN)',
      phone: 'رقم الهاتف',
      hireDate: 'تاريخ الالتحاق',
      status: 'الحالة',
      baseSalaryMonthly: 'الراتب الشهري (درهم)',
      baseSalaryHourly: 'ثمن الساعة (درهم/ساعة)',
      paymentMethod: 'طريقة الصرف',
      bankRib: 'رقم الحساب البنكي (RIB)',
      cnssNumber: 'رقم الضمان الاجتماعي (CNSS)',
      notes: 'ملاحظات',
      save: 'حفظ',
      cancel: 'إلغاء',
      saving: 'جاري الحفظ...',
    },
    docs: {
      received: 'تم الاستلام',
      missing: 'ناقص',
      upload: 'إرفاق ملف',
      view: 'عرض',
      addCustomPlaceholder: 'اسم وثيقة إضافية...',
      addCustomBtn: '+ إضافة وثيقة',
    },
    absences: {
      date: 'التاريخ',
      type: 'النوع',
      hours: 'الساعات (اختياري)',
      notes: 'السبب / ملاحظة',
      add: 'تسجيل الغياب',
    },
    payroll: {
      title: 'صرف الرواتب والتسبيقات (12 شهر)',
      subtitle: 'اختر الشهر لتحديد ساعات الأساتذة غير القارّين وصرف الرواتب أو التسبيقات (يُخصم تلقائياً في مصاريف المالية).',
      totalGross: 'إجمالي المستحقات',
      totalPaid: 'المصروف حتى الآن',
      totalRemaining: 'المتبقي للصرف',
      hours: 'الساعات',
      gross: 'المستحق',
      advances: 'التسبيقات',
      paid: 'المصروف',
      remaining: 'المتبقي',
      paySalary: 'صرف راتب',
      payAdvance: 'تسبيق',
      historyTitle: 'سجل الرواتب والتسبيقات لهذا الشهر',
      amount: 'المبلغ (درهم)',
      method: 'طريقة الصرف',
      paidAt: 'تاريخ الصرف',
      reference: 'المرجع / رقم الشيك',
      savePay: 'تأكيد الصرف',
      saveAndPrint: 'تأكيد وطباعة الوصل',
      print: 'طباعة',
      receiptTitle: 'وصل صرف راتب / تسبيق',
      salaryTypeLabel: 'راتب شهري',
      advanceTypeLabel: 'تسبيق على الراتب',
      staffSig: 'توقيع الموظف',
      accountantSig: 'توقيع وتأشير المحاسبة',
    },
  },
  fr: {
    title: 'Personnel',
    subtitle: 'Gestion des enseignants, administrateurs, chauffeurs, assistantes et agents.',
    addStaff: 'Ajouter un employé',
    payrollBtn: 'Paie mensuelle',
    backToStaff: 'Retour à la liste du personnel',
    exportExcel: 'Exporter Excel',
    exporting: 'Exportation...',
    searchPlaceholder: 'Rechercher par nom, CIN, téléphone ou poste...',
    currency: 'DH',
    tabs: {
      teachers: 'Enseignants',
      administrators: 'Administrateurs',
      drivers: 'Chauffeurs',
      assistants_agents: 'Assistantes & Agents',
    },
    categories: {
      teacher_permanent: 'Enseignant permanent',
      teacher_hourly: 'Enseignant vacataire (horaire)',
      administrator: 'Administrateur',
      driver: 'Chauffeur',
      bus_assistant: 'Assistante de bus',
      agent: 'Agent',
    },
    subFilters: {
      all: 'Tous',
      teacher_permanent: 'Permanents',
      teacher_hourly: 'Vacataires',
      bus_assistant: 'Assistantes',
      agent: 'Agents',
    },
    cols: {
      name: 'Nom complet',
      category: 'Catégorie',
      roleTitle: 'Matière / Poste / Bus',
      cin: 'CIN',
      phone: 'Téléphone',
      docs: 'Documents',
      absences: 'Absences',
      salary: 'Rémunération',
      status: 'Statut',
      actions: 'Actions',
    },
    statuses: { active: 'Actif', inactive: 'Inactif' },
    methods: { cash: 'Espèces', check: 'Chèque', transfer: 'Virement' },
    absenceTypes: { justified: 'Absence justifiée', unjustified: 'Non justifiée', late: 'Retard' },
    payrollStatuses: { paid: 'Payé', partial: 'Partiel / Avance', unpaid: 'Non payé' },
    profileTabs: {
      info: 'Profil',
      documents: 'Documents administratifs',
      absences: 'Suivi des absences',
      payroll: 'Salaires & Avances',
    },
    empty: 'Aucune donnée correspondante.',
    edit: 'Modifier',
    delete: 'Supprimer',
    open: 'Dossier',
    confirmDelete: 'Supprimer cet employé ?',
    form: {
      addTitle: 'Nouvel employé',
      editTitle: 'Modifier l’employé',
      fullName: 'Nom complet',
      category: 'Catégorie',
      roleTitle: 'Matière / Poste / N° Bus',
      cin: 'CIN',
      phone: 'Téléphone',
      hireDate: 'Date d’embauche',
      status: 'Statut',
      baseSalaryMonthly: 'Salaire mensuel (DH)',
      baseSalaryHourly: 'Taux horaire (DH/h)',
      paymentMethod: 'Mode de paiement',
      bankRib: 'RIB bancaire',
      cnssNumber: 'N° CNSS',
      notes: 'Remarques',
      save: 'Enregistrer',
      cancel: 'Annuler',
      saving: 'Enregistrement...',
    },
    docs: {
      received: 'Reçu',
      missing: 'Manquant',
      upload: 'Joindre fichier',
      view: 'Voir',
      addCustomPlaceholder: 'Nom d’un autre document...',
      addCustomBtn: '+ Ajouter',
    },
    absences: {
      date: 'Date',
      type: 'Type',
      hours: 'Heures (optionnel)',
      notes: 'Motif / remarque',
      add: 'Enregistrer l’absence',
    },
    payroll: {
      title: 'Paie mensuelle et avances (12 mois)',
      subtitle: 'Saisissez les heures des vacataires et enregistrez les salaires ou avances (synchronisés avec Finances).',
      totalGross: 'Total dû',
      totalPaid: 'Total payé',
      totalRemaining: 'Reste à payer',
      hours: 'Heures',
      gross: 'Dû',
      advances: 'Avances',
      paid: 'Payé',
      remaining: 'Reste',
      paySalary: 'Payer salaire',
      payAdvance: 'Avance',
      historyTitle: 'Historique de paie du mois',
      amount: 'Montant (DH)',
      method: 'Mode',
      paidAt: 'Date de paiement',
      reference: 'Référence',
      savePay: 'Confirmer',
      saveAndPrint: 'Confirmer et imprimer',
      print: 'Imprimer',
      receiptTitle: 'Reçu de salaire / avance',
      salaryTypeLabel: 'Salaire mensuel',
      advanceTypeLabel: 'Avance sur salaire',
      staffSig: 'Signature de l’employé',
      accountantSig: 'Cachet et signature de la comptable',
    },
  },
}

const TAB_CATEGORIES = {
  teachers: ['teacher_permanent', 'teacher_hourly'],
  administrators: ['administrator'],
  drivers: ['driver'],
  assistants_agents: ['bus_assistant', 'agent'],
}

const CATEGORY_BADGE_CLASS = {
  teacher_permanent: 'is-blue',
  teacher_hourly: 'is-purple',
  administrator: 'is-green',
  driver: 'is-amber',
  bus_assistant: 'is-gray',
  agent: 'is-gray',
}

const CATEGORY_SUBTITLES = {
  ar: {
    teacher_permanent: 'راتب شهري قار + أقسام مسندة',
    teacher_hourly: 'حساب بالساعة + أقسام مسندة',
    administrator: 'إدارة، حراسة عامة، محاسبة',
    driver: 'نقل مدرسي ورخصة السياقة',
    bus_assistant: 'مرافقة التلاميذ في الحافلة',
    agent: 'نظافة، حراسة وصيانة',
  },
  fr: {
    teacher_permanent: 'Salaire mensuel fixe + classes',
    teacher_hourly: 'Tarif horaire + classes',
    administrator: 'Administration et gestion',
    driver: 'Transport scolaire et permis',
    bus_assistant: 'Accompagnement transport',
    agent: 'Entretien, sécurité et accueil',
  },
}

const formatMoney = (value) => {
  const rounded = Math.round(Number(value || 0) * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2)
}

function getDefaultPeriodKey() {
  const m = String(new Date().getMonth() + 1).padStart(2, '0')
  return PAYROLL_PERIODS.some((p) => p.key === m) ? m : '09'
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
        canvas.getContext('2d')?.drawImage(img, 0, 0)
        resolve({ base64: canvas.toDataURL('image/png'), extension: 'png' })
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = logoSrc
  })
}

const EMPTY_FORM = {
  id: '',
  fullName: '',
  category: 'teacher_permanent',
  roleTitle: '',
  details: {},
  cin: '',
  phone: '',
  hireDate: new Date().toISOString().slice(0, 10),
  status: 'active',
  baseSalary: '',
  paymentMethod: 'cash',
  bankRib: '',
  cnssNumber: '',
  notes: '',
}

const CYCLE_OPTIONS = [
  { code: 'PRES', ar: 'التعليم الأولي', fr: 'Préscolaire' },
  { code: 'PRIM', ar: 'الابتدائي', fr: 'Primaire' },
  { code: 'COLL', ar: 'الثانوي الإعدادي', fr: 'Collège' },
  { code: 'LYCE', ar: 'الثانوي التأهيلي', fr: 'Lycée' },
]

function buildRoleTitle(category, details = {}, fallback = '', isAr = true) {
  if (category === 'teacher_permanent' || category === 'teacher_hourly') {
    const cycleMatch = CYCLE_OPTIONS.find((c) => c.code === details.cycle)
    const cycleLabel = cycleMatch ? (isAr ? cycleMatch.ar : cycleMatch.fr) : details.cycle
    return [details.subject, cycleLabel].filter(Boolean).join(' — ') || fallback
  }
  if (category === 'administrator') {
    return [details.position, details.department].filter(Boolean).join(' — ') || fallback
  }
  if (category === 'driver' || category === 'bus_assistant') {
    return details.busNumber || fallback
  }
  if (category === 'agent') {
    return [details.taskArea, details.shift].filter(Boolean).join(' — ') || fallback
  }
  return fallback
}

export default function Staff({ locale, userRole = 'director', initialSearch = '' }) {
  const t = copy[locale] || copy.ar
  const isSecretary = userRole === 'secretary'
  const isAr = locale === 'ar'

  const [staff, setStaff] = useState([])
  const [classes, setClasses] = useState([])
  const [subjects, setSubjects] = useState([])
  const [identity, setIdentity] = useState({ name: '', academicYear: '', city: '', phone: '', logo: '' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [activeTab, setActiveTab] = useState('teachers')
  const [subFilter, setSubFilter] = useState('all')
  const [search, setSearch] = useState(initialSearch)
  const [viewMode, setViewMode] = useState('directory') // 'directory' | 'payroll' | 'form'

  const [selectedProfile, setSelectedProfile] = useState(null)

  const [formDraft, setFormDraft] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [savingForm, setSavingForm] = useState(false)

  const [periodKey, setPeriodKey] = useState(getDefaultPeriodKey)
  const [payrollData, setPayrollData] = useState(null)
  const [payrollLoading, setPayrollLoading] = useState(false)
  const [payModal, setPayModal] = useState(null)
  const [payForm, setPayForm] = useState(() => ({
    amountPaid: '',
    paymentMethod: 'cash',
    paidAt: new Date().toISOString().slice(0, 10),
    reference: '',
    notes: '',
  }))
  const [savingPay, setSavingPay] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importFeedback, setImportFeedback] = useState('')
  const [printReceipt, setPrintReceipt] = useState(null)

  const loadDirectory = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetchStaffList(locale)
      setStaff(res.staff || [])
      setClasses(res.classes || [])
      setSubjects(res.subjects || [])
      if (res.institutionIdentity) setIdentity(res.institutionIdentity)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setLoading(false)
    }
  }, [locale])

  const loadPayroll = useCallback(async (targetPeriod = periodKey) => {
    if (isSecretary) return
    setPayrollLoading(true)
    setError('')
    try {
      const res = await fetchPayrollOverview(targetPeriod, locale)
      setPayrollData(res)
      if (res.institutionIdentity) setIdentity(res.institutionIdentity)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setPayrollLoading(false)
    }
  }, [isSecretary, locale, periodKey])

  useEffect(() => {
    let active = true
    fetchStaffList(locale)
      .then((res) => {
        if (!active) return
        setStaff(res.staff || [])
        setClasses(res.classes || [])
        setSubjects(res.subjects || [])
        if (res.institutionIdentity) setIdentity(res.institutionIdentity)
        setError('')
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [locale])

  useEffect(() => {
    if (viewMode !== 'payroll' || isSecretary) return undefined
    let active = true
    fetchPayrollOverview(periodKey, locale)
      .then((res) => {
        if (!active) return
        setPayrollData(res)
        if (res.institutionIdentity) setIdentity(res.institutionIdentity)
        setError('')
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Error')
      })
      .finally(() => {
        if (active) setPayrollLoading(false)
      })
    return () => { active = false }
  }, [viewMode, periodKey, isSecretary, locale])

  const openProfile = async (staffId) => {
    setError('')
    try {
      const profile = await fetchStaffProfile(staffId)
      setSelectedProfile(profile)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  const tabCounts = useMemo(() => ({
    teachers: staff.filter((s) => TAB_CATEGORIES.teachers.includes(s.category)).length,
    administrators: staff.filter((s) => TAB_CATEGORIES.administrators.includes(s.category)).length,
    drivers: staff.filter((s) => TAB_CATEGORIES.drivers.includes(s.category)).length,
    assistants_agents: staff.filter((s) => TAB_CATEGORIES.assistants_agents.includes(s.category)).length,
  }), [staff])

  const filteredStaff = useMemo(() => {
    const allowed = TAB_CATEGORIES[activeTab] || []
    const q = search.trim().toLowerCase()
    return staff.filter((s) => {
      if (!allowed.includes(s.category)) return false
      if (subFilter !== 'all' && s.category !== subFilter) return false
      if (q) {
        const match = s.fullName.toLowerCase().includes(q)
          || s.cin.toLowerCase().includes(q)
          || s.phone.toLowerCase().includes(q)
          || s.roleTitle.toLowerCase().includes(q)
        if (!match) return false
      }
      return true
    })
  }, [staff, activeTab, subFilter, search])

  const openCreateModal = () => {
    const defaultCat = TAB_CATEGORIES[activeTab]?.[0] || 'teacher_permanent'
    setFormDraft({ ...EMPTY_FORM, category: defaultCat })
    setFormError('')
    setSelectedProfile(null)
    setViewMode('form')
  }

  const openEditModal = (member) => {
    setFormError('')
    setSelectedProfile(null)
    setFormDraft({
      id: member.id,
      fullName: member.fullName || '',
      category: member.category || 'teacher_permanent',
      roleTitle: member.roleTitle || '',
      details: member.details || {},
      cin: member.cin || '',
      phone: member.phone || '',
      hireDate: member.hireDate || '',
      status: member.status || 'active',
      baseSalary: member.baseSalary ?? '',
      paymentMethod: member.paymentMethod || 'cash',
      bankRib: member.bankRib || '',
      cnssNumber: member.cnssNumber || '',
      notes: member.notes || '',
    })
    setViewMode('form')
  }

  const toggleClassAssignment = (cls) => {
    setFormDraft((prev) => {
      const current = Array.isArray(prev.details?.assignments) ? prev.details.assignments : []
      const exists = current.some((a) => a.classId === cls.id)
      const nextAssignments = exists
        ? current.filter((a) => a.classId !== cls.id)
        : [...current, { classId: cls.id, className: cls.name, hours: 2 }]
      return {
        ...prev,
        details: { ...(prev.details || {}), assignments: nextAssignments },
      }
    })
  }

  const updateAssignmentHours = (classId, hoursValue) => {
    const hours = Math.max(0, Number.parseFloat(hoursValue) || 0)
    setFormDraft((prev) => {
      const current = Array.isArray(prev.details?.assignments) ? prev.details.assignments : []
      const nextAssignments = current.map((a) => (a.classId === classId ? { ...a, hours } : a))
      return {
        ...prev,
        details: { ...(prev.details || {}), assignments: nextAssignments },
      }
    })
  }

  const updateFormDetail = (key, value) => {
    setFormDraft((prev) => {
      const nextDetails = { ...(prev.details || {}), [key]: value }
      return {
        ...prev,
        details: nextDetails,
        roleTitle: buildRoleTitle(prev.category, nextDetails, prev.roleTitle),
      }
    })
  }

  const handleSaveStaff = async (e) => {
    e.preventDefault()
    setSavingForm(true)
    setFormError('')
    setError('')
    try {
      if (formDraft.id) {
        await updateStaffMember(formDraft.id, formDraft)
        await loadDirectory()
        await openProfile(formDraft.id)
        setViewMode('directory')
      } else {
        await createStaffMember(formDraft)
        await loadDirectory()
        setViewMode('directory')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error'
      setFormError(msg)
      setError(msg)
    } finally {
      setSavingForm(false)
    }
  }

  const handleDeleteStaff = async (staffId) => {
    if (!window.confirm(t.confirmDelete)) return
    try {
      await deleteStaffMember(staffId)
      if (selectedProfile?.member?.id === staffId) setSelectedProfile(null)
      await loadDirectory()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  const handleToggleDoc = async (doc) => {
    if (!selectedProfile) return
    const nextStatus = doc.status === 'received' ? 'missing' : 'received'
    const docs = await upsertStaffDocument(selectedProfile.member.id, {
      ...doc,
      status: nextStatus,
    })
    setSelectedProfile((prev) => (prev ? { ...prev, documents: docs } : prev))
    loadDirectory()
  }

  const handleUploadDocFile = (doc, file) => {
    if (!file || !selectedProfile) return
    const reader = new FileReader()
    reader.onload = async () => {
      const docs = await upsertStaffDocument(selectedProfile.member.id, {
        ...doc,
        status: 'received',
        fileName: file.name,
        fileData: String(reader.result || ''),
      })
      setSelectedProfile((prev) => (prev ? { ...prev, documents: docs } : prev))
      loadDirectory()
    }
    reader.readAsDataURL(file)
  }

  const handleAddCustomDoc = async (label) => {
    if (!selectedProfile || !label.trim()) return
    const docs = await upsertStaffDocument(selectedProfile.member.id, {
      documentType: 'other',
      label: label.trim(),
      status: 'received',
    })
    setSelectedProfile((prev) => (prev ? { ...prev, documents: docs } : prev))
    loadDirectory()
  }

  const handleDeleteDoc = async (docId) => {
    if (!selectedProfile) return
    const docs = await deleteStaffDocument(selectedProfile.member.id, docId)
    setSelectedProfile((prev) => (prev ? { ...prev, documents: docs } : prev))
    loadDirectory()
  }

  const handleAddAbsence = async (draft) => {
    if (!selectedProfile) return
    const absences = await recordStaffAbsence(selectedProfile.member.id, draft)
    setSelectedProfile((prev) => (prev ? { ...prev, absences } : prev))
    loadDirectory()
  }

  const handleDeleteAbsence = async (absenceId) => {
    if (!selectedProfile) return
    const absences = await deleteStaffAbsence(selectedProfile.member.id, absenceId)
    setSelectedProfile((prev) => (prev ? { ...prev, absences } : prev))
    loadDirectory()
  }

  const handleHoursChange = async (row, value) => {
    const num = Number.parseFloat(value)
    const hours = Number.isFinite(num) && num >= 0 ? num : 0
    await setStaffMonthlyHours(row.staffId, periodKey, hours)
    await loadPayroll(periodKey)
  }

  const openPayModal = (row, entryType) => {
    setPayModal({ row, entryType })
    setPayForm({
      amountPaid: entryType === 'salary' ? String(row.remaining > 0 ? row.remaining : row.grossDue) : '',
      paymentMethod: row.paymentMethod || 'cash',
      paidAt: new Date().toISOString().slice(0, 10),
      reference: '',
      notes: '',
    })
  }

  const triggerPrintReceipt = (receipt) => {
    setPrintReceipt(receipt)
    document.body.classList.add('printing-staff-receipt')
    window.requestAnimationFrame(() => {
      window.print()
      window.setTimeout(() => {
        document.body.classList.remove('printing-staff-receipt')
      }, 300)
    })
  }

  const handleSavePayroll = async (printAfter = false) => {
    if (!payModal) return
    setSavingPay(true)
    setError('')
    try {
      await recordPayrollEntry({
        staffId: payModal.row.staffId,
        periodKey,
        entryType: payModal.entryType,
        hoursWorked: payModal.row.hoursWorked,
        amountPaid: Number(payForm.amountPaid || 0),
        paymentMethod: payForm.paymentMethod,
        paidAt: payForm.paidAt,
        reference: payForm.reference,
        notes: payForm.notes,
      })
      if (printAfter) {
        triggerPrintReceipt({
          staffName: payModal.row.fullName,
          category: payModal.row.category,
          periodKey,
          entryType: payModal.entryType,
          amountPaid: Number(payForm.amountPaid || 0),
          paymentMethod: payForm.paymentMethod,
          paidAt: payForm.paidAt,
          reference: payForm.reference,
        })
      }
      setPayModal(null)
      await loadPayroll(periodKey)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setSavingPay(false)
    }
  }

  const handleDeletePayrollEntry = async (entryId) => {
    await deletePayrollEntry(entryId)
    if (viewMode === 'payroll') await loadPayroll(periodKey)
    if (selectedProfile) await openProfile(selectedProfile.member.id)
  }

  const periodLabel = (key) => {
    const found = PAYROLL_PERIODS.find((p) => p.key === key)
    return found ? (isAr ? found.ar : found.fr) : key
  }

  const exportExcel = async () => {
    setExporting(true)
    setError('')
    try {
      const { default: ExcelJS } = await import('exceljs')
      const workbook = new ExcelJS.Workbook()
      workbook.creator = identity.name || 'LM EDU'
      const todayStr = new Date().toISOString().slice(0, 10)
      const isPayroll = viewMode === 'payroll' && !isSecretary && payrollData

      const sheet = workbook.addWorksheet(isPayroll ? t.payrollBtn : t.tabs[activeTab], {
        views: [{ rightToLeft: isAr, state: 'frozen', ySplit: 7 }],
        pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
      })

      let columns = []
      let rows = []
      let moneyCols = []
      let reportTitle = ''

      if (isPayroll) {
        reportTitle = isAr
          ? `لائحة رواتب الموظفين — شهر ${periodLabel(periodKey)}`
          : `État de paie du personnel — ${periodLabel(periodKey)}`
        columns = [
          { header: '#', width: 6 },
          { header: t.cols.name, width: 26 },
          { header: t.cols.category, width: 22 },
          { header: t.payroll.hours, width: 12 },
          { header: `${t.payroll.gross} (${t.currency})`, width: 15 },
          { header: `${t.payroll.advances} (${t.currency})`, width: 15 },
          { header: `${t.payroll.paid} (${t.currency})`, width: 15 },
          { header: `${t.payroll.remaining} (${t.currency})`, width: 15 },
          { header: t.cols.status, width: 14 },
        ]
        moneyCols = [5, 6, 7, 8]
        rows = (payrollData.rows || []).map((r, i) => [
          i + 1,
          r.fullName,
          t.categories[r.category] || r.category,
          r.salaryType === 'hourly' ? r.hoursWorked : '—',
          Number(r.grossDue || 0),
          Number(r.advancesPaid || 0),
          Number(r.totalPaid || 0),
          Number(r.remaining || 0),
          t.payrollStatuses[r.status] || r.status,
        ])
      } else {
        reportTitle = isAr ? `لائحة الموظفين: ${t.tabs[activeTab]}` : `Liste du personnel : ${t.tabs[activeTab]}`
        columns = [
          { header: '#', width: 6 },
          { header: t.cols.name, width: 26 },
          { header: t.cols.category, width: 22 },
          { header: t.cols.roleTitle, width: 22 },
          { header: t.cols.cin, width: 15 },
          { header: t.cols.phone, width: 16 },
          ...(!isSecretary ? [{ header: `${t.cols.salary} (${t.currency})`, width: 16 }] : []),
          { header: t.cols.status, width: 12 },
        ]
        moneyCols = isSecretary ? [] : [7]
        rows = filteredStaff.map((s, i) => [
          i + 1,
          s.fullName,
          t.categories[s.category] || s.category,
          s.roleTitle || '—',
          s.cin || '—',
          s.phone || '—',
          ...(!isSecretary ? [Number(s.baseSalary || 0)] : []),
          t.statuses[s.status] || s.status,
        ])
      }

      const colCount = columns.length
      const lastCol = String.fromCharCode(64 + colCount)
      columns.forEach((c, idx) => { sheet.getColumn(idx + 1).width = c.width })

      const textStartCol = identity.logo ? 'B' : 'A'
      sheet.mergeCells(`${textStartCol}1:${lastCol}1`)
      sheet.mergeCells(`${textStartCol}2:${lastCol}2`)
      sheet.mergeCells(`${textStartCol}3:${lastCol}3`)
      if (identity.logo) sheet.mergeCells('A1:A3')
      sheet.getRow(1).height = 26
      sheet.getRow(2).height = 20
      sheet.getRow(3).height = 18
      sheet.getRow(4).height = 8

      for (let r = 1; r <= 3; r += 1) {
        for (let c = 1; c <= colCount; c += 1) {
          sheet.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
          if (r === 3) sheet.getCell(r, c).border = { bottom: { style: 'medium', color: { argb: 'FF1E40AF' } } }
        }
      }

      const titleCell = sheet.getCell(`${textStartCol}1`)
      titleCell.value = identity.name || (isAr ? 'المؤسسة التعليمية' : 'Établissement scolaire')
      titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF0F172A' } }
      titleCell.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' }

      const metaCell = sheet.getCell(`${textStartCol}2`)
      metaCell.value = [
        identity.academicYear ? `${isAr ? 'السنة الدراسية' : 'Année scolaire'} : ${identity.academicYear}` : '',
        [identity.city, identity.phone].filter(Boolean).join(' · '),
      ].filter(Boolean).join('   |   ')
      metaCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF475569' } }
      metaCell.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' }

      const infoCell = sheet.getCell(`${textStartCol}3`)
      infoCell.value = isAr
        ? `تاريخ الاستخراج: ${todayStr}   |   العدد: ${rows.length}`
        : `Date d'export : ${todayStr}   |   Total : ${rows.length}`
      infoCell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF64748B' } }
      infoCell.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' }

      const logoData = await resolveExcelLogo(identity.logo)
      if (logoData) {
        const imageId = workbook.addImage(logoData)
        sheet.addImage(imageId, { tl: { col: 0.15, row: 0.15 }, ext: { width: 58, height: 58 } })
      }

      sheet.mergeCells(`A5:${lastCol}5`)
      sheet.getRow(5).height = 30
      const bannerCell = sheet.getCell('A5')
      bannerCell.value = reportTitle
      bannerCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } }
      bannerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }
      bannerCell.alignment = { vertical: 'middle', horizontal: 'center' }
      sheet.getRow(6).height = 8

      const headerRow = sheet.getRow(7)
      headerRow.height = 25
      columns.forEach((col, i) => {
        const cell = headerRow.getCell(i + 1)
        cell.value = col.header
        cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E3A8A' } }
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } }
        cell.alignment = { vertical: 'middle', horizontal: 'center' }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFBFDBFE' } },
          bottom: { style: 'medium', color: { argb: 'FF3B82F6' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        }
      })

      const dataStart = 8
      rows.forEach((vals, idx) => {
        const r = sheet.getRow(dataStart + idx)
        r.height = 22
        const zebra = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF'
        vals.forEach((val, cIdx) => {
          const cell = r.getCell(cIdx + 1)
          cell.value = val
          cell.font = { name: 'Calibri', size: 10.5, color: { argb: 'FF0F172A' } }
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } }
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          }
          if (moneyCols.includes(cIdx + 1)) {
            cell.numFmt = '#,##0.00'
            cell.alignment = { vertical: 'middle', horizontal: 'center' }
          } else {
            cell.alignment = { vertical: 'middle', horizontal: cIdx === 0 ? 'center' : (isAr ? 'right' : 'left') }
          }
        })
      })

      if (rows.length > 0 && moneyCols.length > 0) {
        const dataEnd = dataStart + rows.length - 1
        const totalRow = sheet.getRow(dataEnd + 1)
        totalRow.height = 24
        for (let c = 1; c <= colCount; c += 1) {
          const cell = totalRow.getCell(c)
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }
          cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } }
          cell.border = {
            top: { style: 'medium', color: { argb: 'FF1E3A8A' } },
            bottom: { style: 'medium', color: { argb: 'FF1E3A8A' } },
          }
          if (c === 2) cell.value = isAr ? 'المجموع' : 'Total'
          else if (moneyCols.includes(c)) {
            const ltr = String.fromCharCode(64 + c)
            cell.value = { formula: `SUM(${ltr}${dataStart}:${ltr}${dataEnd})` }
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
      link.download = `lm-edu-staff-${isPayroll ? `payroll-${periodKey}` : activeTab}-${todayStr}.xlsx`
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

  const downloadTeachersTemplate = async () => {
    setError('')
    try {
      const { default: ExcelJS } = await import('exceljs')
      const workbook = new ExcelJS.Workbook()
      const sheet = workbook.addWorksheet('لائحة_الأساتذة', {
        views: [{ rightToLeft: true }],
      })
      const headers = [
        'اسم الأستاذ',
        'الفئة',
        'المادة المدرسة',
        'الشهادة المحصل عليها',
        'قار / غير قار',
        'تاريخ الالتحاق بالمؤسسة',
        'رقم التأجير / رقم البطاقة الوطنية',
        'العنوان',
        'الهاتف',
        'الإيميل',
      ]
      sheet.columns = headers.map((h) => ({ header: h, width: 22 }))
      const hRow = sheet.getRow(1)
      hRow.height = 26
      headers.forEach((_, idx) => {
        const c = hRow.getCell(idx + 1)
        c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }
        c.alignment = { vertical: 'middle', horizontal: 'center' }
      })
      sheet.addRow([
        'ذ. عبد العزيز أوعلي',
        'أستاذ',
        'الرياضيات',
        'الإجازة في العلوم الرياضية + شهادة التأهيل التربوي',
        'قار',
        '2021-09-01',
        '1482910 / PA148291',
        'حي النهضة، زنقة المسيرة رقم 14',
        '0664445566',
        'a.aouali@ecole-privee.ma',
      ])
      sheet.addRow([
        'ذة. فاطمة الزروالي',
        'أستاذ',
        'اللغة العربية',
        'ماستر في الآداب واللسانيات العربية',
        'غير قار',
        '2022-09-01',
        'PB259304',
        'تجزئة الأمل، شارع الحسن الثاني رقم 8',
        '0666667788',
        'f.zerouali@ecole-privee.ma',
      ])
      const buffer = await workbook.xlsx.writeBuffer()
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'نموذج_لائحة_الأساتذة.xlsx'
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Template export failed')
    }
  }

  const handleImportTeachersExcel = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImporting(true)
    setError('')
    setImportFeedback('')
    try {
      const { default: ExcelJS } = await import('exceljs')
      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(await file.arrayBuffer())
      const sheet = workbook.getWorksheet('لائحة_الأساتذة') || workbook.worksheets[0]
      if (!sheet) throw new Error(isAr ? 'لم يتم العثور على ورقة بيانات في الملف.' : 'Feuille introuvable.')

      const cellStr = (cell) => {
        const val = cell?.value
        if (val === null || val === undefined) return ''
        if (val instanceof Date) return val.toISOString().slice(0, 10)
        if (typeof val === 'object') {
          if (val.text) return String(val.text).trim()
          if (Array.isArray(val.richText)) return val.richText.map((r) => r.text || '').join('').trim()
          if (val.result !== undefined) return String(val.result).trim()
        }
        return String(val).trim()
      }

      let headerRowNum = 1
      for (let r = 1; r <= Math.min(10, sheet.rowCount); r += 1) {
        const rowText = sheet.getRow(r).values.map((v) => String(v || '')).join(' ')
        if (rowText.includes('اسم الأستاذ')) {
          headerRowNum = r
          break
        }
      }

      const headerRow = sheet.getRow(headerRowNum)
      const colIndex = {}
      headerRow.eachCell((cell, colNum) => {
        const h = cellStr(cell)
        if (h.includes('اسم الأستاذ')) colIndex.fullName = colNum
        else if (h === 'الفئة' || h.includes('الفئة')) colIndex.levelGroup = colNum
        else if (h.includes('المادة')) colIndex.subject = colNum
        else if (h.includes('الشهادة')) colIndex.degree = colNum
        else if (h.includes('قار')) colIndex.permanentStatus = colNum
        else if (h.includes('تاريخ الالتحاق')) colIndex.hireDate = colNum
        else if (h.includes('التأجير') || h.includes('البطاقة')) colIndex.cin = colNum
        else if (h.includes('العنوان')) colIndex.address = colNum
        else if (h.includes('الهاتف')) colIndex.phone = colNum
        else if (h.includes('الإيميل') || h.toLowerCase().includes('email')) colIndex.email = colNum
      })

      const parsedRows = []
      for (let r = headerRowNum + 1; r <= sheet.rowCount; r += 1) {
        const row = sheet.getRow(r)
        const fullName = cellStr(row.getCell(colIndex.fullName || 1))
        if (!fullName) continue
        parsedRows.push({
          fullName,
          levelGroup: cellStr(row.getCell(colIndex.levelGroup || 2)),
          subject: cellStr(row.getCell(colIndex.subject || 3)),
          degree: cellStr(row.getCell(colIndex.degree || 4)),
          permanentStatus: cellStr(row.getCell(colIndex.permanentStatus || 5)),
          hireDate: cellStr(row.getCell(colIndex.hireDate || 6)),
          cin: cellStr(row.getCell(colIndex.cin || 7)),
          address: cellStr(row.getCell(colIndex.address || 8)),
          phone: cellStr(row.getCell(colIndex.phone || 9)),
          email: cellStr(row.getCell(colIndex.email || 10)),
        })
      }

      if (!parsedRows.length) {
        throw new Error(isAr ? 'الملف لا يحتوي على صفوف صالحة للاستيراد.' : 'Aucune ligne valide à importer.')
      }

      const result = await importStaffRows(parsedRows)
      await loadDirectory()
      setImportFeedback(
        isAr
          ? `تم استيراد ${result.createdCount} أستاذ(ة) بنجاح${result.skippedCount ? ` (تم تخطي ${result.skippedCount} مكرر)` : ''}.`
          : `${result.createdCount} enseignant(s) importé(s)${result.skippedCount ? ` (${result.skippedCount} ignoré(s))` : ''}.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed')
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="staff-page">
      {!selectedProfile && (
        <div className="staff-header no-print">
          <div>
            <h1>{t.title}</h1>
            <p>{t.subtitle}</p>
          </div>
          <div className="staff-header-actions">
            {viewMode !== 'form' && !isSecretary && (
              <button
                type="button"
                className={viewMode === 'payroll' ? 'staff-btn-primary' : 'staff-btn-secondary'}
                onClick={() => setViewMode((v) => (v === 'payroll' ? 'directory' : 'payroll'))}
              >
                {viewMode === 'payroll' ? t.backToStaff : t.payrollBtn}
              </button>
            )}
            {viewMode !== 'form' && (
              <button type="button" className="staff-btn-secondary" disabled={exporting} onClick={exportExcel}>
                {exporting ? t.exporting : t.exportExcel}
              </button>
            )}
            {viewMode === 'form' ? (
              <button type="button" className="staff-btn-secondary" onClick={() => setViewMode('directory')}>
                ‹ {t.backToStaff}
              </button>
            ) : (
              <button type="button" className="staff-btn-primary" onClick={openCreateModal}>
                <span>+</span> {t.addStaff}
              </button>
            )}
          </div>
        </div>
      )}

      {error && <p className="student-import-feedback error no-print" role="alert">{error}</p>}
      {importFeedback && <p className="student-import-feedback success no-print" role="status">{importFeedback}</p>}

      {selectedProfile ? (
        <StaffProfile
          profile={selectedProfile}
          isAr={isAr}
          isSecretary={isSecretary}
          t={t}
          formatMoney={formatMoney}
          periodLabel={periodLabel}
          onBack={() => setSelectedProfile(null)}
          onEdit={openEditModal}
          onDeleteStaff={handleDeleteStaff}
          onToggleDoc={handleToggleDoc}
          onUploadDocFile={handleUploadDocFile}
          onAddCustomDoc={handleAddCustomDoc}
          onDeleteDoc={handleDeleteDoc}
          onAddAbsence={handleAddAbsence}
          onDeleteAbsence={handleDeleteAbsence}
          onPrintPayrollReceipt={triggerPrintReceipt}
          onDeletePayrollEntry={handleDeletePayrollEntry}
        />
      ) : viewMode === 'form' ? (
        <form className="staff-form-page no-print" onSubmit={handleSaveStaff}>
          <div className="staff-form-card">
            <div className="staff-modal-head">
              <h2>{formDraft.id ? t.form.editTitle : t.form.addTitle}</h2>
              <button type="button" className="staff-btn-ghost" onClick={() => setViewMode('directory')}>{t.form.cancel}</button>
            </div>
            {formError && <p className="student-import-feedback error" role="alert">{formError}</p>}

            <div>
              <span style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem', fontWeight: 700, color: 'var(--muted)' }}>
                {isAr ? '1. اختر نوع الموظف' : '1. Choisir le type de personnel'}
              </span>
              <div className="staff-type-picker">
                {Object.keys(t.categories).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`staff-type-option${formDraft.category === cat ? ' active' : ''}`}
                    onClick={() => setFormDraft((d) => ({
                      ...d,
                      category: cat,
                      roleTitle: buildRoleTitle(cat, d.details || {}, d.roleTitle),
                    }))}
                  >
                    <strong>{t.categories[cat]}</strong>
                    <small>{CATEGORY_SUBTITLES[isAr ? 'ar' : 'fr'][cat]}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="staff-form-grid">
              <div className="staff-form-section">
                {isAr ? '2. المعلومات الأساسية' : '2. Informations générales'}
              </div>
              <label className="full">
                <span>{t.form.fullName}</span>
                <input
                  required
                  value={formDraft.fullName}
                  onChange={(e) => setFormDraft((d) => ({ ...d, fullName: e.target.value }))}
                />
              </label>
              <label>
                <span>{t.form.cin}</span>
                <input dir="ltr" value={formDraft.cin} onChange={(e) => setFormDraft((d) => ({ ...d, cin: e.target.value }))} />
              </label>
              <label>
                <span>{t.form.phone}</span>
                <input dir="ltr" value={formDraft.phone} onChange={(e) => setFormDraft((d) => ({ ...d, phone: e.target.value }))} />
              </label>
              <label>
                <span>{t.form.hireDate}</span>
                <input type="date" value={formDraft.hireDate} onChange={(e) => setFormDraft((d) => ({ ...d, hireDate: e.target.value }))} />
              </label>
              <label>
                <span>{t.form.status}</span>
                <select value={formDraft.status} onChange={(e) => setFormDraft((d) => ({ ...d, status: e.target.value }))}>
                  <option value="active">{t.statuses.active}</option>
                  <option value="inactive">{t.statuses.inactive}</option>
                </select>
              </label>

              <div className="staff-form-section">
                {isAr ? `3. بيانات خاصة بـ (${t.categories[formDraft.category]})` : `3. Détails (${t.categories[formDraft.category]})`}
              </div>

              {(formDraft.category === 'teacher_permanent' || formDraft.category === 'teacher_hourly') && (
                <>
                  <label>
                    <span>{isAr ? 'المادة المدرسة' : 'Matière enseignée'}</span>
                    <select
                      value={formDraft.details?.subject || ''}
                      onChange={(e) => updateFormDetail('subject', e.target.value)}
                    >
                      <option value="">{isAr ? '— اختر المادة —' : '— Choisir la matière —'}</option>
                      {subjects.map((subj) => (
                        <option key={subj.id || subj.code} value={subj.name}>
                          {subj.name} ({subj.code})
                        </option>
                      ))}
                      {formDraft.details?.subject
                        && !subjects.some((s) => s.name === formDraft.details.subject) && (
                          <option value={formDraft.details.subject}>{formDraft.details.subject}</option>
                      )}
                    </select>
                  </label>
                  <label>
                    <span>{isAr ? 'السلك التعليمي' : 'Cycle'}</span>
                    <select value={formDraft.details?.cycle || ''} onChange={(e) => updateFormDetail('cycle', e.target.value)}>
                      <option value="">{isAr ? '— جميع الأسلاك —' : '— Tous les cycles —'}</option>
                      {CYCLE_OPTIONS.map((c) => (
                        <option key={c.code} value={c.code}>{isAr ? c.ar : c.fr}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>{isAr ? 'الشهادة المحصل عليها' : 'Diplôme'}</span>
                    <input
                      placeholder={isAr ? 'مثال: الإجازة / الماستر' : 'Ex : Licence / Master'}
                      value={formDraft.details?.degree || ''}
                      onChange={(e) => updateFormDetail('degree', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>{isAr ? 'الإيميل' : 'E-mail'}</span>
                    <input
                      type="email"
                      dir="ltr"
                      value={formDraft.details?.email || ''}
                      onChange={(e) => updateFormDetail('email', e.target.value)}
                    />
                  </label>
                  <label className="full">
                    <span>{isAr ? 'العنوان' : 'Adresse'}</span>
                    <input
                      value={formDraft.details?.address || ''}
                      onChange={(e) => updateFormDetail('address', e.target.value)}
                    />
                  </label>
                  <div className="staff-assignments-box">
                    <div className="staff-assignments-head">
                      <strong>{isAr ? 'الأقسام المسندة وعدد ساعات كل قسم (أسبوعياً)' : 'Classes assignées et heures par classe'}</strong>
                      <span className="staff-assignments-total">
                        {isAr ? 'مجموع الساعات:' : 'Total heures :'} {(formDraft.details?.assignments || []).reduce((s, a) => s + Number(a.hours || 0), 0)} {isAr ? 'ساعة' : 'h'}
                      </span>
                    </div>
                    {(() => {
                      const selectedCycle = formDraft.details?.cycle || ''
                      const visibleClasses = selectedCycle
                        ? classes.filter((c) => c.cycleCode === selectedCycle)
                        : classes
                      if (visibleClasses.length === 0) {
                        return (
                          <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.86rem' }}>
                            {isAr ? 'لا توجد أقسام مفعلة في هذا السلك.' : 'Aucune classe configurée pour ce cycle.'}
                          </p>
                        )
                      }
                      return (
                        <div className="staff-assignments-grid">
                          {visibleClasses.map((cls) => {
                            const assigned = (formDraft.details?.assignments || []).find((a) => a.classId === cls.id)
                            return (
                              <div key={cls.id} className={`staff-assignment-item${assigned ? ' is-selected' : ''}`}>
                                <label className="staff-assignment-check">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(assigned)}
                                    onChange={() => toggleClassAssignment(cls)}
                                  />
                                  <span>{cls.name}</span>
                                </label>
                                {assigned && (
                                  <span className="staff-assignment-hours">
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.5"
                                      dir="ltr"
                                      value={assigned.hours}
                                      onChange={(e) => updateAssignmentHours(cls.id, e.target.value)}
                                    />
                                    <span>{isAr ? 'س' : 'h'}</span>
                                  </span>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )
                    })()}
                  </div>
                </>
              )}

              {formDraft.category === 'administrator' && (
                <>
                  <label>
                    <span>{isAr ? 'المنصب الإداري' : 'Poste administratif'}</span>
                    <input
                      placeholder={isAr ? 'مثال: حارس عام / سكرتيرة / محاسبة' : 'Ex : Surveillant / Secrétaire'}
                      value={formDraft.details?.position || ''}
                      onChange={(e) => updateFormDetail('position', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>{isAr ? 'المصلحة / القسم' : 'Service'}</span>
                    <input
                      placeholder={isAr ? 'مثال: الإدارة / المالية' : 'Ex : Administration'}
                      value={formDraft.details?.department || ''}
                      onChange={(e) => updateFormDetail('department', e.target.value)}
                    />
                  </label>
                </>
              )}

              {formDraft.category === 'driver' && (
                <>
                  <label className="full">
                    <span>{isAr ? 'رقم الحافلة / الخط' : 'N° Bus / Ligne'}</span>
                    <input
                      placeholder={isAr ? 'مثال: الحافلة 1 — خط الحي الحسني' : 'Ex : Bus 1 — Ligne A'}
                      value={formDraft.details?.busNumber || ''}
                      onChange={(e) => updateFormDetail('busNumber', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>{isAr ? 'رقم رخصة السياقة' : 'N° Permis de conduire'}</span>
                    <input
                      dir="ltr"
                      placeholder="Ex : D-123456"
                      value={formDraft.details?.licenseNumber || ''}
                      onChange={(e) => updateFormDetail('licenseNumber', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>{isAr ? 'تاريخ انتهاء الرخصة' : 'Expiration du permis'}</span>
                    <input
                      type="date"
                      value={formDraft.details?.licenseExpiry || ''}
                      onChange={(e) => updateFormDetail('licenseExpiry', e.target.value)}
                    />
                  </label>
                </>
              )}

              {formDraft.category === 'bus_assistant' && (
                <>
                  <label>
                    <span>{isAr ? 'رقم الحافلة / الخط المرافق' : 'N° Bus / Ligne'}</span>
                    <input
                      placeholder={isAr ? 'مثال: الحافلة 1' : 'Ex : Bus 1'}
                      value={formDraft.details?.busNumber || ''}
                      onChange={(e) => updateFormDetail('busNumber', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>{isAr ? 'فترة المرافقة' : 'Créneau'}</span>
                    <select value={formDraft.details?.shift || ''} onChange={(e) => updateFormDetail('shift', e.target.value)}>
                      <option value="">{isAr ? '— اختر —' : '— Choisir —'}</option>
                      <option value={isAr ? 'الصباح والمساء' : 'Matin & Soir'}>{isAr ? 'الصباح والمساء' : 'Matin & Soir'}</option>
                      <option value={isAr ? 'الصباح فقط' : 'Matin uniquement'}>{isAr ? 'الصباح فقط' : 'Matin uniquement'}</option>
                      <option value={isAr ? 'المساء فقط' : 'Soir uniquement'}>{isAr ? 'المساء فقط' : 'Soir uniquement'}</option>
                    </select>
                  </label>
                </>
              )}

              {formDraft.category === 'agent' && (
                <>
                  <label>
                    <span>{isAr ? 'المهمة / التخصص' : 'Fonction'}</span>
                    <input
                      placeholder={isAr ? 'مثال: النظافة / الحراسة / الصيانة' : 'Ex : Nettoyage / Sécurité'}
                      value={formDraft.details?.taskArea || ''}
                      onChange={(e) => updateFormDetail('taskArea', e.target.value)}
                    />
                  </label>
                  <label>
                    <span>{isAr ? 'فترة العمل' : 'Horaire'}</span>
                    <select value={formDraft.details?.shift || ''} onChange={(e) => updateFormDetail('shift', e.target.value)}>
                      <option value="">{isAr ? '— اختر —' : '— Choisir —'}</option>
                      <option value={isAr ? 'دوام كامل' : 'Temps plein'}>{isAr ? 'دوام كامل' : 'Temps plein'}</option>
                      <option value={isAr ? 'صباحية' : 'Matin'}>{isAr ? 'صباحية' : 'Matin'}</option>
                      <option value={isAr ? 'مسائية' : 'Soir'}>{isAr ? 'مسائية' : 'Soir'}</option>
                      <option value={isAr ? 'حراسة ليلية' : 'Garde de nuit'}>{isAr ? 'حراسة ليلية' : 'Garde de nuit'}</option>
                    </select>
                  </label>
                </>
              )}

              {!isSecretary && (
                <>
                  <div className="staff-form-section">
                    {isAr ? '4. الأجر وطريقة الصرف' : '4. Rémunération'}
                  </div>
                  <label>
                    <span>{formDraft.category === 'teacher_hourly' ? t.form.baseSalaryHourly : t.form.baseSalaryMonthly}</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      dir="ltr"
                      value={formDraft.baseSalary}
                      onChange={(e) => setFormDraft((d) => ({ ...d, baseSalary: e.target.value }))}
                    />
                  </label>
                  <label>
                    <span>{t.form.paymentMethod}</span>
                    <select value={formDraft.paymentMethod} onChange={(e) => setFormDraft((d) => ({ ...d, paymentMethod: e.target.value }))}>
                      <option value="cash">{t.methods.cash}</option>
                      <option value="check">{t.methods.check}</option>
                      <option value="transfer">{t.methods.transfer}</option>
                    </select>
                  </label>
                  {formDraft.paymentMethod === 'transfer' && (
                    <label className="full">
                      <span>{t.form.bankRib}</span>
                      <input dir="ltr" value={formDraft.bankRib} onChange={(e) => setFormDraft((d) => ({ ...d, bankRib: e.target.value }))} />
                    </label>
                  )}
                  {formDraft.category !== 'teacher_hourly' && (
                    <label>
                      <span>{t.form.cnssNumber}</span>
                      <input dir="ltr" value={formDraft.cnssNumber} onChange={(e) => setFormDraft((d) => ({ ...d, cnssNumber: e.target.value }))} />
                    </label>
                  )}
                </>
              )}
              <label className="full">
                <span>{t.form.notes}</span>
                <textarea rows="2" value={formDraft.notes} onChange={(e) => setFormDraft((d) => ({ ...d, notes: e.target.value }))} />
              </label>
            </div>
            <div className="staff-modal-actions">
              <button type="button" className="staff-btn-secondary" onClick={() => setViewMode('directory')}>{t.form.cancel}</button>
              <button type="submit" className="staff-btn-primary" disabled={savingForm}>
                {savingForm ? t.form.saving : t.form.save}
              </button>
            </div>
          </div>
        </form>
      ) : viewMode === 'payroll' && !isSecretary ? (
        <div className="staff-page no-print">
          <div className="staff-card">
            <div className="staff-toolbar">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{t.payroll.title}</h2>
                <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: '0.88rem' }}>{t.payroll.subtitle}</p>
              </div>
              <select
                className="staff-search-input"
                style={{ maxWidth: 200, minWidth: 160 }}
                value={periodKey}
                onChange={(e) => setPeriodKey(e.target.value)}
              >
                {PAYROLL_PERIODS.map((p) => (
                  <option key={p.key} value={p.key}>{isAr ? p.ar : p.fr}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="staff-kpis">
            <div className="staff-kpi-card">
              <span>{t.payroll.totalGross}</span>
              <strong><bdi dir="ltr">{formatMoney(payrollData?.kpis?.totalGross || 0)}</bdi> {t.currency}</strong>
            </div>
            <div className="staff-kpi-card">
              <span>{t.payroll.totalPaid}</span>
              <strong className="is-paid"><bdi dir="ltr">{formatMoney(payrollData?.kpis?.totalPaid || 0)}</bdi> {t.currency}</strong>
            </div>
            <div className="staff-kpi-card">
              <span>{t.payroll.totalRemaining}</span>
              <strong className="is-due"><bdi dir="ltr">{formatMoney(payrollData?.kpis?.totalRemaining || 0)}</bdi> {t.currency}</strong>
            </div>
          </div>

          <section className="staff-card">
            {payrollLoading ? (
              <p className="student-document-empty">...</p>
            ) : !(payrollData?.rows?.length) ? (
              <p className="student-document-empty">{t.empty}</p>
            ) : (
              <div className="staff-table-wrap">
                <table className="staff-table">
                  <thead>
                    <tr>
                      <th>{t.cols.name}</th>
                      <th>{t.cols.category}</th>
                      <th>{t.payroll.hours}</th>
                      <th>{t.payroll.gross}</th>
                      <th>{t.payroll.advances}</th>
                      <th>{t.payroll.paid}</th>
                      <th>{t.payroll.remaining}</th>
                      <th>{t.cols.status}</th>
                      <th>{t.cols.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payrollData.rows.map((row) => (
                      <tr key={row.staffId}>
                        <td><strong>{row.fullName}</strong></td>
                        <td>
                          <span className={`staff-badge ${CATEGORY_BADGE_CLASS[row.category] || 'is-gray'}`}>
                            {t.categories[row.category]}
                          </span>
                        </td>
                        <td>
                          {row.salaryType === 'hourly' ? (
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              dir="ltr"
                              className="staff-hours-input"
                              defaultValue={row.hoursWorked}
                              onBlur={(e) => {
                                if (Number(e.target.value) !== row.hoursWorked) {
                                  handleHoursChange(row, e.target.value)
                                }
                              }}
                            />
                          ) : '—'}
                        </td>
                        <td><bdi dir="ltr">{formatMoney(row.grossDue)}</bdi> {t.currency}</td>
                        <td><bdi dir="ltr">{formatMoney(row.advancesPaid)}</bdi> {t.currency}</td>
                        <td><bdi dir="ltr">{formatMoney(row.totalPaid)}</bdi> {t.currency}</td>
                        <td><strong><bdi dir="ltr">{formatMoney(row.remaining)}</bdi> {t.currency}</strong></td>
                        <td>
                          <span className={`staff-badge ${row.status === 'paid' ? 'is-green' : row.status === 'partial' ? 'is-amber' : 'is-red'}`}>
                            {t.payrollStatuses[row.status]}
                          </span>
                        </td>
                        <td>
                          <div className="staff-row-actions">
                            <button type="button" className="is-primary" onClick={() => openPayModal(row, 'salary')}>{t.payroll.paySalary}</button>
                            <button type="button" onClick={() => openPayModal(row, 'advance')}>{t.payroll.payAdvance}</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {payrollData?.entries?.length > 0 && (
            <section className="staff-card">
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{t.payroll.historyTitle}</h3>
              <div className="staff-table-wrap">
                <table className="staff-table">
                  <thead>
                    <tr>
                      <th>{t.payroll.paidAt}</th>
                      <th>{t.cols.name}</th>
                      <th>{t.cols.category}</th>
                      <th>{t.payroll.amount}</th>
                      <th>{t.payroll.method}</th>
                      <th>{t.payroll.reference}</th>
                      <th>{t.cols.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payrollData.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td dir="ltr">{entry.paidAt}</td>
                        <td><strong>{entry.staffName}</strong></td>
                        <td>{entry.entryType === 'advance' ? t.payroll.advanceTypeLabel : t.payroll.salaryTypeLabel}</td>
                        <td><strong><bdi dir="ltr">{formatMoney(entry.amountPaid)}</bdi> {t.currency}</strong></td>
                        <td>{t.methods[entry.paymentMethod]}</td>
                        <td dir="ltr">{entry.reference || '—'}</td>
                        <td>
                          <div className="staff-row-actions">
                            <button type="button" onClick={() => triggerPrintReceipt(entry)}>{t.payroll.print}</button>
                            <button type="button" className="is-delete" title={t.delete} aria-label={t.delete} onClick={() => handleDeletePayrollEntry(entry.id)}><Icon name="trash" size={17} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="staff-page no-print">
          <div className="staff-summary-grid">
            <div className="staff-summary-tile tone-indigo">
              <div className="staff-summary-meta">
                <span>{isAr ? 'إجمالي الموظفين' : 'Total personnel'}</span>
                <strong>{staff.length}</strong>
              </div>
              <div className="staff-summary-icon" aria-hidden="true">👥</div>
            </div>
            <div className="staff-summary-tile tone-purple">
              <div className="staff-summary-meta">
                <span>{t.tabs.teachers}</span>
                <strong>{tabCounts.teachers}</strong>
              </div>
              <div className="staff-summary-icon" aria-hidden="true">👨‍🏫</div>
            </div>
            <div className="staff-summary-tile tone-emerald">
              <div className="staff-summary-meta">
                <span>{t.tabs.administrators}</span>
                <strong>{tabCounts.administrators}</strong>
              </div>
              <div className="staff-summary-icon" aria-hidden="true">💼</div>
            </div>
            <div className="staff-summary-tile tone-amber">
              <div className="staff-summary-meta">
                <span>{isAr ? 'النقل والأعوان' : 'Transport & Agents'}</span>
                <strong>{tabCounts.drivers + tabCounts.assistants_agents}</strong>
              </div>
              <div className="staff-summary-icon" aria-hidden="true">🚌</div>
            </div>
          </div>

          <div className="staff-tabs" role="tablist">
            {Object.keys(TAB_CATEGORIES).map((tabKey) => (
              <button
                key={tabKey}
                type="button"
                role="tab"
                aria-selected={activeTab === tabKey}
                className={`staff-tab-btn${activeTab === tabKey ? ' active' : ''}`}
                onClick={() => { setActiveTab(tabKey); setSubFilter('all') }}
              >
                <span>{t.tabs[tabKey]}</span>
                <span className="staff-tab-count">{tabCounts[tabKey]}</span>
              </button>
            ))}
          </div>

          <section className="staff-card">
            <div className="staff-toolbar">
              <input
                type="search"
                className="staff-search-input"
                placeholder={t.searchPlaceholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {activeTab === 'teachers' && (
                <div className="staff-subfilters">
                  {['all', 'teacher_permanent', 'teacher_hourly'].map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`staff-chip-btn${subFilter === f ? ' active' : ''}`}
                      onClick={() => setSubFilter(f)}
                    >
                      {t.subFilters[f]}
                    </button>
                  ))}
                  <button type="button" className="staff-btn-secondary" style={{ height: 34, padding: '0 12px', fontSize: '0.82rem' }} onClick={downloadTeachersTemplate}>
                    {isAr ? 'تحميل نموذج Excel' : 'Modèle Excel'}
                  </button>
                  <label className="staff-btn-primary" style={{ height: 34, padding: '0 12px', fontSize: '0.82rem', cursor: 'pointer' }}>
                    {importing ? (isAr ? 'جاري الاستيراد...' : 'Import...') : (isAr ? 'استيراد من Excel' : 'Importer Excel')}
                    <input type="file" accept=".xlsx,.xls" hidden disabled={importing} onChange={handleImportTeachersExcel} />
                  </label>
                </div>
              )}
              {activeTab === 'assistants_agents' && (
                <div className="staff-subfilters">
                  {['all', 'bus_assistant', 'agent'].map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`staff-chip-btn${subFilter === f ? ' active' : ''}`}
                      onClick={() => setSubFilter(f)}
                    >
                      {t.subFilters[f]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {loading ? (
              <p className="student-document-empty">...</p>
            ) : filteredStaff.length === 0 ? (
              <div className="staff-empty-state">
                <div className="staff-empty-icon" aria-hidden="true">👤</div>
                <p>{t.empty}</p>
                <button type="button" className="staff-btn-primary" onClick={openCreateModal}>
                  <span>+</span> {t.addStaff}
                </button>
              </div>
            ) : (
              <div className="staff-table-wrap">
                <table className="staff-table">
                  <thead>
                    <tr>
                      <th>{t.cols.name}</th>
                      <th>{t.cols.category}</th>
                      <th>{activeTab === 'teachers' ? (isAr ? 'المادة' : 'Matière') : t.cols.roleTitle}</th>
                      {activeTab === 'teachers' && <th>{isAr ? 'الأقسام المسندة' : 'Classes assignées'}</th>}
                      <th>{t.cols.status}</th>
                      <th>{t.cols.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStaff.map((member) => {
                      const initials = String(member.fullName || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0] || '').join('').toUpperCase()
                      return (
                      <tr key={member.id}>
                        <td>
                          <div className="staff-person-cell">
                            <span className={`staff-avatar ${CATEGORY_BADGE_CLASS[member.category] || 'is-gray'}`} aria-hidden="true">{initials}</span>
                            <button type="button" className="staff-name-btn" onClick={() => openProfile(member.id)}>
                              {member.fullName}
                            </button>
                          </div>
                        </td>
                        <td>
                          <span className={`staff-badge ${CATEGORY_BADGE_CLASS[member.category] || 'is-gray'}`}>
                            {isAr && member.category === 'teacher_hourly' ? 'غير قار' : t.categories[member.category]}
                          </span>
                        </td>
                        <td>{activeTab === 'teachers' ? (member.details?.subject || '—') : (member.roleTitle || '—')}</td>
                        {activeTab === 'teachers' && (
                          <td>
                            {(member.details?.assignments || []).map((assignment) => assignment.className).filter(Boolean).join('، ') || '—'}
                          </td>
                        )}
                        <td>
                          <span className={`staff-badge ${member.status === 'active' ? 'is-green' : 'is-red'}`}>
                            {t.statuses[member.status]}
                          </span>
                        </td>
                        <td>
                          <div className="staff-row-actions">
                            <button type="button" className="is-primary" title={t.open} aria-label={t.open} onClick={() => openProfile(member.id)}><Icon name="eye" size={17} /></button>
                            <button type="button" title={t.edit} aria-label={t.edit} onClick={() => openEditModal(member)}><Icon name="edit" size={17} /></button>
                            {!isSecretary && (
                              <button type="button" className="is-delete" title={t.delete} aria-label={t.delete} onClick={() => handleDeleteStaff(member.id)}><Icon name="trash" size={17} /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {payModal && !isSecretary && (
        <div className="staff-modal-backdrop no-print" role="dialog" aria-modal="true">
          <div className="staff-modal">
            <div className="staff-modal-head">
              <h2>{payModal.entryType === 'advance' ? t.payroll.payAdvance : t.payroll.paySalary} — {payModal.row.fullName}</h2>
              <button type="button" className="pay-clear-btn" onClick={() => setPayModal(null)}>{t.form.cancel}</button>
            </div>
            <div className="staff-form-grid">
              <label>
                <span>{t.payroll.amount}</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  dir="ltr"
                  value={payForm.amountPaid}
                  onChange={(e) => setPayForm((f) => ({ ...f, amountPaid: e.target.value }))}
                />
              </label>
              <label>
                <span>{t.payroll.method}</span>
                <select value={payForm.paymentMethod} onChange={(e) => setPayForm((f) => ({ ...f, paymentMethod: e.target.value }))}>
                  <option value="cash">{t.methods.cash}</option>
                  <option value="check">{t.methods.check}</option>
                  <option value="transfer">{t.methods.transfer}</option>
                </select>
              </label>
              <label>
                <span>{t.payroll.paidAt}</span>
                <input type="date" value={payForm.paidAt} onChange={(e) => setPayForm((f) => ({ ...f, paidAt: e.target.value }))} />
              </label>
              <label>
                <span>{t.payroll.reference}</span>
                <input dir="ltr" value={payForm.reference} onChange={(e) => setPayForm((f) => ({ ...f, reference: e.target.value }))} />
              </label>
              <label className="full">
                <span>{t.form.notes}</span>
                <input value={payForm.notes} onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))} />
              </label>
            </div>
            <div className="staff-modal-actions">
              <button type="button" className="students-save-button" disabled={savingPay || Number(payForm.amountPaid) <= 0} onClick={() => handleSavePayroll(false)}>
                {t.payroll.savePay}
              </button>
              <button type="button" className="students-import-button" disabled={savingPay || Number(payForm.amountPaid) <= 0} onClick={() => handleSavePayroll(true)}>
                {t.payroll.saveAndPrint}
              </button>
            </div>
          </div>
        </div>
      )}

      {printReceipt && (
        <section className="staff-print-receipt" aria-hidden="true">
          <div className="reg-receipt-header">
            <div className="reg-receipt-brand">
              {identity.logo && <img src={identity.logo} alt="" />}
              <div>
                <strong>{identity.name || (isAr ? 'المؤسسة التعليمية' : 'Établissement scolaire')}</strong>
                <small>{identity.academicYear}</small>
              </div>
            </div>
            <div className="reg-receipt-meta">
              <h2>{t.payroll.receiptTitle}</h2>
              <p>{t.payroll.paidAt}: <b dir="ltr">{printReceipt.paidAt}</b></p>
              {printReceipt.reference && <p>{t.payroll.reference}: <b dir="ltr">{printReceipt.reference}</b></p>}
            </div>
          </div>

          <dl className="reg-receipt-info">
            <div><dt>{t.cols.name}</dt><dd>{printReceipt.staffName}</dd></div>
            <div><dt>{t.cols.category}</dt><dd>{t.categories[printReceipt.category] || printReceipt.category}</dd></div>
            <div><dt>{isAr ? 'الشهر' : 'Mois'}</dt><dd>{periodLabel(printReceipt.periodKey)}</dd></div>
            <div><dt>{t.payroll.method}</dt><dd>{t.methods[printReceipt.paymentMethod] || printReceipt.paymentMethod}</dd></div>
          </dl>

          <table className="reg-receipt-table">
            <tbody>
              <tr>
                <td>{printReceipt.entryType === 'advance' ? t.payroll.advanceTypeLabel : t.payroll.salaryTypeLabel}</td>
                <td><bdi dir="ltr">{formatMoney(printReceipt.amountPaid)}</bdi> {t.currency}</td>
              </tr>
            </tbody>
          </table>

          <div className="reg-receipt-signatures">
            <div><span>{t.payroll.accountantSig}</span></div>
            <div><span>{t.payroll.staffSig}</span></div>
          </div>
        </section>
      )}
    </div>
  )
}
