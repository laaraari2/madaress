import { useEffect, useMemo, useRef, useState } from 'react'
import { createStudent, fetchStudentProfile, updateStudent, updateStudentPhoto } from '../../data/studentsApi'
import { recordStudentPayment } from '../../data/paymentsApi'
import Icon from '../ui/Icon'
import './NewRegistration.css'

const PRICE_REGISTRATION_KEY = 'institution-registration-fee'
const ALL_MONTH_KEYS = ['09', '10', '11', '12', '01', '02', '03', '04', '05', '06']
const PERIOD_LABELS = {
  ar: {
    registration: 'واجب التسجيل',
    '09': 'شتنبر',
    '10': 'أكتوبر',
    '11': 'نونبر',
    '12': 'دجنبر',
    '01': 'يناير',
    '02': 'فبراير',
    '03': 'مارس',
    '04': 'أبريل',
    '05': 'ماي',
    '06': 'يونيو',
  },
  fr: {
    registration: 'Inscription',
    '09': 'Septembre',
    '10': 'Octobre',
    '11': 'Novembre',
    '12': 'Décembre',
    '01': 'Janvier',
    '02': 'Février',
    '03': 'Mars',
    '04': 'Avril',
    '05': 'Mai',
    '06': 'Juin',
  },
}

const copy = {
  ar: {
    back: 'العودة إلى لائحة التلاميذ',
    eyebrow: 'التسجيل الأولي',
    accountantEyebrow: 'شباك المحاسبة — تسجيل أولي سريع',
    newTitle: 'تسجيل تلميذ جديد',
    editTitle: 'تعديل ملف التلميذ',
    completeTitle: 'استكمال ملف التلميذ',
    subtitle: 'أدخل بيانات التلميذ، التوجيه الدراسي، الوثائق، والخدمات المطلوبة.',
    accountantSubtitle: 'أدخل الاسم، القسم، ورقم التوصيل فقط؛ وستُكمل الكاتبة باقي المعلومات لاحقاً.',
    receiptPaidBadge: (num) => `مؤدّى ✓ · رقم التوصيل: ${num}`,
    modes: {
      quick: 'تسجيل أولي سريع',
      full: 'تسجيل كامل',
    },
    renewalSearch: {
      title: 'اختر نوع التسجيل أولاً',
      searchLabel: 'ابحث عن التلميذ المسجل مسبقاً (بالاسم أو رمز مسار)',
      searchPlaceholder: 'اكتب اسم التلميذ أو رمز مسار...',
      noMatches: 'لا يوجد تلميذ مطابق في اللائحة.',
      selectedHint: (name, className) => `تم اختيار: ${name} (${className}) — يمكنك تعديل القسم وإدخال رقم التوصيل.`,
      clearSelection: 'تغيير التلميذ',
    },
    sections: {
      quickEntry: 'البيانات الأولية للتسجيل (المحاسبة)',
      identity: 'البيانات الشخصية للتلميذ',
      guardian: 'بيانات ولي الأمر والتواصل',
      academic: 'التوجيه الدراسي',
      documents: 'ملف الوثائق المطلوبة',
      services: 'الخدمات المدرسية الإضافية',
      discount: 'التخفيض المالي (اختياري)',
      paymentPlan: 'الفترات المؤدّاة عند التسجيل',
    },
    paymentPlan: {
      presets: {
        reg_only: 'التسجيل فقط',
        reg_sep: 'التسجيل + شتنبر',
        reg_jun: 'التسجيل + يونيو',
        full_year: 'السنة كاملة (10 أشهر)',
        later: 'بدون أداء الآن',
      },
      customToggle: 'تحديد أشهر مخصصة',
      methodLabel: 'طريقة الأداء',
      methods: { cash: 'نقداً', check: 'شيك', transfer: 'تحويل بنكي' },
      amountPaidNow: 'المبلغ المؤدّى الآن',
      dueForSelected: 'المستحق للفترات المحددة',
      remainingBalance: 'الباقي للأداء لاحقاً',
      partialNote: 'تسبيق / أداء جزئي',
      addSibling: '+ إضافة ابن آخر لنفس التوصيل',
      siblingsTitle: (n) => `الأبناء في هذا التوصيل (${n})`,
      addingChildIndex: (n) => `جاري إدخال بيانات الابن رقم ${n} لنفس التوصيل`,
      editSibling: 'تعديل',
      removeSibling: 'إزالة',
      familyTotal: 'المجموع الموحّد للعائلة',
    },
    fields: {
      massar: 'رمز مسار',
      surname: 'النسب',
      firstName: 'الاسم الشخصي',
      gender: 'النوع',
      selectGender: 'اختر النوع',
      male: 'ذكر',
      female: 'أنثى',
      birthDate: 'تاريخ الازدياد',
      birthPlace: 'مكان الازدياد',
      photo: 'الصورة الشخصية',
      uploadPhoto: 'اختيار صورة',
      changePhoto: 'تغيير الصورة',
      removePhoto: 'إزالة',
      photoHint: 'PNG أو JPG أو WebP بحد أقصى 2 ميغابايت',
      fatherName: 'اسم الأب / الوصي',
      phone: 'رقم الهاتف الأساسي',
      emergencyPhone: 'هاتف الطوارئ (اختياري)',
      address: 'العنوان السكني',
      notes: 'ملاحظات إدارية أو صحية (اختياري)',
      receiptNumber: 'رقم التوصيل',
      receiptPlaceholder: 'مثال: REC-2026-001',
      registrationType: 'نوع التسجيل',
      discountType: 'نوع التخفيض',
      discountNone: 'بدون تخفيض',
      discountPercent: 'نسبة مئوية (%)',
      discountFixed: 'مبلغ ثابت (درهم)',
      discountValue: 'قيمة التخفيض',
      discountScope: 'نطاق التطبيق',
      scopeTuition: 'الواجب الشهري للتمدرس فقط',
      scopeTuitionReg: 'التمدرس + واجب التسجيل',
      scopeAll: 'الإجمالي (مع الخدمات)',
      discountReason: 'سبب التخفيض',
      discountReasonPlaceholder: 'مثال: تخفيض الإخوة، حالة اجتماعية، ابن موظف...',
      cycle: 'السلك الدراسي',
      selectCycle: 'اختر السلك',
      level: 'المستوى الدراسي',
      selectLevel: 'اختر المستوى',
      className: 'القسم',
      selectClass: 'اختر القسم',
      status: 'حالة التسجيل',
    },
    registrationTypes: { new: 'تسجيل جديد', renewal: 'إعادة تسجيل' },
    statuses: { active: 'مسجَّل', pending: 'قيد الانتظار' },
    duplicateMassarWarning: 'تنبيه: رمز مسار هذا مسجَّل مسبقاً في اللائحة.',
    capacityLabel: (used, total) => `${used} / ${total} مقعد`,
    capacityFull: 'القسم ممتلئ حالياً',
    docsSelectPrompt: 'اختر المستوى ونوع التسجيل لعرض الوثائق المطلوبة تلقائياً.',
    docsNone: 'لا توجد وثائق مطلوبة لهذا المستوى ونوع التسجيل.',
    docReceived: 'تم الاستلام',
    docMissing: 'ناقص',
    otherDocPlaceholder: 'حدد اسم الوثيقة الأخرى (اختياري)...',
    servicesEmpty: 'لا توجد خدمات إضافية مفعّلة في الإعدادات حالياً.',
    servicesDefaultHint: 'لم يتم تفعيل خدمات خاصة في الإعدادات بعد — يمكنك اختيار الخدمات المطلوبة مباشرة:',
    perMonth: 'درهم / شهر',
    summary: {
      title: 'ملخص التسجيل الأولي',
      note: 'تقدير أولي فقط — الأداء يتم لاحقاً من ملف التلميذ',
      student: 'التلميذ',
      unnamed: 'تلميذ جديد',
      classLabel: 'القسم',
      unselected: 'غير محدد',
      documents: 'الوثائق المستلمة',
      registrationFee: 'واجب التسجيل',
      monthlyTuition: 'الواجب الشهري',
      servicesTotal: 'الخدمات المختارة',
      discountLine: 'التخفيض',
      estimatedTotal: 'التقدير الأولي الصافي',
      currency: 'درهم',
    },
    actions: {
      saveAndBack: 'حفظ والعودة للائحة',
      saveAndPrint: 'حفظ وطباعة التوصيل',
      saveAndNew: 'حفظ وتسجيل تلميذ آخر',
      saving: 'جاري الحفظ...',
      cancel: 'إلغاء',
    },
    receipt: {
      title: 'توصيل أداء التسجيل',
      number: 'رقم التوصيل',
      date: 'التاريخ',
      student: 'التلميذ(ة)',
      className: 'القسم',
      type: 'نوع التسجيل',
      services: 'الخدمات المختارة',
      none: 'لا توجد',
      accountantSignature: 'توقيع وختم المكلفة بالحسابات',
      parentSignature: 'توقيع ولي الأمر',
    },
    errors: {
      photoTooLarge: 'حجم الصورة يجب ألا يتجاوز 2 ميغابايت.',
      saveFailed: 'تعذر حفظ ملف التلميذ.',
      classRequired: 'يرجى اختيار القسم قبل الحفظ.',
    },
  },
  fr: {
    back: 'Retour à la liste des élèves',
    eyebrow: 'Pré-inscription',
    accountantEyebrow: 'Comptabilité — Enregistrement rapide',
    newTitle: 'Nouvelle inscription',
    editTitle: 'Modifier le dossier',
    completeTitle: 'Compléter le dossier',
    subtitle: 'Renseignez l’identité, l’orientation scolaire, les documents et les services.',
    accountantSubtitle: 'Saisissez uniquement le nom, la classe et le numéro de reçu ; le secrétariat complétera le dossier.',
    receiptPaidBadge: (num) => `Payé ✓ · Reçu N° ${num}`,
    modes: {
      quick: 'Inscription rapide',
      full: 'Inscription complète',
    },
    renewalSearch: {
      title: 'Choisissez d’abord le type d’inscription',
      searchLabel: 'Rechercher un élève déjà inscrit (nom ou code Massar)',
      searchPlaceholder: 'Tapez le nom de l’élève ou le code Massar...',
      noMatches: 'Aucun élève correspondant trouvé.',
      selectedHint: (name, className) => `Élève sélectionné : ${name} (${className}) — ajustez la classe et saisissez le reçu.`,
      clearSelection: 'Changer d’élève',
    },
    sections: {
      quickEntry: 'Données initiales (Comptabilité)',
      identity: 'Identité de l’élève',
      guardian: 'Tuteur et coordonnées',
      academic: 'Orientation scolaire',
      documents: 'Documents requis',
      services: 'Services scolaires complémentaires',
      discount: 'Réduction financière (facultatif)',
      paymentPlan: 'Périodes payées à l’inscription',
    },
    paymentPlan: {
      presets: {
        reg_only: 'Inscription seule',
        reg_sep: 'Inscription + Septembre',
        reg_jun: 'Inscription + Juin',
        full_year: 'Année complète (10 mois)',
        later: 'Sans paiement maintenant',
      },
      customToggle: 'Sélection personnalisée',
      methodLabel: 'Mode de paiement',
      methods: { cash: 'Espèces', check: 'Chèque', transfer: 'Virement' },
      amountPaidNow: 'Montant payé maintenant',
      dueForSelected: 'Total dû (périodes choisies)',
      remainingBalance: 'Reste à payer',
      partialNote: 'Avance / Paiement partiel',
      addSibling: '+ Ajouter un autre enfant au même reçu',
      siblingsTitle: (n) => `Enfants sur ce reçu (${n})`,
      addingChildIndex: (n) => `Saisie de l’enfant N° ${n} pour le même reçu`,
      editSibling: 'Modifier',
      removeSibling: 'Retirer',
      familyTotal: 'Total groupé famille',
    },
    fields: {
      massar: 'Code Massar',
      surname: 'Nom',
      firstName: 'Prénom',
      gender: 'Sexe',
      selectGender: 'Choisir le sexe',
      male: 'Masculin',
      female: 'Féminin',
      birthDate: 'Date de naissance',
      birthPlace: 'Lieu de naissance',
      photo: 'Photo d’identité',
      uploadPhoto: 'Choisir une photo',
      changePhoto: 'Changer',
      removePhoto: 'Retirer',
      photoHint: 'PNG, JPEG ou WebP (max 2 Mo)',
      fatherName: 'Nom du père / tuteur',
      phone: 'Téléphone principal',
      emergencyPhone: 'Téléphone d’urgence (facultatif)',
      address: 'Adresse du domicile',
      notes: 'Remarques médicales ou administratives (facultatif)',
      receiptNumber: 'Numéro de reçu',
      receiptPlaceholder: 'Ex : REC-2026-001',
      registrationType: 'Type d’inscription',
      discountType: 'Type de réduction',
      discountNone: 'Aucune réduction',
      discountPercent: 'Pourcentage (%)',
      discountFixed: 'Montant fixe (DH)',
      discountValue: 'Valeur de réduction',
      discountScope: 'Application sur',
      scopeTuition: 'Mensualité scolaire uniquement',
      scopeTuitionReg: 'Scolarité + frais d’inscription',
      scopeAll: 'Total (avec services)',
      discountReason: 'Motif de la réduction',
      discountReasonPlaceholder: 'Ex : Fratrie, bourse sociale, enfant du personnel...',
      cycle: 'Cycle scolaire',
      selectCycle: 'Choisir un cycle',
      level: 'Niveau scolaire',
      selectLevel: 'Choisir un niveau',
      className: 'Classe',
      selectClass: 'Choisir une classe',
      status: 'Statut d’inscription',
    },
    registrationTypes: { new: 'Nouvelle inscription', renewal: 'Réinscription' },
    statuses: { active: 'Inscrit', pending: 'En attente' },
    duplicateMassarWarning: 'Attention : ce code Massar existe déjà dans la liste.',
    capacityLabel: (used, total) => `${used} / ${total} places`,
    capacityFull: 'Classe complète',
    docsSelectPrompt: 'Sélectionnez le niveau et le type d’inscription pour afficher les documents.',
    docsNone: 'Aucun document requis pour ce niveau et ce type.',
    docReceived: 'Reçu',
    docMissing: 'Manquant',
    otherDocPlaceholder: 'Précisez l’autre document (facultatif)...',
    servicesEmpty: 'Aucun service complémentaire activé dans les paramètres.',
    servicesDefaultHint: 'Aucun service activé dans les paramètres — vous pouvez sélectionner les services souhaités :',
    perMonth: 'DH / mois',
    summary: {
      title: 'Résumé de pré-inscription',
      note: 'Estimation initiale — le paiement se fait plus tard depuis le profil',
      student: 'Élève',
      unnamed: 'Nouvel élève',
      classLabel: 'Classe',
      unselected: 'Non défini',
      documents: 'Documents reçus',
      registrationFee: 'Frais d’inscription',
      monthlyTuition: 'Mensualité scolaire',
      servicesTotal: 'Services choisis',
      discountLine: 'Réduction',
      estimatedTotal: 'Total net estimé',
      currency: 'DH',
    },
    actions: {
      saveAndBack: 'Enregistrer et revenir',
      saveAndPrint: 'Enregistrer et imprimer le reçu',
      saveAndNew: 'Enregistrer et ajouter un autre',
      saving: 'Enregistrement...',
      cancel: 'Annuler',
    },
    receipt: {
      title: 'Reçu de paiement d’inscription',
      number: 'Reçu N°',
      date: 'Date',
      student: 'Élève',
      className: 'Classe',
      type: 'Type d’inscription',
      services: 'Services choisis',
      none: 'Aucun',
      accountantSignature: 'Cachet et signature de la comptable',
      parentSignature: 'Signature du tuteur',
    },
    errors: {
      photoTooLarge: 'La photo ne doit pas dépasser 2 Mo.',
      saveFailed: 'Impossible d’enregistrer le dossier.',
      classRequired: 'Veuillez sélectionner une classe.',
    },
  },
}

const standardDocumentList = [
  { id: 'guardianId', nameAr: 'بطاقة ولي أمر التلميذ', nameFr: 'CNIE du tuteur' },
  { id: 'photos', nameAr: 'الصور', nameFr: 'Photos d’identité' },
  { id: 'leavingCert', nameAr: 'شهادة المغادرة', nameFr: 'Certificat de départ' },
  { id: 'birthCert', nameAr: 'شهادة الازدياد أو نسخة من الحالة المدنية', nameFr: 'Extrait de naissance ou copie d’état civil' },
  { id: 'healthBook', nameAr: 'الدفتر الصحي', nameFr: 'Carnet de santé' },
  { id: 'other', nameAr: 'أخرى', nameFr: 'Autre document' },
]

const serviceLabels = {
  ar: {
    transport: 'النقل المدرسي',
    canteen: 'المطعم المدرسي',
    afterSchoolCare: 'الحراسة والرعاية بعد الدوام',
    extracurricular: 'الأنشطة الموازية',
    clubs: 'الأندية التربوية',
    healthSupport: 'الدعم الصحي',
    library: 'المكتبة المدرسية',
  },
  fr: {
    transport: 'Transport scolaire',
    canteen: 'Cantine scolaire',
    afterSchoolCare: 'Garde après l’école',
    extracurricular: 'Activités parascolaires',
    clubs: 'Clubs éducatifs',
    healthSupport: 'Suivi médical',
    library: 'Bibliothèque',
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

export default function NewRegistration({
  locale,
  userRole = 'director',
  institutionIdentity = { name: '', logo: '' },
  students,
  cycles,
  levels,
  classes,
  pricing,
  services,
  documentRequirements,
  editingStudent,
  onCancel,
  onSaved,
}) {
  const t = copy[locale] || copy.ar
  const sLabels = serviceLabels[locale] || serviceLabels.ar
  const hideFinancial = userRole === 'secretary'
  const isAccountant = userRole === 'accountant'
  const [accountantMode, setAccountantMode] = useState(() => (
    editingStudent && editingStudent.profileCompleted !== false ? 'full' : 'quick'
  ))
  const isAccountantQuick = isAccountant && accountantMode === 'quick'
  const photoInputRef = useRef(null)
  const firstNameInputRef = useRef(null)

  const initialClass = useMemo(
    () => classes.find((item) => item.id === editingStudent?.classId) || null,
    [classes, editingStudent?.classId],
  )
  const initialLevelId = useMemo(() => {
    if (!initialClass) return ''
    return levels.find((l) => l.code === initialClass.levelCode && l.cycleCode === initialClass.cycleCode)?.id
      || levels.find((l) => l.code === initialClass.levelCode)?.id
      || ''
  }, [initialClass, levels])

  const [draft, setDraft] = useState(() => ({
    massarNumber: editingStudent?.massarNumber || '',
    surname: editingStudent?.surname || '',
    firstName: editingStudent?.firstName || '',
    gender: editingStudent?.gender || '',
    birthDate: editingStudent?.birthDate || '',
    birthPlace: editingStudent?.birthPlace || '',
    fatherName: editingStudent?.fatherName || '',
    phone: editingStudent?.phone || '',
    emergencyPhone: editingStudent?.emergencyPhone || '',
    address: editingStudent?.address || '',
    notes: editingStudent?.notes || '',
    classId: editingStudent?.classId || '',
    status: editingStudent?.status || 'active',
    registrationType: editingStudent?.registrationType === 'unassigned' ? 'new' : (editingStudent?.registrationType || 'new'),
    receiptNumber: editingStudent?.receiptNumber || '',
    discountType: editingStudent?.discountType || 'none',
    discountValue: editingStudent?.discountValue ? String(editingStudent.discountValue) : '',
    discountScope: editingStudent?.discountScope || 'tuition',
    discountReason: editingStudent?.discountReason || '',
    serviceIds: editingStudent?.serviceIds || [],
  }))

  const [selectedCycleCode, setSelectedCycleCode] = useState(() => initialClass?.cycleCode || '')
  const [selectedLevelId, setSelectedLevelId] = useState(() => initialLevelId)
  const [renewalQuery, setRenewalQuery] = useState('')
  const [selectedRenewalId, setSelectedRenewalId] = useState('')
  const [documentStatuses, setDocumentStatuses] = useState({})
  const [standardDocuments, setStandardDocuments] = useState(() => ({
    items: editingStudent?.standardDocuments?.items || {},
    otherText: editingStudent?.standardDocuments?.otherText || '',
  }))
  const [photoDataUrl, setPhotoDataUrl] = useState('')
  const [paymentPreset, setPaymentPreset] = useState('later')
  const [selectedPeriods, setSelectedPeriods] = useState([])
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [customAmountNow, setCustomAmountNow] = useState('')
  const [familyBatch, setFamilyBatch] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!editingStudent?.id) return
    let cancelled = false
    fetchStudentProfile(editingStudent.id, locale)
      .then((profile) => {
        if (cancelled || !profile?.documentChecklist) return
        setDocumentStatuses(
          Object.fromEntries(profile.documentChecklist.map((doc) => [doc.requirementId, doc.status])),
        )
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [editingStudent?.id, locale])

  const renewalMatches = useMemo(() => {
    const q = renewalQuery.trim().toLowerCase()
    if (!q || editingStudent || draft.registrationType !== 'renewal') return []
    return students
      .filter((s) => {
        const full = `${s.firstName || ''} ${s.surname || ''} ${s.surname || ''} ${s.firstName || ''}`.toLowerCase()
        return full.includes(q) || String(s.massarNumber || '').toLowerCase().includes(q)
      })
      .slice(0, 8)
  }, [renewalQuery, students, editingStudent, draft.registrationType])

  const selectedRenewalStudent = useMemo(
    () => (selectedRenewalId ? students.find((s) => s.id === selectedRenewalId) || null : null),
    [selectedRenewalId, students],
  )

  const selectRenewalStudent = (student) => {
    setSelectedRenewalId(student.id)
    setRenewalQuery(`${student.firstName} ${student.surname}`.trim())
    const studentClass = classes.find((c) => c.id === student.classId)
    if (studentClass) {
      setSelectedCycleCode(studentClass.cycleCode)
      const lvl = levels.find((l) => l.code === studentClass.levelCode && l.cycleCode === studentClass.cycleCode)
        || levels.find((l) => l.code === studentClass.levelCode)
      setSelectedLevelId(lvl?.id || '')
    }
    setDraft((prev) => ({
      ...prev,
      massarNumber: student.massarNumber || '',
      surname: student.surname || '',
      firstName: student.firstName || '',
      gender: student.gender || '',
      birthDate: student.birthDate || '',
      birthPlace: student.birthPlace || '',
      fatherName: student.fatherName || '',
      phone: student.phone || '',
      emergencyPhone: student.emergencyPhone || '',
      address: student.address || '',
      notes: student.notes || '',
      classId: student.classId || prev.classId,
      status: student.status || 'active',
      registrationType: 'renewal',
      discountType: student.discountType || 'none',
      discountValue: student.discountValue ? String(student.discountValue) : '',
      discountScope: student.discountScope || 'tuition',
      discountReason: student.discountReason || '',
      serviceIds: student.serviceIds || [],
    }))
    if (student.standardDocuments) {
      setStandardDocuments({
        items: student.standardDocuments.items || {},
        otherText: student.standardDocuments.otherText || '',
      })
    }
  }

  const clearRenewalSelection = () => {
    setSelectedRenewalId('')
    setRenewalQuery('')
    setDraft((prev) => ({
      ...prev,
      massarNumber: '',
      surname: '',
      firstName: '',
      gender: '',
      birthDate: '',
      birthPlace: '',
      fatherName: '',
      phone: '',
      emergencyPhone: '',
      address: '',
      notes: '',
      serviceIds: [],
    }))
  }

  const filteredLevels = useMemo(
    () => (selectedCycleCode ? levels.filter((level) => level.cycleCode === selectedCycleCode) : levels),
    [levels, selectedCycleCode],
  )

  const selectedLevelObj = useMemo(
    () => levels.find((level) => level.id === selectedLevelId) || null,
    [levels, selectedLevelId],
  )

  const filteredClasses = useMemo(() => {
    if (selectedLevelObj) {
      return classes.filter(
        (item) => item.levelCode === selectedLevelObj.code && (!selectedCycleCode || item.cycleCode === selectedCycleCode),
      )
    }
    if (selectedCycleCode) return classes.filter((item) => item.cycleCode === selectedCycleCode)
    return classes
  }, [classes, selectedCycleCode, selectedLevelObj])

  const selectedClass = useMemo(
    () => classes.find((item) => item.id === draft.classId) || null,
    [classes, draft.classId],
  )

  const activeLevel = useMemo(() => {
    if (selectedClass) {
      return levels.find((item) => item.code === selectedClass.levelCode && item.cycleCode === selectedClass.cycleCode)
        || levels.find((item) => item.code === selectedClass.levelCode)
        || null
    }
    return selectedLevelObj
  }, [levels, selectedClass, selectedLevelObj])

  const classEnrollmentCount = useMemo(() => {
    if (!selectedClass) return 0
    return students.filter((s) => s.classId === selectedClass.id && s.id !== editingStudent?.id).length
  }, [students, selectedClass, editingStudent?.id])

  const duplicateMassar = useMemo(() => {
    const code = draft.massarNumber.trim().toLowerCase()
    if (!code) return false
    return students.some((s) => s.massarNumber.trim().toLowerCase() === code && s.id !== editingStudent?.id)
  }, [draft.massarNumber, students, editingStudent?.id])

  const applicableDocuments = useMemo(() => {
    if (!activeLevel || !['new', 'renewal'].includes(draft.registrationType)) return []
    return documentRequirements.filter(
      (req) => req.levelId === activeLevel.id && req.registrationType === draft.registrationType,
    )
  }, [documentRequirements, activeLevel, draft.registrationType])

  const useStandardDocs = applicableDocuments.length === 0

  const totalDocumentsCount = useStandardDocs ? standardDocumentList.length : applicableDocuments.length

  const receivedDocumentsCount = useMemo(() => {
    if (useStandardDocs) {
      return standardDocumentList.filter((doc) => standardDocuments.items?.[doc.id] === 'received').length
    }
    return applicableDocuments.filter((doc) => documentStatuses[doc.id] === 'received').length
  }, [useStandardDocs, standardDocuments.items, applicableDocuments, documentStatuses])

  const allServices = useMemo(
    () => Object.entries(services || {}).sort(([, a], [, b]) => Number(Boolean(b?.enabled)) - Number(Boolean(a?.enabled))),
    [services],
  )
  const visibleServices = allServices

  const registrationFee = useMemo(
    () => (selectedClass && draft.registrationType === 'new' ? toMoney(pricing?.[PRICE_REGISTRATION_KEY]) : 0),
    [selectedClass, pricing, draft.registrationType],
  )

  const monthlyTuition = useMemo(() => {
    if (!activeLevel) return 0
    return toMoney(pricing?.[JSON.stringify([activeLevel.cycleCode, activeLevel.code])])
  }, [pricing, activeLevel])

  const servicesTotal = useMemo(
    () => draft.serviceIds.reduce((sum, key) => sum + toMoney(services?.[key]?.amount), 0),
    [draft.serviceIds, services],
  )

  const grossTotal = registrationFee + monthlyTuition + servicesTotal

  const netPerUnit = useMemo(() => {
    const dType = draft.discountType || 'none'
    const dVal = toMoney(draft.discountValue)
    const dScope = draft.discountScope || 'tuition'

    let regNet = registrationFee
    const monthGross = monthlyTuition + servicesTotal
    let monthNet = monthGross

    if (dType !== 'none' && dVal > 0) {
      if (dScope === 'tuition') {
        const disc = dType === 'percent' ? monthlyTuition * (Math.min(100, dVal) / 100) : Math.min(monthlyTuition, dVal)
        monthNet = Math.max(0, monthGross - disc)
      } else if (dScope === 'tuition_and_registration') {
        const monthDisc = dType === 'percent' ? monthlyTuition * (Math.min(100, dVal) / 100) : Math.min(monthlyTuition, dVal)
        const regDisc = dType === 'percent' ? registrationFee * (Math.min(100, dVal) / 100) : Math.min(registrationFee, dVal)
        monthNet = Math.max(0, monthGross - monthDisc)
        regNet = Math.max(0, registrationFee - regDisc)
      } else {
        const monthDisc = dType === 'percent' ? monthGross * (Math.min(100, dVal) / 100) : Math.min(monthGross, dVal)
        const regDisc = dType === 'percent' ? registrationFee * (Math.min(100, dVal) / 100) : Math.min(registrationFee, dVal)
        monthNet = Math.max(0, monthGross - monthDisc)
        regNet = Math.max(0, registrationFee - regDisc)
      }
    }

    return {
      registration: Math.round(regNet * 100) / 100,
      monthly: Math.round(monthNet * 100) / 100,
    }
  }, [registrationFee, monthlyTuition, servicesTotal, draft.discountType, draft.discountValue, draft.discountScope])

  const discountAmount = Math.max(0, Math.round((grossTotal - (netPerUnit.registration + netPerUnit.monthly)) * 100) / 100)

  const selectedDueNow = useMemo(() => {
    let total = 0
    for (const key of selectedPeriods) {
      total += key === 'registration' ? netPerUnit.registration : netPerUnit.monthly
    }
    return Math.round(total * 100) / 100
  }, [selectedPeriods, netPerUnit])

  const selectedMonthCount = useMemo(
    () => selectedPeriods.filter((key) => key !== 'registration').length,
    [selectedPeriods],
  )
  const summaryRegistrationFee = selectedPeriods.includes('registration') ? registrationFee : 0
  const summaryMonthlyTuition = selectedMonthCount > 0 ? monthlyTuition * selectedMonthCount : 0
  const summaryServicesTotal = selectedMonthCount > 0 ? servicesTotal * selectedMonthCount : 0

  const currentPayNow = customAmountNow !== '' ? toMoney(customAmountNow) : selectedDueNow
  const remainingNow = Math.max(0, Math.round((selectedDueNow - currentPayNow) * 100) / 100)
  const estimatedTotal = selectedPeriods.length > 0 ? currentPayNow : 0
  const familyBatchTotal = useMemo(
    () => familyBatch.reduce((sum, item) => sum + item.totalNow, 0),
    [familyBatch],
  )
  const grandTotalNow = Math.round((familyBatchTotal + currentPayNow) * 100) / 100

  const applyPaymentPreset = (preset) => {
    setPaymentPreset(preset)
    setCustomAmountNow('')
    if (preset === 'reg_only') setSelectedPeriods(['registration'])
    else if (preset === 'reg_sep') setSelectedPeriods(['registration', '09'])
    else if (preset === 'reg_jun') setSelectedPeriods(['registration', '06'])
    else if (preset === 'full_year') setSelectedPeriods(['registration', ...ALL_MONTH_KEYS])
    else if (preset === 'later') setSelectedPeriods([])
  }

  const togglePeriodKey = (key) => {
    setPaymentPreset('custom')
    setCustomAmountNow('')
    setSelectedPeriods((prev) => (
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    ))
  }

  const handleCycleChange = (cycleCode) => {
    setSelectedCycleCode(cycleCode)
    setSelectedLevelId('')
    setDraft((prev) => ({ ...prev, classId: '' }))
  }

  const handleLevelChange = (levelId) => {
    setSelectedLevelId(levelId)
    const levelObj = levels.find((l) => l.id === levelId)
    if (levelObj) setSelectedCycleCode(levelObj.cycleCode)
    const matchingClasses = levelObj
      ? classes.filter((c) => c.levelCode === levelObj.code && c.cycleCode === levelObj.cycleCode)
      : []
    setDraft((prev) => ({
      ...prev,
      classId: matchingClasses.length === 1 ? matchingClasses[0].id : '',
    }))
  }

  const handleClassChange = (classId) => {
    const classObj = classes.find((c) => c.id === classId)
    if (classObj) {
      setSelectedCycleCode(classObj.cycleCode)
      const levelObj = levels.find((l) => l.code === classObj.levelCode && l.cycleCode === classObj.cycleCode)
        || levels.find((l) => l.code === classObj.levelCode)
      setSelectedLevelId(levelObj?.id || '')
    }
    setDraft((prev) => ({ ...prev, classId }))
  }

  const toggleService = (key) => {
    setDraft((prev) => ({
      ...prev,
      serviceIds: prev.serviceIds.includes(key)
        ? prev.serviceIds.filter((item) => item !== key)
        : [...prev.serviceIds, key],
    }))
  }

  const toggleDocument = (docId) => {
    setDocumentStatuses((prev) => ({
      ...prev,
      [docId]: prev[docId] === 'received' ? 'missing' : 'received',
    }))
  }

  const toggleStandardDocument = (docId) => {
    setStandardDocuments((prev) => ({
      ...prev,
      items: {
        ...(prev.items || {}),
        [docId]: prev.items?.[docId] === 'received' ? 'missing' : 'received',
      },
    }))
  }

  const handlePhotoSelect = (event) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      setError(t.errors.photoTooLarge)
      return
    }
    setError('')
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoDataUrl(reader.result)
    }
    reader.readAsDataURL(file)
  }

  const resetForNext = () => {
    setDraft({
      massarNumber: '',
      surname: '',
      firstName: '',
      gender: '',
      birthDate: '',
      birthPlace: '',
      fatherName: '',
      phone: '',
      emergencyPhone: '',
      address: '',
      notes: '',
      classId: draft.classId,
      status: 'active',
      registrationType: 'new',
      receiptNumber: '',
      discountType: 'none',
      discountValue: '',
      discountScope: 'tuition',
      discountReason: '',
      serviceIds: [],
    })
    setDocumentStatuses({})
    setStandardDocuments({ items: {}, otherText: '' })
    setRenewalQuery('')
    setSelectedRenewalId('')
    setPhotoDataUrl('')
    setCustomAmountNow('')
    setFamilyBatch([])
    setError('')
  }

  const buildCurrentEntry = () => ({
    targetId: editingStudent?.id || selectedRenewalStudent?.id || '',
    draft: {
      ...draft,
      discountValue: draft.discountType === 'none' ? 0 : toMoney(draft.discountValue),
    },
    className: selectedClass?.name || '',
    documentStatuses,
    standardDocuments,
    photoDataUrl,
    selectedPeriods: [...selectedPeriods],
    netPerUnit,
    dueNow: selectedDueNow,
    totalNow: currentPayNow,
    remainingNow,
  })

  const addSiblingToBatch = () => {
    if (!draft.surname.trim() && !draft.firstName.trim()) {
      setError(locale === 'fr' ? 'Veuillez saisir le nom de l’élève.' : 'يرجى إدخال اسم التلميذ أولاً.')
      return
    }
    if (!draft.classId) {
      setError(t.errors.classRequired)
      return
    }
    setError('')
    const entry = buildCurrentEntry()
    setFamilyBatch((prev) => [...prev, entry])
    setDraft((prev) => ({
      ...prev,
      massarNumber: '',
      surname: prev.surname,
      firstName: '',
      gender: '',
      birthDate: '',
      birthPlace: '',
      classId: '',
      discountType: 'none',
      discountValue: '',
      discountScope: 'tuition',
      discountReason: '',
      serviceIds: [],
    }))
    setSelectedCycleCode('')
    setSelectedLevelId('')
    setDocumentStatuses({})
    setStandardDocuments({ items: {}, otherText: '' })
    setRenewalQuery('')
    setSelectedRenewalId('')
    setPhotoDataUrl('')
    setCustomAmountNow('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
    window.setTimeout(() => firstNameInputRef.current?.focus(), 180)
  }

  const editFromBatch = (index) => {
    const item = familyBatch[index]
    if (!item) return
    setFamilyBatch((prev) => prev.filter((_, idx) => idx !== index))
    setDraft(item.draft)
    const cls = classes.find((c) => c.id === item.draft.classId)
    if (cls) {
      setSelectedCycleCode(cls.cycleCode)
      const lvl = levels.find((l) => l.code === cls.levelCode && l.cycleCode === cls.cycleCode)
        || levels.find((l) => l.code === cls.levelCode)
      setSelectedLevelId(lvl?.id || '')
    }
    setDocumentStatuses(item.documentStatuses || {})
    setStandardDocuments(item.standardDocuments || { items: {}, otherText: '' })
    setPhotoDataUrl(item.photoDataUrl || '')
    setSelectedPeriods(item.selectedPeriods || [])
    setPaymentPreset('custom')
    setCustomAmountNow(item.totalNow !== item.dueNow ? String(item.totalNow) : '')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const removeFromBatch = (index) => {
    setFamilyBatch((prev) => prev.filter((_, idx) => idx !== index))
  }

  const persistEntryPayments = async (studentId, entry, sharedReceipt) => {
    if (hideFinancial || !entry.selectedPeriods.length || entry.totalNow <= 0) return
    let left = entry.totalNow
    const items = []
    entry.selectedPeriods.forEach((key, idx) => {
      if (left <= 0) return
      const due = key === 'registration' ? entry.netPerUnit.registration : entry.netPerUnit.monthly
      const isLast = idx === entry.selectedPeriods.length - 1
      const pay = isLast ? left : Math.min(left, due > 0 ? due : left)
      if (pay > 0) {
        items.push({
          periodKey: key,
          amountDue: due,
          amountPaid: Math.round(pay * 100) / 100,
        })
        left = Math.max(0, Math.round((left - pay) * 100) / 100)
      }
    })
    if (!items.length) return
    await recordStudentPayment(studentId, {
      items,
      paymentMethod,
      receiptNumber: sharedReceipt || entry.draft.receiptNumber || `REC-${new Date().getFullYear()}`,
      paidAt: new Date().toISOString().slice(0, 10),
    })
  }

  const handleSubmit = async (event, { keepOpen = false, printAfter = false } = {}) => {
    event?.preventDefault()
    const hasCurrentInput = Boolean(draft.surname.trim() || draft.firstName.trim())
    if (!familyBatch.length && !draft.classId) {
      setError(t.errors.classRequired)
      return
    }
    if (hasCurrentInput && !draft.classId) {
      setError(t.errors.classRequired)
      return
    }
    setSaving(true)
    setError('')
    try {
      const entries = [...familyBatch]
      if (hasCurrentInput || !entries.length) {
        entries.push(buildCurrentEntry())
      }
      const sharedReceipt = draft.receiptNumber.trim()
      for (const entry of entries) {
        const payload = {
          ...entry.draft,
          receiptNumber: sharedReceipt || entry.draft.receiptNumber,
          documentStatuses: entry.documentStatuses,
          standardDocuments: entry.standardDocuments,
          profileCompleted: !isAccountantQuick,
        }
        let saved = entry.targetId
          ? await updateStudent(entry.targetId, payload, locale)
          : await createStudent(payload, locale)
        if (entry.photoDataUrl) {
          saved = await updateStudentPhoto(saved.id, entry.photoDataUrl, locale)
        }
        await persistEntryPayments(saved.id, entry, sharedReceipt)
        onSaved(saved, { keepOpen: true, isEdit: Boolean(entry.targetId) })
      }
      if (printAfter) {
        await new Promise((resolve) => window.requestAnimationFrame(() => {
          window.print()
          resolve()
        }))
      }
      if (!keepOpen) {
        onCancel()
      } else if (!editingStudent) {
        resetForNext()
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t.errors.saveFailed)
    } finally {
      setSaving(false)
    }
  }

  const previewName = [draft.firstName, draft.surname].filter(Boolean).join(' ') || t.summary.unnamed
  const previewPhotoSrc = photoDataUrl || (editingStudent?.hasPhoto ? `/api/students/${encodeURIComponent(editingStudent.id)}/photo` : '')
  const genderIsCustom = draft.gender && ![t.fields.male, t.fields.female, 'ذكر', 'أنثى', 'Masculin', 'Féminin'].includes(draft.gender)

  return (
    <div className="students-page registration-page">
      <button className="students-profile-back no-print" type="button" onClick={onCancel}>
        ‹ {t.back}
      </button>

      <header className="students-page-heading no-print">
        <div className="students-heading-copy">
          <p className="students-eyebrow">{isAccountantQuick ? t.accountantEyebrow : t.eyebrow}</p>
          <h1>
            {editingStudent
              ? (!editingStudent.profileCompleted ? t.completeTitle : t.editTitle)
              : t.newTitle}
          </h1>
          <p className="registration-subtitle">{isAccountantQuick ? t.accountantSubtitle : t.subtitle}</p>
        </div>
        {editingStudent?.receiptNumber && (
          <span className="reg-receipt-badge" dir="auto">
            {t.receiptPaidBadge(editingStudent.receiptNumber)}
          </span>
        )}
        {isAccountant && (
          <div className="reg-mode-switch" role="tablist" aria-label={t.eyebrow}>
            <button
              type="button"
              role="tab"
              aria-selected={accountantMode === 'quick'}
              className={`reg-mode-tab${accountantMode === 'quick' ? ' is-active' : ''}`}
              onClick={() => setAccountantMode('quick')}
            >
              {t.modes.quick}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={accountantMode === 'full'}
              className={`reg-mode-tab${accountantMode === 'full' ? ' is-active' : ''}`}
              onClick={() => setAccountantMode('full')}
            >
              {t.modes.full}
            </button>
          </div>
        )}
      </header>

      <form className="registration-layout no-print" onSubmit={(e) => handleSubmit(e, { keepOpen: false })}>
        <div className="registration-main">
          {!hideFinancial && familyBatch.length > 0 && (
            <section className="reg-family-banner" aria-live="polite">
              <div className="reg-family-banner-head">
                <strong>{t.paymentPlan.siblingsTitle(familyBatch.length)}</strong>
                <span className="reg-family-current-badge">{t.paymentPlan.addingChildIndex(familyBatch.length + 1)}</span>
              </div>
              <div className="reg-family-chips">
                {familyBatch.map((item, idx) => (
                  <div key={`${item.draft.firstName}-${idx}`} className="reg-family-chip">
                    <div className="reg-family-chip-info">
                      <strong>{`${item.draft.firstName} ${item.draft.surname}`.trim()}</strong>
                      <small>{item.className} · <b dir="ltr">{formatMoney(item.totalNow)} {t.summary.currency}</b></small>
                    </div>
                    <div className="reg-family-chip-actions">
                      <button type="button" onClick={() => editFromBatch(idx)}>{t.paymentPlan.editSibling}</button>
                      <button type="button" className="is-remove" onClick={() => removeFromBatch(idx)}>{t.paymentPlan.removeSibling}</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
          {!editingStudent && (
            <section className="reg-card reg-type-first-card">
              <div className="reg-type-first-row">
                <span className="reg-type-first-label">{t.renewalSearch.title}</span>
                <div className="reg-type-pills" role="radiogroup" aria-label={t.fields.registrationType}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={draft.registrationType === 'new'}
                    className={`reg-type-pill${draft.registrationType === 'new' ? ' is-selected' : ''}`}
                    onClick={() => {
                      clearRenewalSelection()
                      setDraft((prev) => ({ ...prev, registrationType: 'new' }))
                    }}
                  >
                    {t.registrationTypes.new}
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={draft.registrationType === 'renewal'}
                    className={`reg-type-pill${draft.registrationType === 'renewal' ? ' is-selected' : ''}`}
                    onClick={() => setDraft((prev) => ({ ...prev, registrationType: 'renewal' }))}
                  >
                    {t.registrationTypes.renewal}
                  </button>
                </div>
              </div>

              {draft.registrationType === 'renewal' && (
                <div className="reg-renewal-search-wrap">
                  <label className="reg-field">
                    <span>{t.renewalSearch.searchLabel}</span>
                    <input
                      type="search"
                      placeholder={t.renewalSearch.searchPlaceholder}
                      value={renewalQuery}
                      onChange={(e) => {
                        setRenewalQuery(e.target.value)
                        if (selectedRenewalId) setSelectedRenewalId('')
                      }}
                    />
                  </label>

                  {selectedRenewalStudent && (
                    <div className="reg-renewal-selected">
                      <span>{t.renewalSearch.selectedHint(`${selectedRenewalStudent.firstName} ${selectedRenewalStudent.surname}`, selectedRenewalStudent.className)}</span>
                      <button type="button" onClick={clearRenewalSelection}>{t.renewalSearch.clearSelection}</button>
                    </div>
                  )}

                  {!selectedRenewalStudent && renewalQuery.trim() && (
                    <div className="reg-renewal-results">
                      {renewalMatches.length === 0 ? (
                        <p className="reg-renewal-empty">{t.renewalSearch.noMatches}</p>
                      ) : (
                        renewalMatches.map((student) => (
                          <button
                            key={student.id}
                            type="button"
                            className="reg-renewal-option"
                            onClick={() => selectRenewalStudent(student)}
                          >
                            <strong>{`${student.firstName} ${student.surname}`.trim()}</strong>
                            <span>{student.className} · <b dir="ltr">{student.massarNumber}</b></span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {isAccountantQuick ? (
            <section className="reg-card">
              <div className="reg-card-head">
                <span className="reg-step-badge">01</span>
                <h2>{t.sections.quickEntry}</h2>
              </div>

              <div className="reg-grid">
                <label className="reg-field">
                  <span>{t.fields.surname} *</span>
                  <input
                    required
                    value={draft.surname}
                    onChange={(e) => setDraft({ ...draft, surname: e.target.value })}
                  />
                </label>

                <label className="reg-field">
                  <span>{t.fields.firstName} *</span>
                  <input
                    ref={firstNameInputRef}
                    required
                    value={draft.firstName}
                    onChange={(e) => setDraft({ ...draft, firstName: e.target.value })}
                  />
                </label>

                <label className="reg-field">
                  <span>{t.fields.receiptNumber} *</span>
                  <input
                    required
                    dir="ltr"
                    placeholder={t.fields.receiptPlaceholder}
                    value={draft.receiptNumber}
                    onChange={(e) => setDraft({ ...draft, receiptNumber: e.target.value })}
                  />
                </label>

                <label className="reg-field">
                  <span>{t.fields.registrationType} *</span>
                  <select
                    required
                    value={draft.registrationType}
                    onChange={(e) => setDraft({ ...draft, registrationType: e.target.value })}
                  >
                    <option value="new">{t.registrationTypes.new}</option>
                    <option value="renewal">{t.registrationTypes.renewal}</option>
                  </select>
                </label>

                <label className="reg-field">
                  <span>{t.fields.cycle}</span>
                  <select value={selectedCycleCode} onChange={(e) => handleCycleChange(e.target.value)}>
                    <option value="">{t.fields.selectCycle}</option>
                    {cycles.map((cycle) => (
                      <option key={cycle.code} value={cycle.code}>{cycle.name}</option>
                    ))}
                  </select>
                </label>

                <label className="reg-field">
                  <span>{t.fields.level}</span>
                  <select value={selectedLevelId} onChange={(e) => handleLevelChange(e.target.value)}>
                    <option value="">{t.fields.selectLevel}</option>
                    {filteredLevels.map((level) => (
                      <option key={level.id} value={level.id}>{level.name}</option>
                    ))}
                  </select>
                </label>

                <label className="reg-field reg-field-full">
                  <span>{t.fields.className} *</span>
                  <select
                    required
                    value={draft.classId}
                    onChange={(e) => handleClassChange(e.target.value)}
                  >
                    <option value="">{t.fields.selectClass}</option>
                    {filteredClasses.map((schoolClass) => (
                      <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
                    ))}
                  </select>

                  {selectedClass && (
                    <div className={`reg-capacity-bar${classEnrollmentCount >= (selectedClass.capacity || 0) ? ' is-full' : ''}`}>
                      <div className="reg-capacity-meta">
                        <span>{t.capacityLabel(classEnrollmentCount, selectedClass.capacity || 0)}</span>
                        {classEnrollmentCount >= (selectedClass.capacity || 0) && <strong>{t.capacityFull}</strong>}
                      </div>
                      <div className="reg-capacity-track">
                        <i
                          style={{
                            width: `${Math.min(100, selectedClass.capacity ? (classEnrollmentCount / selectedClass.capacity) * 100 : 0)}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </label>
              </div>
            </section>
          ) : (
            <>
              {/* 01: Identity */}
          <section className="reg-card">
            <div className="reg-card-head">
              <span className="reg-step-badge">01</span>
              <h2>{t.sections.identity}</h2>
            </div>

            <div className="reg-photo-row">
              <div className="reg-photo-frame">
                {previewPhotoSrc
                  ? <img src={previewPhotoSrc} alt={previewName} />
                  : <Icon name="users" size={28} />}
              </div>
              <div className="reg-photo-controls">
                <strong>{t.fields.photo}</strong>
                <p>{t.fields.photoHint}</p>
                <div className="reg-photo-buttons">
                  <input
                    ref={photoInputRef}
                    className="students-import-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoSelect}
                  />
                  <button
                    type="button"
                    className="students-import-button"
                    onClick={() => photoInputRef.current?.click()}
                  >
                    {previewPhotoSrc ? t.fields.changePhoto : t.fields.uploadPhoto}
                  </button>
                  {photoDataUrl && (
                    <button
                      type="button"
                      className="students-cancel-button"
                      onClick={() => setPhotoDataUrl('')}
                    >
                      {t.fields.removePhoto}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="reg-grid">
              <label className="reg-field">
                <span>{t.fields.massar} *</span>
                <input
                  required
                  dir="ltr"
                  value={draft.massarNumber}
                  onChange={(e) => setDraft({ ...draft, massarNumber: e.target.value })}
                />
                {duplicateMassar && <small className="reg-inline-warning">{t.duplicateMassarWarning}</small>}
              </label>

              <label className="reg-field">
                <span>{t.fields.gender}</span>
                <select value={draft.gender} onChange={(e) => setDraft({ ...draft, gender: e.target.value })}>
                  <option value="">{t.fields.selectGender}</option>
                  <option value={t.fields.male}>{t.fields.male}</option>
                  <option value={t.fields.female}>{t.fields.female}</option>
                  {genderIsCustom && <option value={draft.gender}>{draft.gender}</option>}
                </select>
              </label>

              <label className="reg-field">
                <span>{t.fields.surname} *</span>
                <input
                  required
                  value={draft.surname}
                  onChange={(e) => setDraft({ ...draft, surname: e.target.value })}
                />
              </label>

              <label className="reg-field">
                <span>{t.fields.firstName} *</span>
                <input
                  required
                  value={draft.firstName}
                  onChange={(e) => setDraft({ ...draft, firstName: e.target.value })}
                />
              </label>

              <label className="reg-field">
                <span>{t.fields.birthDate}</span>
                <input
                  type="date"
                  value={draft.birthDate}
                  onChange={(e) => setDraft({ ...draft, birthDate: e.target.value })}
                />
              </label>

              <label className="reg-field">
                <span>{t.fields.birthPlace}</span>
                <input
                  value={draft.birthPlace}
                  onChange={(e) => setDraft({ ...draft, birthPlace: e.target.value })}
                />
              </label>
            </div>
          </section>

          {/* 02: Guardian */}
          <section className="reg-card">
            <div className="reg-card-head">
              <span className="reg-step-badge">02</span>
              <h2>{t.sections.guardian}</h2>
            </div>

            <div className="reg-grid">
              <label className="reg-field">
                <span>{t.fields.fatherName}</span>
                <input
                  value={draft.fatherName}
                  onChange={(e) => setDraft({ ...draft, fatherName: e.target.value })}
                />
              </label>

              <label className="reg-field">
                <span>{t.fields.phone}</span>
                <input
                  type="tel"
                  dir="ltr"
                  value={draft.phone}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                />
              </label>

              <label className="reg-field">
                <span>{t.fields.emergencyPhone}</span>
                <input
                  type="tel"
                  dir="ltr"
                  value={draft.emergencyPhone}
                  onChange={(e) => setDraft({ ...draft, emergencyPhone: e.target.value })}
                />
              </label>

              <label className="reg-field">
                <span>{t.fields.address}</span>
                <input
                  value={draft.address}
                  onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                />
              </label>

              <label className="reg-field reg-field-full">
                <span>{t.fields.notes}</span>
                <textarea
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                />
              </label>
            </div>
          </section>

          {/* 03: Academic Routing */}
          <section className="reg-card">
            <div className="reg-card-head">
              <span className="reg-step-badge">03</span>
              <h2>{t.sections.academic}</h2>
            </div>

            <div className="reg-grid">
              <label className="reg-field">
                <span>{t.fields.registrationType} *</span>
                <select
                  required
                  value={draft.registrationType}
                  onChange={(e) => setDraft({ ...draft, registrationType: e.target.value })}
                >
                  <option value="new">{t.registrationTypes.new}</option>
                  <option value="renewal">{t.registrationTypes.renewal}</option>
                </select>
              </label>

              <label className="reg-field">
                <span>{t.fields.status}</span>
                <select
                  value={draft.status}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value })}
                >
                  <option value="active">{t.statuses.active}</option>
                  <option value="pending">{t.statuses.pending}</option>
                </select>
              </label>

              {!hideFinancial && (
                <label className="reg-field reg-field-full">
                  <span>{t.fields.receiptNumber}</span>
                  <input
                    dir="ltr"
                    placeholder={t.fields.receiptPlaceholder}
                    value={draft.receiptNumber}
                    onChange={(e) => setDraft({ ...draft, receiptNumber: e.target.value })}
                  />
                </label>
              )}

              <label className="reg-field">
                <span>{t.fields.cycle}</span>
                <select value={selectedCycleCode} onChange={(e) => handleCycleChange(e.target.value)}>
                  <option value="">{t.fields.selectCycle}</option>
                  {cycles.map((cycle) => (
                    <option key={cycle.code} value={cycle.code}>{cycle.name}</option>
                  ))}
                </select>
              </label>

              <label className="reg-field">
                <span>{t.fields.level}</span>
                <select value={selectedLevelId} onChange={(e) => handleLevelChange(e.target.value)}>
                  <option value="">{t.fields.selectLevel}</option>
                  {filteredLevels.map((level) => (
                    <option key={level.id} value={level.id}>{level.name}</option>
                  ))}
                </select>
              </label>

              <label className="reg-field reg-field-full">
                <span>{t.fields.className} *</span>
                <select
                  required
                  value={draft.classId}
                  onChange={(e) => handleClassChange(e.target.value)}
                >
                  <option value="">{t.fields.selectClass}</option>
                  {filteredClasses.map((schoolClass) => (
                    <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
                  ))}
                </select>

                {selectedClass && (
                  <div className={`reg-capacity-bar${classEnrollmentCount >= (selectedClass.capacity || 0) ? ' is-full' : ''}`}>
                    <div className="reg-capacity-meta">
                      <span>{t.capacityLabel(classEnrollmentCount, selectedClass.capacity || 0)}</span>
                      {classEnrollmentCount >= (selectedClass.capacity || 0) && <strong>{t.capacityFull}</strong>}
                    </div>
                    <div className="reg-capacity-track">
                      <i
                        style={{
                          width: `${Math.min(100, selectedClass.capacity ? (classEnrollmentCount / selectedClass.capacity) * 100 : 0)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </label>
            </div>
          </section>

          {/* 04: Required Documents */}
          <section className="reg-card">
            <div className="reg-card-head">
              <span className="reg-step-badge">04</span>
              <h2>{t.sections.documents}</h2>
            </div>

            {!useStandardDocs ? (
              <div className="reg-doc-list">
                {applicableDocuments.map((doc) => {
                  const isReceived = documentStatuses[doc.id] === 'received'
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      className={`reg-doc-item${isReceived ? ' is-received' : ''}`}
                      onClick={() => toggleDocument(doc.id)}
                    >
                      <span className="reg-doc-check">{isReceived ? '✓' : ''}</span>
                      <span className="reg-doc-name">{locale === 'fr' ? doc.nameFr : doc.nameAr}</span>
                      <span className={`reg-doc-pill${isReceived ? ' received' : ' missing'}`}>
                        {isReceived ? t.docReceived : t.docMissing}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="reg-doc-list">
                {standardDocumentList.map((doc) => {
                  const isReceived = standardDocuments.items?.[doc.id] === 'received'
                  return (
                    <div key={doc.id} className="reg-doc-row-wrap">
                      <button
                        type="button"
                        className={`reg-doc-item${isReceived ? ' is-received' : ''}`}
                        onClick={() => toggleStandardDocument(doc.id)}
                      >
                        <span className="reg-doc-check">{isReceived ? '✓' : ''}</span>
                        <span className="reg-doc-name">{locale === 'fr' ? doc.nameFr : doc.nameAr}</span>
                        <span className={`reg-doc-pill${isReceived ? ' received' : ' missing'}`}>
                          {isReceived ? t.docReceived : t.docMissing}
                        </span>
                      </button>
                      {doc.id === 'other' && isReceived && (
                        <input
                          type="text"
                          className="reg-doc-other-input"
                          placeholder={t.otherDocPlaceholder}
                          value={standardDocuments.otherText || ''}
                          onChange={(e) => setStandardDocuments((prev) => ({ ...prev, otherText: e.target.value }))}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
            </>
          )}

          {/* Services (shown in both Quick Mode and Full Mode) */}
          <section className="reg-card">
            <div className="reg-card-head">
              <span className="reg-step-badge">{isAccountantQuick ? '02' : '05'}</span>
              <h2>{t.sections.services}</h2>
            </div>

            {visibleServices.length === 0 && <p className="reg-empty-state">{t.servicesEmpty}</p>}
            {visibleServices.length > 0 && (
              <div className="reg-services-grid">
                {visibleServices.map(([key, cfg]) => {
                  const active = draft.serviceIds.includes(key)
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`reg-service-tile${active ? ' is-selected' : ''}`}
                      onClick={() => toggleService(key)}
                    >
                      <span className="reg-service-check">{active ? '✓' : ''}</span>
                      <div className="reg-service-copy">
                        <strong>{sLabels[key] || key}</strong>
                        {!hideFinancial && <small>{formatMoney(toMoney(cfg.amount))} {t.perMonth}</small>}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          {!hideFinancial && (
            <section className="reg-card">
              <div className="reg-card-head">
                <span className="reg-step-badge">%</span>
                <h2>{t.sections.discount}</h2>
              </div>

              <div className="reg-grid">
                <label className="reg-field">
                  <span>{t.fields.discountType}</span>
                  <select
                    value={draft.discountType}
                    onChange={(e) => setDraft({ ...draft, discountType: e.target.value })}
                  >
                    <option value="none">{t.fields.discountNone}</option>
                    <option value="percent">{t.fields.discountPercent}</option>
                    <option value="fixed">{t.fields.discountFixed}</option>
                  </select>
                </label>

                {draft.discountType !== 'none' && (
                  <>
                    <label className="reg-field">
                      <span>{t.fields.discountValue}</span>
                      <input
                        type="number"
                        min="0"
                        max={draft.discountType === 'percent' ? 100 : undefined}
                        step="any"
                        dir="ltr"
                        value={draft.discountValue}
                        onChange={(e) => setDraft({ ...draft, discountValue: e.target.value })}
                      />
                    </label>

                    <label className="reg-field">
                      <span>{t.fields.discountScope}</span>
                      <select
                        value={draft.discountScope}
                        onChange={(e) => setDraft({ ...draft, discountScope: e.target.value })}
                      >
                        <option value="tuition">{t.fields.scopeTuition}</option>
                        <option value="tuition_and_registration">{t.fields.scopeTuitionReg}</option>
                        <option value="all">{t.fields.scopeAll}</option>
                      </select>
                    </label>

                    <label className="reg-field">
                      <span>{t.fields.discountReason}</span>
                      <input
                        placeholder={t.fields.discountReasonPlaceholder}
                        value={draft.discountReason}
                        onChange={(e) => setDraft({ ...draft, discountReason: e.target.value })}
                      />
                    </label>
                    {selectedPeriods.length > 0 && (
                    <div>
                      <dt>{t.paymentPlan.dueForSelected}</dt>
                      <dd>{formatMoney(selectedDueNow)} {t.summary.currency}</dd>
                    </div>
                  )}
                  {selectedPeriods.length > 0 && remainingNow > 0 && (
                    <div className="reg-summary-remaining">
                      <dt>{t.paymentPlan.remainingBalance}</dt>
                      <dd>{formatMoney(remainingNow)} {t.summary.currency}</dd>
                    </div>
                  )}
                </>
                )}
              </div>
            </section>
          )}

          {!hideFinancial && (
            <section className="reg-card">
              <div className="reg-card-head">
                <span className="reg-step-badge">{isAccountantQuick ? '03' : '06'}</span>
                <h2>{t.sections.paymentPlan}</h2>
              </div>

              <div className="reg-pay-presets">
                {['reg_only', 'reg_sep', 'reg_jun', 'full_year', 'later'].map((presetKey) => (
                  <button
                    key={presetKey}
                    type="button"
                    className={`reg-type-pill${paymentPreset === presetKey ? ' is-selected' : ''}`}
                    onClick={() => applyPaymentPreset(presetKey)}
                  >
                    {t.paymentPlan.presets[presetKey]}
                  </button>
                ))}
              </div>

              <div className="reg-period-chips">
                {['registration', ...ALL_MONTH_KEYS].map((periodKey) => {
                  const active = selectedPeriods.includes(periodKey)
                  const pLabel = PERIOD_LABELS[locale]?.[periodKey] || PERIOD_LABELS.ar[periodKey]
                  return (
                    <button
                      key={periodKey}
                      type="button"
                      className={`reg-period-chip${active ? ' is-selected' : ''}`}
                      onClick={() => togglePeriodKey(periodKey)}
                    >
                      <span>{active ? '✓ ' : ''}{pLabel}</span>
                    </button>
                  )
                })}
              </div>

              {selectedPeriods.length > 0 && (
                <div className="reg-grid" style={{ marginTop: 14 }}>
                  <label className="reg-field">
                    <span>{t.paymentPlan.methodLabel}</span>
                    <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                      <option value="cash">{t.paymentPlan.methods.cash}</option>
                      <option value="check">{t.paymentPlan.methods.check}</option>
                      <option value="transfer">{t.paymentPlan.methods.transfer}</option>
                    </select>
                  </label>

                  <label className="reg-field">
                    <span>{t.paymentPlan.dueForSelected} ({t.summary.currency})</span>
                    <input
                      type="text"
                      readOnly
                      dir="ltr"
                      value={formatMoney(selectedDueNow)}
                    />
                  </label>

                  <label className="reg-field">
                    <span>{t.paymentPlan.amountPaidNow} ({t.summary.currency})</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      dir="ltr"
                      placeholder={formatMoney(selectedDueNow)}
                      value={customAmountNow}
                      onChange={(e) => setCustomAmountNow(e.target.value)}
                    />
                  </label>

                  <label className="reg-field">
                    <span>{t.paymentPlan.remainingBalance} ({t.summary.currency})</span>
                    <input
                      type="text"
                      readOnly
                      dir="ltr"
                      className={remainingNow > 0 ? 'is-remaining-alert' : ''}
                      value={formatMoney(remainingNow)}
                    />
                  </label>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Sticky Summary Sidebar */}
        <aside className="registration-summary">
          <div className="reg-summary-card">
            <h3>{t.summary.title}</h3>
            {!hideFinancial && <p className="reg-summary-note">{t.summary.note}</p>}

            <div className="reg-summary-student">
              <div className="reg-summary-avatar">
                {previewPhotoSrc
                  ? <img src={previewPhotoSrc} alt={previewName} />
                  : <Icon name="users" size={20} />}
              </div>
              <div>
                <strong>{previewName}</strong>
                <span dir="ltr">{draft.massarNumber || '—'}</span>
              </div>
            </div>

            <dl className="reg-summary-rows">
              <div>
                <dt>{t.summary.classLabel}</dt>
                <dd>{selectedClass ? selectedClass.name : t.summary.unselected}</dd>
              </div>
              {!isAccountantQuick && (
                <div>
                  <dt>{t.summary.documents}</dt>
                  <dd>{totalDocumentsCount ? `${receivedDocumentsCount} / ${totalDocumentsCount}` : '0'}</dd>
                </div>
              )}
              {!hideFinancial && (
                <>
                  <div>
                    <dt>{t.summary.registrationFee}</dt>
                    <dd>{formatMoney(summaryRegistrationFee)} {t.summary.currency}</dd>
                  </div>
                  <div>
                    <dt>{t.summary.monthlyTuition}{selectedMonthCount > 1 ? ` (×${selectedMonthCount})` : ''}</dt>
                    <dd>{formatMoney(summaryMonthlyTuition)} {t.summary.currency}</dd>
                  </div>
                  <div>
                    <dt>{t.summary.servicesTotal}{selectedMonthCount > 1 ? ` (×${selectedMonthCount})` : ''}</dt>
                    <dd>{formatMoney(summaryServicesTotal)} {t.summary.currency}</dd>
                  </div>
                  {discountAmount > 0 && (
                    <div className="reg-summary-discount">
                      <dt>{t.summary.discountLine}</dt>
                      <dd>- {formatMoney(discountAmount)} {t.summary.currency}</dd>
                    </div>
                  )}
                  {selectedPeriods.length > 0 && (
                    <div>
                      <dt>{t.paymentPlan.dueForSelected}</dt>
                      <dd>{formatMoney(selectedDueNow)} {t.summary.currency}</dd>
                    </div>
                  )}
                  {selectedPeriods.length > 0 && remainingNow > 0 && (
                    <div className="reg-summary-remaining">
                      <dt>{t.paymentPlan.remainingBalance}</dt>
                      <dd>{formatMoney(remainingNow)} {t.summary.currency}</dd>
                    </div>
                  )}
                </>
              )}
            </dl>

            {!hideFinancial && familyBatch.length > 0 && (
              <div className="reg-family-batch">
                <strong>{t.paymentPlan.siblingsTitle(familyBatch.length)}</strong>
                <ul>
                  {familyBatch.map((item, idx) => (
                    <li key={`${item.draft.firstName}-${idx}`}>
                      <div>
                        <span>{`${item.draft.firstName} ${item.draft.surname}`.trim()}</span>
                        <small>{item.className}</small>
                      </div>
                      <div className="reg-family-item-end">
                        <b dir="ltr">{formatMoney(item.totalNow)} {t.summary.currency}</b>
                        <button type="button" onClick={() => removeFromBatch(idx)}>{t.paymentPlan.removeSibling}</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!hideFinancial && (
              <div className="reg-summary-total">
                <span>{familyBatch.length > 0 ? t.paymentPlan.familyTotal : t.summary.estimatedTotal}</span>
                <strong>{formatMoney(familyBatch.length > 0 ? grandTotalNow : estimatedTotal)} {t.summary.currency}</strong>
              </div>
            )}

            {error && <p className="student-form-error" role="alert">{error}</p>}

            <div className="reg-summary-actions">
              {!hideFinancial && !editingStudent && (
                <button
                  className="students-import-button"
                  type="button"
                  disabled={saving}
                  onClick={addSiblingToBatch}
                >
                  {t.paymentPlan.addSibling}
                </button>
              )}
              <button className="students-save-button" type="submit" disabled={saving}>
                {saving ? t.actions.saving : t.actions.saveAndBack}
              </button>
              {!hideFinancial && (
                <button
                  className="students-import-button"
                  type="button"
                  disabled={saving}
                  onClick={() => handleSubmit(null, { keepOpen: false, printAfter: true })}
                >
                  {t.actions.saveAndPrint}
                </button>
              )}
              {!editingStudent && (
                <button
                  className="students-import-button"
                  type="button"
                  disabled={saving}
                  onClick={() => handleSubmit(null, { keepOpen: true })}
                >
                  {t.actions.saveAndNew}
                </button>
              )}
              <button className="students-cancel-button" type="button" disabled={saving} onClick={onCancel}>
                {t.actions.cancel}
              </button>
            </div>
          </div>
        </aside>
      </form>

      {!hideFinancial && (
        <section className="reg-print-receipt" aria-hidden="true">
          <div className="reg-receipt-header">
            <div className="reg-receipt-brand">
              {institutionIdentity?.logo && <img src={institutionIdentity.logo} alt="" />}
              <div>
                <strong>{institutionIdentity?.name || (locale === 'ar' ? 'المؤسسة التعليمية' : 'Établissement scolaire')}</strong>
                <small>LM EDU · School Management System</small>
              </div>
            </div>
            <div className="reg-receipt-meta">
              <h2>{t.receipt.title}</h2>
              <p>{t.receipt.number}: <b dir="ltr">{draft.receiptNumber || '—'}</b></p>
              <p>{t.receipt.date}: <b dir="ltr">{new Date().toISOString().slice(0, 10)}</b></p>
            </div>
          </div>

          {familyBatch.length > 0 ? (
            <table className="reg-receipt-table">
              <thead>
                <tr>
                  <th>{t.receipt.student}</th>
                  <th>{t.receipt.className}</th>
                  <th>{t.sections.paymentPlan}</th>
                  <th>{t.summary.estimatedTotal}</th>
                </tr>
              </thead>
              <tbody>
                {familyBatch.map((item, idx) => (
                  <tr key={idx}>
                    <td>{`${item.draft.firstName} ${item.draft.surname}`.trim()}</td>
                    <td>{item.className}</td>
                    <td>{item.selectedPeriods.map((k) => PERIOD_LABELS[locale]?.[k] || k).join('، ') || '—'}</td>
                    <td dir="ltr">{formatMoney(item.totalNow)} {t.summary.currency}</td>
                  </tr>
                ))}
                {(draft.firstName.trim() || draft.surname.trim()) && (
                  <tr>
                    <td>{previewName}</td>
                    <td>{selectedClass ? selectedClass.name : t.summary.unselected}</td>
                    <td>{selectedPeriods.map((k) => PERIOD_LABELS[locale]?.[k] || k).join('، ') || '—'}</td>
                    <td dir="ltr">{formatMoney(currentPayNow)} {t.summary.currency}</td>
                  </tr>
                )}
                <tr className="reg-receipt-total-row">
                  <th colSpan="3">{t.paymentPlan.familyTotal}</th>
                  <th dir="ltr">{formatMoney(grandTotalNow)} {t.summary.currency}</th>
                </tr>
              </tbody>
            </table>
          ) : (
            <>
              <dl className="reg-receipt-info">
                <div><dt>{t.receipt.student}</dt><dd>{previewName}</dd></div>
                <div><dt>{t.receipt.className}</dt><dd>{selectedClass ? selectedClass.name : t.summary.unselected}</dd></div>
                <div><dt>{t.receipt.type}</dt><dd>{t.registrationTypes[draft.registrationType] || '—'}</dd></div>
                <div>
                  <dt>{t.receipt.services}</dt>
                  <dd>{draft.serviceIds.length ? draft.serviceIds.map((k) => sLabels[k] || k).join('، ') : t.receipt.none}</dd>
                </div>
              </dl>

              <table className="reg-receipt-table">
                <tbody>
                  <tr><td>{t.summary.registrationFee}</td><td dir="ltr">{formatMoney(registrationFee)} {t.summary.currency}</td></tr>
                  <tr><td>{t.summary.monthlyTuition}</td><td dir="ltr">{formatMoney(monthlyTuition)} {t.summary.currency}</td></tr>
                  <tr><td>{t.summary.servicesTotal}</td><td dir="ltr">{formatMoney(servicesTotal)} {t.summary.currency}</td></tr>
                  {discountAmount > 0 && (
                    <tr><td>{t.summary.discountLine}</td><td dir="ltr">- {formatMoney(discountAmount)} {t.summary.currency}</td></tr>
                  )}
                  {selectedPeriods.length > 0 && (
                    <tr>
                      <td>{t.sections.paymentPlan}</td>
                      <td>{selectedPeriods.map((k) => PERIOD_LABELS[locale]?.[k] || k).join('، ')}</td>
                    </tr>
                  )}
                  {selectedPeriods.length > 0 && remainingNow > 0 && (
                    <>
                      <tr>
                        <td>{t.paymentPlan.dueForSelected}</td>
                        <td dir="ltr">{formatMoney(selectedDueNow)} {t.summary.currency}</td>
                      </tr>
                      <tr>
                        <td>{t.paymentPlan.remainingBalance}</td>
                        <td dir="ltr">{formatMoney(remainingNow)} {t.summary.currency}</td>
                      </tr>
                    </>
                  )}
                  <tr className="reg-receipt-total-row">
                    <th>{remainingNow > 0 ? `${t.paymentPlan.amountPaidNow} (${t.paymentPlan.partialNote})` : t.summary.estimatedTotal}</th>
                    <th dir="ltr">{formatMoney(estimatedTotal)} {t.summary.currency}</th>
                  </tr>
                </tbody>
              </table>
            </>
          )}

          <div className="reg-receipt-signatures">
            <div><span>{t.receipt.accountantSignature}</span></div>
            <div><span>{t.receipt.parentSignature}</span></div>
          </div>
        </section>
      )}
    </div>
  )
}
