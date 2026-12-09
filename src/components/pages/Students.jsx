import { useEffect, useRef, useState } from 'react'
import Icon from '../ui/Icon'
import NewRegistration from './NewRegistration'
import StudentPayments from './StudentPayments'
import { normalizeSectionName, readImportedSections } from '../../data/schoolStructure'
import { fetchSettings, migrateLegacySettingsIfNeeded, updateStructure } from '../../data/settingsApi'
import {
  deleteStudent,
  fetchStudentProfile,
  fetchStudents,
  importStudents as importStudentRecords,
  updateStudent,
  updateStudentDocumentStatus,
  updateStudentPhoto,
} from '../../data/studentsApi'
import './Students.css'

const copy = {
  ar: {
    title: 'التلاميذ',
    subtitle: 'تدبير ملفات التلاميذ والتسجيلات',
    add: 'تسجيل جديد',
    import: 'استيراد Excel',
    importing: 'جارٍ الاستيراد...',
    cancel: 'إلغاء',
    newStudent: 'بيانات التلميذ الجديد',
    list: 'قائمة التلاميذ',
    count: (total) => `${total} تلاميذ`,
    fields: {
      id: 'رقم مسار',
      surname: 'النسب',
      firstName: 'الاسم',
      gender: 'النوع',
      birthDate: 'تاريخ الازدياد',
      birthPlace: 'مكان الازدياد',
      fatherName: 'اسم الأب (اختياري)',
      phone: 'رقم الهاتف (اختياري)',
      className: 'القسم',
      selectClass: 'اختر القسم',
      registrationType: 'نوع التسجيل',
    },
    columns: {
      id: 'رقم مسار',
      fullName: 'الاسم الكامل',
      gender: 'النوع',
      birthDate: 'تاريخ الازدياد',
      photo: 'الصورة',
      className: 'القسم',
      status: 'حالة التسجيل',
      registrationType: 'نوع التسجيل',
      documents: 'وثائق ناقصة',
      actions: 'الإجراءات',
    },
    active: 'مسجل',
    pending: 'قيد التسجيل',
    statusLabel: 'حالة التسجيل',
    registrationTypes: { new: 'تسجيل جديد', renewal: 'إعادة التسجيل', unassigned: 'غير محدد' },
    selectRegistrationType: 'اختر نوع التسجيل',
    documentCount: (missing, total) => `${missing} ناقصة من ${total}`,
    unassignedDocumentType: 'حدد نوع التسجيل',
    documentCountUnavailable: 'غير متاح',
    importTypeTitle: 'نوع التسجيل لهذا الاستيراد',
    importTypeMessage: 'اختَر نوع التسجيل قبل استيراد جميع التلاميذ في الملف.',
    confirmImport: 'متابعة الاستيراد',
    documentsTitle: 'وثائق التسجيل',
    documentsHint: 'حدد حالة كل وثيقة بعد التوصل بها.',
    received: 'تم التوصل بها',
    missing: 'ناقصة',
    noRequiredDocuments: 'لا توجد وثائق مطلوبة لهذا المستوى ونوع التسجيل.',
    classifyRegistration: 'حدد نوع التسجيل من تعديل بيانات التلميذ لعرض الوثائق المطلوبة.',
    profileLoading: 'جار تحميل وثائق التسجيل...',
    documentSaveFailed: 'تعذر حفظ حالة الوثيقة.',
    editAction: 'تعديل',
    deleteAction: 'حذف',
    deleteTitle: 'تأكيد حذف التلميذ',
    deleteMessage: (name) => `هل تريد حذف «${name}»؟ سيتم إخفاؤه من القائمة مع الاحتفاظ بسجله في قاعدة البيانات.`,
    confirmDelete: 'حذف',
    deleting: 'جارٍ الحذف...',
    save: 'حفظ التلميذ',
    duplicate: 'هذا التلميذ مسجل من قبل في هذا القسم.',
    empty: 'ما كاين حتى تلميذ مسجل حالياً.',
    chooseFile: 'اختَر ملف Excel بصيغة .xlsx.',
    fileTooLarge: 'حجم الملف يتجاوز الحد المسموح به (20 ميغابايت).',
    invalidTemplate: 'تعذر العثور على أعمدة نموذج ListEleve.xlsx المطلوبة.',
    importFailed: 'تعذر قراءة الملف. تأكد أنه ملف Excel صالح وغير محمي.',
    importResult: (imported, duplicates, invalid, skipped, addedSections) => `تم استيراد ${imported} تلميذ(ة)، وتجاوز ${duplicates} مكرر(ة)، واستبعاد ${invalid} صف(وف) ناقص(ة)، وتجاوز ${skipped} تلميذ(ة) لعدم إضافة القسم، وتمت إضافة ${addedSections} قسم(أقسام) للإعدادات.`,
    sectionReviewTitle: 'القسم غير موجود في الإعدادات',
    sectionReviewMessage: (name, level) => `القسم «${name}» غير مسجل. اختَر السلك والمستوى قبل إضافته إلى تبويب الأقسام.${level ? ` المستوى المذكور في الملف: ${level}.` : ''}`,
    sectionProgress: (current, total) => `القسم ${current} من ${total}`,
    cycle: 'السلك',
    level: 'المستوى',
    selectCycle: 'اختر السلك',
    selectLevel: 'اختر المستوى',
    addSection: 'إضافة القسم ومتابعة الاستيراد',
    skipSection: 'تجاوز هذا القسم',
    cancelImport: 'إلغاء الاستيراد',
    sectionChoiceRequired: 'اختر السلك والمستوى لإضافة القسم.',
    classRequired: 'اختر قسمًا مسجلًا في الإعدادات.',
    fatherName: 'اسم الأب',
    phone: 'رقم الهاتف',
    back: 'العودة إلى قائمة التلاميذ',
    edit: 'تعديل البيانات',
    uploadPhoto: 'إضافة صورة',
    uploadingPhoto: 'جارٍ حفظ الصورة...',
    noPhoto: 'لا توجد صورة',
    loading: 'جارٍ تحميل بيانات التلاميذ...',
    loadFailed: 'تعذر تحميل بيانات التلاميذ.',
    photoTooLarge: 'يجب ألا يتجاوز حجم الصورة 2 ميغابايت.',
    photoFailed: 'تعذر حفظ صورة التلميذ.',
    none: 'غير متوفر',
    searchPlaceholder: 'ابحث بالاسم أو رقم مسار',
    searchLabel: 'البحث عن تلميذ',
    filtersTitle: 'البحث والتصفية',
    allClasses: 'جميع الأقسام',
    allStatuses: 'جميع حالات التسجيل',
    allRegistrationTypes: 'جميع أنواع التسجيل',
    allDocumentStates: 'جميع حالات الوثائق',
    documentMissing: 'توجد وثائق ناقصة',
    documentComplete: 'الوثائق مستوفاة',
    documentNoRequirements: 'لا توجد وثائق مطلوبة',
    documentUnassigned: 'نوع التسجيل غير محدد',
    clearFilters: 'عرض جميع التلاميذ',
    filteredCount: (shown, total) => `${shown} من ${total} تلاميذ`,
    noResults: 'لا توجد نتائج مطابقة لبحثك والتصفيات المحددة.',
    resetFilters: 'مسح البحث والتصفيات',
    printList: 'طباعة القائمة',
    printProfile: 'طباعة البطاقة',
    printTitle: 'قائمة التلاميذ',
    printCount: (count) => `${count} تلاميذ`,
    viewAction: 'عرض',
    exportExcel: 'تصدير Excel',
    exporting: 'جارٍ التصدير...',
    paginationPage: 'الصفحة',
    paginationOf: 'من',
    paginationRows: 'عدد الصفوف',
    paginationPrevious: 'السابق',
    paginationNext: 'التالي',
    exportSheet: 'التلاميذ',
    excelExportFailed: 'تعذر تصدير ملف Excel.',
  },
  fr: {
    title: 'Élèves',
    subtitle: 'Gérer les dossiers et les inscriptions des élèves',
    add: 'Nouvelle inscription',
    import: 'Importer Excel',
    importing: 'Importation...',
    cancel: 'Annuler',
    newStudent: 'Nouveau dossier élève',
    list: 'Liste des élèves',
    count: (total) => `${total} élèves`,
    fields: {
      id: 'Code Massar',
      surname: 'Nom',
      firstName: 'Prénom',
      gender: 'Sexe',
      birthDate: 'Date de naissance',
      birthPlace: 'Lieu de naissance',
      fatherName: 'Nom du père (facultatif)',
      phone: 'Téléphone (facultatif)',
      className: 'Classe',
      selectClass: 'Choisir une classe',
      registrationType: 'Type d’inscription',
    },
    columns: {
      id: 'Code Massar',
      fullName: 'Nom complet',
      gender: 'Sexe',
      birthDate: 'Date de naissance',
      photo: 'Photo',
      className: 'Classe',
      status: 'Statut',
      registrationType: 'Type d’inscription',
      documents: 'Documents manquants',
      actions: 'Actions',
    },
    active: 'Inscrit',
    pending: 'En attente',
    statusLabel: 'Statut d’inscription',
    registrationTypes: { new: 'Nouvelle inscription', renewal: 'Réinscription', unassigned: 'Non défini' },
    selectRegistrationType: 'Choisir le type d’inscription',
    documentCount: (missing, total) => `${missing} manquant(s) sur ${total}`,
    unassignedDocumentType: 'Définir le type',
    documentCountUnavailable: 'Indisponible',
    importTypeTitle: 'Type d’inscription à importer',
    importTypeMessage: 'Choisissez le type appliqué à tous les élèves du fichier avant de continuer.',
    confirmImport: 'Continuer l’importation',
    documentsTitle: 'Documents d’inscription',
    documentsHint: 'Indiquez les documents reçus ou manquants.',
    received: 'Reçu',
    missing: 'Manquant',
    noRequiredDocuments: 'Aucun document requis pour ce niveau et ce type d’inscription.',
    classifyRegistration: 'Définissez le type d’inscription en modifiant le dossier pour afficher les documents requis.',
    profileLoading: 'Chargement des documents d’inscription...',
    documentSaveFailed: 'Impossible d’enregistrer le statut du document.',
    editAction: 'Modifier',
    deleteAction: 'Supprimer',
    deleteTitle: 'Confirmer la suppression',
    deleteMessage: (name) => `Voulez-vous supprimer « ${name} » ? L’élève sera retiré de la liste, mais son dossier restera enregistré.`,
    confirmDelete: 'Supprimer',
    deleting: 'Suppression...',
    save: 'Enregistrer',
    duplicate: 'Cet élève est déjà inscrit dans cette classe.',
    empty: 'Aucun élève inscrit pour le moment.',
    chooseFile: 'Choisissez un fichier Excel au format .xlsx.',
    fileTooLarge: 'Le fichier dépasse la limite autorisée (20 Mo).',
    invalidTemplate: 'Les colonnes requises du modèle ListEleve.xlsx sont introuvables.',
    importFailed: 'Impossible de lire le fichier. Vérifiez qu’il s’agit d’un fichier Excel valide et non protégé.',
    importResult: (imported, duplicates, invalid, skipped, addedSections) => `${imported} élève(s) importé(s), ${duplicates} doublon(s) ignoré(s), ${invalid} ligne(s) incomplète(s) exclue(s), ${skipped} élève(s) ignoré(s) faute d’ajout de classe et ${addedSections} classe(s) ajoutée(s) aux paramètres.`,
    sectionReviewTitle: 'Classe absente des paramètres',
    sectionReviewMessage: (name, level) => `La classe « ${name} » n’est pas enregistrée. Choisissez son cycle et son niveau avant de l’ajouter dans l’onglet Classes.${level ? ` Niveau indiqué dans le fichier : ${level}.` : ''}`,
    sectionProgress: (current, total) => `Classe ${current} sur ${total}`,
    cycle: 'Cycle',
    level: 'Niveau',
    selectCycle: 'Choisir un cycle',
    selectLevel: 'Choisir un niveau',
    addSection: 'Ajouter la classe et continuer',
    skipSection: 'Ignorer cette classe',
    cancelImport: 'Annuler l’importation',
    sectionChoiceRequired: 'Choisissez un cycle et un niveau pour ajouter la classe.',
    classRequired: 'Choisissez une classe enregistrée dans les paramètres.',
    fatherName: 'Nom du père',
    phone: 'Téléphone',
    back: 'Retour à la liste des élèves',
    edit: 'Modifier le dossier',
    uploadPhoto: 'Ajouter une photo',
    uploadingPhoto: 'Enregistrement de la photo...',
    noPhoto: 'Aucune photo',
    loading: 'Chargement des dossiers...',
    loadFailed: 'Impossible de charger les dossiers des élèves.',
    photoTooLarge: 'La photo ne doit pas dépasser 2 Mo.',
    photoFailed: 'Impossible d’enregistrer la photo.',
    none: 'Non renseigné',
    searchPlaceholder: 'Rechercher par nom ou code Massar',
    searchLabel: 'Rechercher un élève',
    filtersTitle: 'Recherche et filtres',
    allClasses: 'Toutes les classes',
    allStatuses: 'Tous les statuts',
    allRegistrationTypes: 'Tous les types d’inscription',
    allDocumentStates: 'Tous les états des documents',
    documentMissing: 'Documents manquants',
    documentComplete: 'Documents complets',
    documentNoRequirements: 'Aucun document requis',
    documentUnassigned: 'Type d’inscription non défini',
    clearFilters: 'Afficher tous les élèves',
    filteredCount: (shown, total) => `${shown} sur ${total} élèves`,
    noResults: 'Aucun résultat ne correspond à la recherche et aux filtres sélectionnés.',
    resetFilters: 'Effacer la recherche et les filtres',
    printList: 'Imprimer la liste',
    printProfile: 'Imprimer la fiche',
    printTitle: 'Liste des élèves',
    printCount: (count) => `${count} élèves`,
    viewAction: 'Afficher',
    exportExcel: 'Exporter Excel',
    exporting: 'Exportation...',
    paginationPage: 'Page',
    paginationOf: 'sur',
    paginationRows: 'Lignes',
    paginationPrevious: 'Précédent',
    paginationNext: 'Suivant',
    exportSheet: 'Élèves',
    excelExportFailed: 'Impossible d’exporter le fichier Excel.',
  },
}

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

const normalizeStudentValue = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u06d6-\u06ed]/g, '')
  .trim()
  .replace(/\s+/g, ' ')
  .toLocaleLowerCase()
const getStudentKey = (student) => JSON.stringify([
  normalizeStudentValue(student.massarNumber || student.id),
  normalizeSectionName(student.className),
  normalizeStudentValue(student.surname),
  normalizeStudentValue(student.firstName),
])
const requiredColumns = {
  id: 'الرمز',
  surname: 'النسب',
  firstName: 'الاسم',
  gender: 'النوع',
  birthDate: 'تاريخالازدياد',
  birthPlace: 'مكانالازدياد',
}

const normalizeHeader = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/[ؤئ]/g, 'ء')
  .replace(/[\sـ.,:؛/\\()[\]{}_-]+/g, '')
  .toLowerCase()

const cellText = (cell) => {
  const value = cell.value
  if (value == null) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'string' || typeof value === 'number') return cell.text.trim() || String(value).trim()
  return String(cell.text ?? '').trim()
}

const excelDate = (cell) => {
  const value = cell.value
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'number' && value >= 1 && value < 100000) {
    return new Date(Math.round((value - 25569) * 86400000)).toISOString().slice(0, 10)
  }
  return cellText(cell)
}

const findSheetColumns = (sheet) => {
  const lastHeaderRow = Math.min(sheet.rowCount, 30)

  for (let rowNumber = 1; rowNumber <= lastHeaderRow; rowNumber += 1) {
    const row = sheet.getRow(rowNumber)
    const found = {}
    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      const normalized = normalizeHeader(cellText(cell))
      for (const [key, expected] of Object.entries(requiredColumns)) {
        if (normalized === expected) found[key] = columnNumber
      }
    })
    if (Object.keys(found).length === Object.keys(requiredColumns).length) {
      return { headerRow: rowNumber, columns: found }
    }
  }
  return null
}

const readSheetMetadata = (sheet, aliases) => {
  const normalizedAliases = new Set(aliases.map(normalizeHeader))
  const lastMetadataRow = Math.min(sheet.rowCount, 10)

  for (let rowNumber = 1; rowNumber <= lastMetadataRow; rowNumber += 1) {
    const row = sheet.getRow(rowNumber)
    for (let columnNumber = 1; columnNumber <= sheet.columnCount; columnNumber += 1) {
      if (!normalizedAliases.has(normalizeHeader(cellText(row.getCell(columnNumber))))) continue
      for (let valueColumn = columnNumber + 1; valueColumn <= sheet.columnCount; valueColumn += 1) {
        const value = cellText(row.getCell(valueColumn))
        if (value && !normalizedAliases.has(normalizeHeader(value))) return value
      }
    }
  }
  return ''
}

const parseStudentWorkbook = async (file, messages) => {
  if (!file.name.toLowerCase().endsWith('.xlsx')) throw new Error(messages.chooseFile)
  if (file.size > 20 * 1024 * 1024) throw new Error(messages.fileTooLarge)

  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(await file.arrayBuffer())
  const importedRows = []
  let invalid = 0
  let validSheets = 0

  for (const sheet of workbook.worksheets) {
    const sheetColumns = findSheetColumns(sheet)
    if (!sheetColumns) {
      const hasContent = sheet.getRows(1, Math.min(sheet.rowCount, 30)).some((row) => (
        row.values.slice(1).some((value) => value !== null && value !== undefined && String(value).trim() !== '')
      ))
      if (hasContent) throw new Error(messages.invalidTemplate)
      continue
    }

    validSheets += 1
    const sectionName = readSheetMetadata(sheet, ['القسم', 'classe', 'class']) || sheet.name
    const sourceLevel = readSheetMetadata(sheet, ['المستوى', 'niveau', 'level'])
    for (let rowNumber = sheetColumns.headerRow + 1; rowNumber <= sheet.rowCount; rowNumber += 1) {
      const row = sheet.getRow(rowNumber)
      const values = Object.fromEntries(
        Object.entries(sheetColumns.columns).map(([key, columnNumber]) => [key, row.getCell(columnNumber)]),
      )
      const hasData = Object.values(values).some((cell) => cellText(cell) !== '')
      if (!hasData) continue

      const massarNumber = cellText(values.id)
      const surname = cellText(values.surname)
      const firstName = cellText(values.firstName)
      if (!massarNumber || (!surname && !firstName)) {
        invalid += 1
        continue
      }

      importedRows.push({
        massarNumber,
        surname,
        firstName,
        gender: cellText(values.gender),
        birthDate: excelDate(values.birthDate),
        birthPlace: cellText(values.birthPlace),
        className: sectionName,
        sourceLevel,
        status: 'active',
      })
    }
  }

  if (!validSheets) throw new Error(messages.invalidTemplate)
  return { importedRows, invalid }
}

export default function Students({ locale, isAr, userRole = 'director', initialSearch = '' }) {
  const t = copy[locale] || copy.ar
  const [students, setStudents] = useState([])
  const [institutionIdentity, setInstitutionIdentity] = useState({ name: '', logo: '' })
  const [classes, setClasses] = useState([])
  const [cycles, setCycles] = useState([])
  const [levels, setLevels] = useState([])
  const [pricing, setPricing] = useState({})
  const [services, setServices] = useState({})
  const [documentRequirements, setDocumentRequirements] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingStudentId, setEditingStudentId] = useState('')
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [profileTab, setProfileTab] = useState(() => (userRole === 'accountant' ? 'payments' : 'info'))
  const [quickPaySignal, setQuickPaySignal] = useState(0)
  const [servicesSaving, setServicesSaving] = useState(false)
  const [servicesFeedback, setServicesFeedback] = useState('')
  const [studentProfile, setStudentProfile] = useState(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [error, setError] = useState('')
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState('')
  const [importSummary, setImportSummary] = useState('')
  const [importReview, setImportReview] = useState(null)
  const [pendingImportFile, setPendingImportFile] = useState(null)
  const [importType, setImportType] = useState('new')
  const [importTypeOpen, setImportTypeOpen] = useState(false)
  const [selectedCycleCode, setSelectedCycleCode] = useState('')
  const [selectedLevelCode, setSelectedLevelCode] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [photoSaving, setPhotoSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [documentSavingId, setDocumentSavingId] = useState('')
  const [studentSearch, setStudentSearch] = useState(initialSearch)
  const [classFilter, setClassFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [registrationFilter, setRegistrationFilter] = useState('')
  const [documentFilter, setDocumentFilter] = useState('')
  const [pageSize, setPageSize] = useState(10)
  const [currentPage, setCurrentPage] = useState(1)
  const [exporting, setExporting] = useState(false)
  const [printAll, setPrintAll] = useState(false)
  const fileInputRef = useRef(null)
  const photoInputRef = useRef(null)
  const profileRequestRef = useRef(0)
  const pendingSection = importReview?.sections[importReview.index]
  const pendingLevels = levels.filter((level) => level.cycleCode === selectedCycleCode)
  const selectedStudent = students.find((student) => student.id === selectedStudentId)
  const fullName = (student) => [student.firstName, student.surname].filter(Boolean).join(' ')
  const detailValue = (value) => value || t.none
  const registrationTypeLabel = (type) => t.registrationTypes[type] || t.registrationTypes.unassigned
  const documentSummary = (student) => {
    if (!student) return t.documentCountUnavailable
    if (student.registrationType === 'unassigned') return t.unassignedDocumentType
    if (!Number.isInteger(student.missingDocumentsCount) || !Number.isInteger(student.requiredDocumentsCount)) {
      return t.documentCountUnavailable
    }
    return t.documentCount(student.missingDocumentsCount, student.requiredDocumentsCount)
  }
  const documentStateMatches = (student, state) => {
    if (!state) return true
    if (state === 'unassigned') return student.registrationType === 'unassigned'
    if (state === 'no_requirements') {
      return student.registrationType !== 'unassigned'
        && Number.isInteger(student.requiredDocumentsCount)
        && student.requiredDocumentsCount === 0
    }
    if (state === 'complete') {
      return student.registrationType !== 'unassigned'
        && Number.isInteger(student.requiredDocumentsCount)
        && student.requiredDocumentsCount > 0
        && Number.isInteger(student.missingDocumentsCount)
        && student.missingDocumentsCount === 0
    }
    if (state === 'missing') {
      return student.registrationType !== 'unassigned'
        && Number.isInteger(student.requiredDocumentsCount)
        && student.requiredDocumentsCount > 0
        && Number.isInteger(student.missingDocumentsCount)
        && student.missingDocumentsCount > 0
    }
    return true
  }
  const normalizedSearch = normalizeStudentValue(studentSearch)
  const filteredStudents = students.filter((student) => {
    const matchesSearch = !normalizedSearch
      || normalizeStudentValue(fullName(student)).includes(normalizedSearch)
      || normalizeStudentValue(student.massarNumber).includes(normalizedSearch)
      || normalizeStudentValue(student.receiptNumber).includes(normalizedSearch)
    return matchesSearch
      && (!classFilter || String(student.classId) === String(classFilter))
      && (!statusFilter || student.status === statusFilter)
      && (!registrationFilter || student.registrationType === registrationFilter)
      && documentStateMatches(student, documentFilter)
  })
  const filtersActive = Boolean(normalizedSearch || classFilter || statusFilter || registrationFilter || documentFilter)
  const clearStudentFilters = () => {
    setStudentSearch('')
    setClassFilter('')
    setStatusFilter('')
    setRegistrationFilter('')
    setDocumentFilter('')
    setCurrentPage(1)
  }

  useEffect(() => {
    const handleTopSearch = (event) => {
      setStudentSearch(typeof event.detail === 'string' ? event.detail : '')
      setCurrentPage(1)
    }
    window.addEventListener('student-search', handleTopSearch)
    return () => window.removeEventListener('student-search', handleTopSearch)
  }, [])

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize))
  const effectivePage = Math.min(currentPage, totalPages)
  const paginatedStudents = filteredStudents.slice((effectivePage - 1) * pageSize, effectivePage * pageSize)
  const printableStudents = printAll ? filteredStudents : paginatedStudents

  const exportFilteredStudents = async () => {
    if (!filteredStudents.length) return
    setExporting(true)
    setError('')
    try {
      const { default: ExcelJS } = await import('exceljs')
      const workbook = new ExcelJS.Workbook()
      const worksheet = workbook.addWorksheet(t.exportSheet)
      worksheet.columns = [
        { header: t.columns.id, key: 'massarNumber', width: 18 },
        { header: t.columns.fullName, key: 'fullName', width: 28 },
        { header: t.columns.gender, key: 'gender', width: 12 },
        { header: t.columns.birthDate, key: 'birthDate', width: 16 },
        { header: t.fields.className, key: 'className', width: 18 },
        { header: t.fatherName, key: 'fatherName', width: 24 },
        { header: t.phone, key: 'phone', width: 18 },
      ]
      filteredStudents.forEach((student) => worksheet.addRow({
        massarNumber: detailValue(student.massarNumber),
        fullName: fullName(student),
        gender: detailValue(student.gender),
        birthDate: detailValue(student.birthDate),
        className: detailValue(student.className),
        fatherName: detailValue(student.fatherName),
        phone: detailValue(student.phone),
      }))
      worksheet.getRow(1).font = { bold: true }
      worksheet.views = [{ rightToLeft: locale === 'ar' }]
      const buffer = await workbook.xlsx.writeBuffer()
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `lm-edu-students-${new Date().toISOString().slice(0, 10)}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch {
      setError(t.excelExportFailed)
    } finally {
      setExporting(false)
    }
  }

  useEffect(() => {
    if (!printAll) return
    const frame = window.requestAnimationFrame(() => {
      window.print()
      setPrintAll(false)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [printAll])

  const printFilteredStudents = () => {
    if (!filteredStudents.length) return
    setPrintAll(true)
  }

  useEffect(() => {
    let active = true
    const loadPage = async () => {
      setLoading(true)
      setPageError('')
      try {
        let settings = await fetchSettings(locale)
        settings = await migrateLegacySettingsIfNeeded(settings, locale)
        let savedSections = []
        try {
          savedSections = readImportedSections()
        } catch (storageError) {
          console.warn('Could not read the previously approved school sections.', storageError)
        }
        const currentNames = new Set(settings.classes.flatMap((schoolClass) => (
          [schoolClass.name, schoolClass.nameAr, schoolClass.nameFr].map(normalizeSectionName)
        )))
        const legacyClasses = savedSections
          .filter((section) => !currentNames.has(normalizeSectionName(section.name)))
          .filter((section) => settings.levels.some((level) => level.code === section.levelCode && settings.cycles.some((cycle) => cycle.code === section.cycleCode)))

        if (legacyClasses.length) {
          const knownCycles = settings.cycles
          const knownLevels = settings.levels
          const nextSettings = await updateStructure({
            cycles: knownCycles,
            levels: knownLevels,
            classes: [
              ...settings.classes,
              ...legacyClasses.map((section) => ({
                name: section.name,
                nameAr: section.name,
                nameFr: section.name,
                cycleCode: section.cycleCode,
                levelCode: section.levelCode,
                capacity: section.capacity || 30,
              })),
            ],
          }, locale)
          settings = nextSettings.settings
        }

        const loadedStudents = await fetchStudents(locale)
        if (!active) return
        setClasses(settings.classes)
        setCycles(settings.cycles)
        setLevels(settings.levels)
        setPricing(settings.pricing || {})
        setServices(settings.services || {})
        setDocumentRequirements(settings.documentRequirements || [])
        setStudents(loadedStudents)
        setInstitutionIdentity({
          name: locale === 'ar' ? settings.institution.nameAr : settings.institution.nameFr,
          logo: settings.institutionLogo || '',
        })
      } catch (loadError) {
        if (active) setPageError(loadError instanceof Error ? loadError.message : t.loadFailed)
      } finally {
        if (active) setLoading(false)
      }
    }

    loadPage()
    return () => { active = false }
  }, [locale, t.loadFailed])

  const completeImport = async (review) => {
    setImporting(true)
    const skippedSections = new Set(review.skippedSectionNames.map(normalizeSectionName))
    const skippedRows = review.importedRows.filter((student) => skippedSections.has(normalizeSectionName(student.className)))
    const importableRows = review.importedRows.filter((student) => !skippedSections.has(normalizeSectionName(student.className)))
    const existingStudents = new Set(students.map(getStudentKey))
    const classByName = new Map()
    for (const schoolClass of classes) {
      for (const name of [schoolClass.name, schoolClass.nameAr, schoolClass.nameFr]) {
        if (name) classByName.set(normalizeSectionName(name), schoolClass)
      }
    }
    const acceptedRows = []
    let clientDuplicates = 0
    let unregisteredRows = 0

    for (const student of importableRows) {
      const classRecord = classByName.get(normalizeSectionName(student.className))
      if (!classRecord) {
        unregisteredRows += 1
        continue
      }
      const studentKey = getStudentKey(student)
      if (existingStudents.has(studentKey)) {
        clientDuplicates += 1
        continue
      }
      existingStudents.add(studentKey)
      acceptedRows.push({
        ...student,
        classId: classRecord.id,
        status: 'active',
        registrationType: review.registrationType,
        fatherName: '',
        phone: '',
      })
    }

    try {
      const result = acceptedRows.length ? await importStudentRecords(acceptedRows, locale) : { imported: [], duplicates: 0 }
      if (result.imported.length) setStudents((current) => [...result.imported, ...current])
      setImportSummary(t.importResult(
        result.imported.length,
        clientDuplicates + result.duplicates,
        review.invalid,
        skippedRows.length + unregisteredRows,
        review.addedSectionNames.length,
      ))
      if (unregisteredRows) setImportError(t.classRequired)
    } catch (importFailure) {
      setImportError(importFailure instanceof Error ? importFailure.message : t.importFailed)
    } finally {
      setImporting(false)
    }
  }

  const advanceReview = async (nextReview) => {
    const nextIndex = nextReview.index + 1
    if (nextIndex >= nextReview.sections.length) {
      setImportReview(null)
      setSelectedCycleCode('')
      setSelectedLevelCode('')
      await completeImport(nextReview)
      return
    }

    setImportReview({ ...nextReview, index: nextIndex })
    setSelectedCycleCode('')
    setSelectedLevelCode('')
  }

  const addPendingSection = async () => {
    if (!pendingSection || !selectedCycleCode || !selectedLevelCode) {
      setImportError(t.sectionChoiceRequired)
      return
    }

    setImporting(true)
    try {
      const result = await updateStructure({
        cycles,
        levels,
        classes: [
          ...classes.map((schoolClass) => ({ ...schoolClass, name: schoolClass.name })),
          {
            name: pendingSection.name,
            nameAr: pendingSection.name,
            nameFr: pendingSection.name,
            cycleCode: selectedCycleCode,
            levelCode: selectedLevelCode,
            capacity: 30,
          },
        ],
      }, locale)
      setClasses(result.settings.classes)
      setCycles(result.settings.cycles)
      setLevels(result.settings.levels)
      setImportError('')
      await advanceReview({
        ...importReview,
        addedSectionNames: [...importReview.addedSectionNames, pendingSection.name],
      })
    } catch (saveFailure) {
      setImportError(saveFailure instanceof Error ? saveFailure.message : t.importFailed)
    } finally {
      setImporting(false)
    }
  }

  const skipPendingSection = () => {
    if (!pendingSection) return
    setImportError('')
    void advanceReview({
      ...importReview,
      skippedSectionNames: [...importReview.skippedSectionNames, pendingSection.name],
    })
  }

  const cancelImportReview = () => {
    setImportReview(null)
    setSelectedCycleCode('')
    setSelectedLevelCode('')
    setImportError('')
  }

  const handleWorkbookImport = (event) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    setImportError('')
    setImportSummary('')
    setFormOpen(false)
    setPendingImportFile(file)
    setImportType('new')
    setImportTypeOpen(true)
  }

  const confirmWorkbookImport = async () => {
    if (!pendingImportFile) return
    setImportTypeOpen(false)
    setImporting(true)
    setImportError('')
    try {
      const { importedRows, invalid } = await parseStudentWorkbook(pendingImportFile, t)
      const knownSections = new Set(classes.flatMap((schoolClass) => (
        [schoolClass.name, schoolClass.nameAr, schoolClass.nameFr].filter(Boolean).map(normalizeSectionName)
      )))
      const missingSections = new Map()
      for (const student of importedRows) {
        const key = normalizeSectionName(student.className)
        if (!knownSections.has(key) && !missingSections.has(key)) {
          missingSections.set(key, { name: student.className, sourceLevel: student.sourceLevel })
        }
      }

      const sections = [...missingSections.values()]
      const review = {
        importedRows,
        invalid,
        registrationType: importType,
        sections,
        index: 0,
        skippedSectionNames: [],
        addedSectionNames: [],
      }
      if (sections.length) setImportReview(review)
      else await completeImport(review)
    } catch (importFailure) {
      setImportError(importFailure instanceof Error ? importFailure.message : t.importFailed)
    } finally {
      setImporting(false)
      setPendingImportFile(null)
    }
  }

  const cancelWorkbookImport = () => {
    setImportTypeOpen(false)
    setPendingImportFile(null)
    setImportError('')
  }

  const openStudent = async (student) => {
    const requestId = ++profileRequestRef.current
    setSelectedStudentId(student.id)
    setProfileTab(userRole === 'accountant' ? 'payments' : 'info')
    setQuickPaySignal(0)
    setServicesFeedback('')
    setStudentProfile(null)
    setProfileError('')
    setProfileLoading(true)
    setPhotoError('')
    try {
      const profile = await fetchStudentProfile(student.id, locale)
      if (profileRequestRef.current === requestId) setStudentProfile(profile)
    } catch (loadError) {
      if (profileRequestRef.current === requestId) {
        setProfileError(loadError instanceof Error ? loadError.message : t.loadFailed)
      }
    } finally {
      if (profileRequestRef.current === requestId) setProfileLoading(false)
    }
  }

  const closeStudentProfile = () => {
    profileRequestRef.current += 1
    setSelectedStudentId('')
    setStudentProfile(null)
    setProfileError('')
    setProfileLoading(false)
  }

  const editStudent = (student) => {
    setEditingStudentId(student.id)
    setFormOpen(true)
    setError('')
  }

  const editSelectedStudent = () => {
    if (!selectedStudent) return
    setEditingStudentId(selectedStudent.id)
    profileRequestRef.current += 1
    setSelectedStudentId('')
    setStudentProfile(null)
    setProfileError('')
    setFormOpen(true)
  }

  const toggleStudentService = async (serviceKey) => {
    if (!selectedStudent || servicesSaving) return
    const currentServices = selectedStudent.serviceIds || []
    const nextServices = currentServices.includes(serviceKey)
      ? currentServices.filter((item) => item !== serviceKey)
      : [...currentServices, serviceKey]
    setServicesSaving(true)
    setServicesFeedback('')
    try {
      const saved = await updateStudent(selectedStudent.id, {
        ...selectedStudent,
        registrationType: selectedStudent.registrationType === 'unassigned' ? 'new' : selectedStudent.registrationType,
        serviceIds: nextServices,
      }, locale)
      setStudents((current) => current.map((student) => student.id === saved.id ? saved : student))
      setServicesFeedback(isAr ? 'تم تحديث الخدمات بنجاح.' : 'Services mis à jour.')
    } catch (saveError) {
      setProfileError(saveError instanceof Error ? saveError.message : t.loadFailed)
    } finally {
      setServicesSaving(false)
    }
  }

  const saveDocumentStatus = async (document, status) => {
    if (!selectedStudent || documentSavingId) return
    setDocumentSavingId(document.requirementId)
    setProfileError('')
    try {
      const saved = await updateStudentDocumentStatus(selectedStudent.id, document.requirementId, status, locale)
      setStudentProfile(saved)
      setStudents((current) => current.map((student) => student.id === saved.id ? saved : student))
    } catch (saveError) {
      setProfileError(saveError instanceof Error ? saveError.message : t.documentSaveFailed)
    } finally {
      setDocumentSavingId('')
    }
  }

  const uploadStudentPhoto = async (event) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file || !selectedStudent) return
    if (file.size > 2 * 1024 * 1024) {
      setPhotoError(t.photoTooLarge)
      return
    }

    setPhotoSaving(true)
    setPhotoError('')
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(new Error(t.photoFailed))
        reader.readAsDataURL(file)
      })
      const saved = await updateStudentPhoto(selectedStudent.id, dataUrl, locale)
      setStudents((current) => current.map((student) => student.id === saved.id ? saved : student))
    } catch (uploadError) {
      setPhotoError(uploadError instanceof Error ? uploadError.message : t.photoFailed)
    } finally {
      setPhotoSaving(false)
    }
  }

  const confirmStudentDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setError('')
    try {
      await deleteStudent(deleteTarget.id, locale)
      setStudents((current) => current.filter((student) => student.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : t.loadFailed)
    } finally {
      setDeleting(false)
    }
  }

  if (loading) {
    return <div className="students-page"><p className="student-import-feedback">{t.loading}</p></div>
  }

  if (selectedStudent) {
    const details = [
      [t.columns.id, selectedStudent.massarNumber],
      [t.fields.surname, selectedStudent.surname],
      [t.fields.firstName, selectedStudent.firstName],
      [t.columns.gender, selectedStudent.gender],
      [t.columns.birthDate, selectedStudent.birthDate],
      [t.fields.birthPlace, selectedStudent.birthPlace],
      [t.fields.className, selectedStudent.className],
      [t.fields.registrationType, registrationTypeLabel(selectedStudent.registrationType)],
      [t.fatherName, selectedStudent.fatherName],
      [t.phone, selectedStudent.phone],
    ]
    if (formOpen) {
    const editingStudent = editingStudentId
      ? students.find((student) => student.id === editingStudentId) || null
      : null
    return (
      <NewRegistration
        locale={locale}
        userRole={userRole}
        institutionIdentity={institutionIdentity}
        students={students}
        cycles={cycles}
        levels={levels}
        classes={classes}
        pricing={pricing}
        services={services}
        documentRequirements={documentRequirements}
        editingStudent={editingStudent}
        onCancel={() => { setFormOpen(false); setEditingStudentId(''); setError('') }}
        onSaved={(saved, { keepOpen, isEdit }) => {
          setStudents((current) => isEdit
            ? current.map((student) => student.id === saved.id ? saved : student)
            : [saved, ...current])
          if (!keepOpen) {
            setFormOpen(false)
            setEditingStudentId('')
          }
        }}
      />
    )
  }

  return (
      <div className="students-page student-profile-page">
        <div className="student-print-identity student-profile-print-identity" aria-hidden="true">
          {institutionIdentity.logo && <img className="student-print-logo" src={institutionIdentity.logo} alt="" />}
          <div>
            <strong>{institutionIdentity.name || (locale === 'ar' ? 'المؤسسة التعليمية' : 'Établissement scolaire')}</strong>
            <small>LM EDU · School Management System</small>
          </div>
        </div>
        <button className="students-profile-back no-print" type="button" onClick={closeStudentProfile}>‹ {t.back}</button>

        <section className="profile-hero-card">
          <div className="profile-hero-main">
            <div className="profile-hero-photo-wrap">
              {selectedStudent.hasPhoto
                ? <img className="profile-hero-photo" src={`/api/students/${encodeURIComponent(selectedStudent.id)}/photo`} alt={fullName(selectedStudent)} />
                : <div className="profile-hero-photo-placeholder" aria-label={t.noPhoto}><Icon name="users" size={30} /></div>}
              <input ref={photoInputRef} className="students-import-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadStudentPhoto} />
              <button className="profile-photo-edit-btn no-print" type="button" disabled={photoSaving} onClick={() => photoInputRef.current?.click()}>
                {photoSaving ? '...' : t.uploadPhoto}
              </button>
            </div>
            <div className="profile-hero-identity">
              <p className="students-eyebrow">{t.subtitle}</p>
              <h1>{fullName(selectedStudent)}</h1>
              <div className="profile-hero-badges">
                <span className="student-registration-id" dir="ltr">{selectedStudent.massarNumber}</span>
                {selectedStudent.className && <span className="profile-hero-chip">{selectedStudent.className}</span>}
                <span className={`student-status-badge ${selectedStudent.status === 'pending' ? 'pending' : 'active'}`}>
                  {selectedStudent.status === 'pending' ? t.pending : t.active}
                </span>
              </div>
              {photoError && <p className="student-form-error" role="alert">{photoError}</p>}
            </div>
          </div>
          <div className="students-heading-actions no-print">
            {userRole !== 'secretary' && (
              <button
                className="students-add-button"
                type="button"
                onClick={() => {
                  setProfileTab('payments')
                  setQuickPaySignal((n) => n + 1)
                }}
              >
                <span>+</span> {isAr ? 'أداء جديد' : 'Nouveau paiement'}
              </button>
            )}
            <button className="students-import-button" type="button" onClick={() => window.print()}>{t.printProfile}</button>
            <button className="students-import-button" type="button" onClick={editSelectedStudent}>{t.edit}</button>
          </div>
        </section>

        <div className="profile-tabs no-print" role="tablist" aria-label={fullName(selectedStudent)}>
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'info'}
            className={`profile-tab${profileTab === 'info' ? ' is-active' : ''}`}
            onClick={() => setProfileTab('info')}
          >
            <Icon name="users" size={16} />
            <span>{isAr ? 'ملف التلميذ' : 'Fiche élève'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'documents'}
            className={`profile-tab${profileTab === 'documents' ? ' is-active' : ''}`}
            onClick={() => setProfileTab('documents')}
          >
            <Icon name="check" size={16} />
            <span>{t.documentsTitle}</span>
          </button>
          {userRole !== 'secretary' && (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={profileTab === 'services'}
                className={`profile-tab${profileTab === 'services' ? ' is-active' : ''}`}
                onClick={() => setProfileTab('services')}
              >
                <Icon name="grid" size={16} />
                <span>{isAr ? 'الخدمات' : 'Services'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={profileTab === 'payments'}
                className={`profile-tab${profileTab === 'payments' ? ' is-active' : ''}`}
                onClick={() => setProfileTab('payments')}
              >
                <Icon name="wallet" size={16} />
                <span>{isAr ? 'الأداءات' : 'Paiements'}</span>
              </button>
            </>
          )}
        </div>

        {profileTab === 'info' && (
          <section className="student-profile-card">
            <dl className="student-profile-details">
              {details.map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{detailValue(value)}</dd></div>
              ))}
            </dl>
          </section>
        )}

        {profileTab === 'documents' && (
          <section className="student-documents-card">
            <div className="student-documents-heading">
              <div><h2>{t.documentsTitle}</h2><p>{t.documentsHint}</p></div>
              <span className="student-document-summary">
                {documentSummary(studentProfile)}
              </span>
            </div>
            {profileError && <p className="student-import-feedback error" role="alert">{profileError}</p>}
            {profileLoading && <p className="student-document-empty" role="status">{t.profileLoading}</p>}
            {!profileLoading && selectedStudent.registrationType === 'unassigned' && (
              <p className="student-document-empty">{t.classifyRegistration}</p>
            )}
            {!profileLoading && selectedStudent.registrationType !== 'unassigned' && studentProfile?.documentChecklist?.length === 0 && (
              <p className="student-document-empty">{t.noRequiredDocuments}</p>
            )}
            {!profileLoading && studentProfile?.documentChecklist?.length > 0 && (
              <div className="student-document-list">
                {studentProfile.documentChecklist.map((document) => (
                  <label className="student-document-row" key={document.requirementId}>
                    <span>{locale === 'fr' ? document.nameFr : document.nameAr}</span>
                    <select
                      value={document.status}
                      disabled={Boolean(documentSavingId)}
                      onChange={(event) => saveDocumentStatus(document, event.target.value)}
                    >
                      <option value="missing">{t.missing}</option>
                      <option value="received">{t.received}</option>
                    </select>
                  </label>
                ))}
              </div>
            )}
          </section>
        )}

        {profileTab === 'services' && userRole !== 'secretary' && (
          <section className="student-documents-card">
            <div className="student-documents-heading">
              <div>
                <h2>{isAr ? 'الخدمات المدرسية المشترك فيها' : 'Services scolaires souscrits'}</h2>
                <p>{isAr ? 'اضغط على أي خدمة لتفعيلها أو إلغائها لهذا التلميذ.' : 'Cliquez sur un service pour l’activer ou le désactiver.'}</p>
              </div>
              <span className="student-document-summary">
                {(selectedStudent.serviceIds || []).length} {isAr ? 'خدمات نشطة' : 'actifs'}
              </span>
            </div>
            {servicesFeedback && <p className="student-import-feedback success" role="status">{servicesFeedback}</p>}
            <div className="profile-services-grid">
              {Object.entries(services || {}).map(([key, cfg]) => {
                const active = (selectedStudent.serviceIds || []).includes(key)
                const amount = Number.parseFloat(String(cfg?.amount ?? '0').replace(',', '.')) || 0
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={servicesSaving}
                    className={`profile-service-card${active ? ' is-active' : ''}`}
                    onClick={() => toggleStudentService(key)}
                  >
                    <span className="profile-service-check">{active ? '✓' : ''}</span>
                    <div>
                      <strong>{(serviceLabels[locale] || serviceLabels.ar)[key] || key}</strong>
                      <small dir="ltr">{amount} {isAr ? 'درهم / شهر' : 'DH / mois'}</small>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {profileTab === 'payments' && userRole !== 'secretary' && (
          <StudentPayments
            key={selectedStudent.id}
            locale={locale}
            student={selectedStudent}
            classes={classes}
            levels={levels}
            pricing={pricing}
            services={services}
            institutionIdentity={institutionIdentity}
            quickPaySignal={quickPaySignal}
          />
        )}
      </div>
    )
  }

  if (formOpen) {
    const editingStudent = editingStudentId
      ? students.find((student) => student.id === editingStudentId) || null
      : null
    return (
      <NewRegistration
        locale={locale}
        userRole={userRole}
        institutionIdentity={institutionIdentity}
        students={students}
        cycles={cycles}
        levels={levels}
        classes={classes}
        pricing={pricing}
        services={services}
        documentRequirements={documentRequirements}
        editingStudent={editingStudent}
        onCancel={() => { setFormOpen(false); setEditingStudentId(''); setError('') }}
        onSaved={(saved, { keepOpen, isEdit }) => {
          setStudents((current) => isEdit
            ? current.map((student) => student.id === saved.id ? saved : student)
            : [saved, ...current])
          if (!keepOpen) {
            setFormOpen(false)
            setEditingStudentId('')
          }
        }}
      />
    )
  }

  return (
    <div className="students-page">
      <header className="students-page-heading">
        <div className="students-heading-copy">
          <p className="students-eyebrow">{t.subtitle}</p>
          <div className="students-title-row"><h1>{t.title}</h1><span className="students-heading-count">{t.count(students.length)}</span></div>
        </div>
        <div className="students-heading-actions">
          <input
            ref={fileInputRef}
            className="students-import-input"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-label={t.import}
            onChange={handleWorkbookImport}
          />
          <button className="students-import-button" type="button" disabled={importing || Boolean(importReview) || importTypeOpen} onClick={() => fileInputRef.current?.click()}>
            <span aria-hidden="true">↑</span>{importing ? t.importing : t.import}
          </button>
          <button className="students-import-button" type="button" disabled={exporting || !filteredStudents.length} onClick={exportFilteredStudents}>
            {exporting ? t.exporting : t.exportExcel}
          </button>
          <button className="students-import-button no-print" type="button" disabled={!filteredStudents.length} onClick={printFilteredStudents}>{t.printList}</button>
          <button
            className="students-add-button"
            type="button"
            disabled={Boolean(importReview) || !classes.length}
            aria-expanded={formOpen}
            aria-controls="student-entry-form"
            onClick={() => { setFormOpen(true); setEditingStudentId(''); setError('') }}
          >
            <span aria-hidden="true">{formOpen ? '−' : '+'}</span>{formOpen ? t.cancel : t.add}
          </button>
        </div>
      </header>

      {pageError && <p className="student-import-feedback error" role="alert">{pageError || t.loadFailed}</p>}
      {importError && <p className="student-import-feedback error" role="alert">{importError}</p>}
      {importSummary && <p className="student-import-feedback success" role="status">{importSummary}</p>}

      {importTypeOpen && (
        <div className="student-section-dialog-backdrop">
          <section className="student-section-dialog" role="dialog" aria-modal="true" aria-labelledby="student-import-type-title">
            <div className="student-section-dialog-heading">
              <span className="student-entry-icon"><Icon name="users" size={20} /></span>
              <div><h2 id="student-import-type-title">{t.importTypeTitle}</h2></div>
            </div>
            <p className="student-section-dialog-message">{t.importTypeMessage}</p>
            <div className="student-section-dialog-fields single">
              <label><span>{t.fields.registrationType}</span><select value={importType} onChange={(event) => setImportType(event.target.value)}>
                <option value="new">{t.registrationTypes.new}</option>
                <option value="renewal">{t.registrationTypes.renewal}</option>
              </select></label>
            </div>
            <div className="student-section-dialog-actions">
              <button className="students-cancel-button" type="button" onClick={cancelWorkbookImport}>{t.cancel}</button>
              <button className="students-save-button" type="button" disabled={importing} onClick={confirmWorkbookImport}>{t.confirmImport}</button>
            </div>
          </section>
        </div>
      )}

      {deleteTarget && (
        <div className="student-section-dialog-backdrop">
          <section className="student-section-dialog student-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="student-delete-dialog-title">
            <div className="student-section-dialog-heading">
              <div><h2 id="student-delete-dialog-title">{t.deleteTitle}</h2></div>
            </div>
            <p className="student-section-dialog-message">{t.deleteMessage(fullName(deleteTarget))}</p>
            {error && <p className="student-form-error" role="alert">{error}</p>}
            <div className="student-section-dialog-actions">
              <button className="students-cancel-button" type="button" disabled={deleting} onClick={() => { setDeleteTarget(null); setError('') }}>{t.cancel}</button>
              <button className="student-delete-confirm-button" type="button" disabled={deleting} onClick={confirmStudentDelete}>{deleting ? t.deleting : t.confirmDelete}</button>
            </div>
          </section>
        </div>
      )}

      {pendingSection && (
        <div className="student-section-dialog-backdrop">
          <section className="student-section-dialog" role="dialog" aria-modal="true" aria-labelledby="student-section-dialog-title">
            <div className="student-section-dialog-heading">
              <span className="student-entry-icon"><Icon name="users" size={20} /></span>
              <div><h2 id="student-section-dialog-title">{t.sectionReviewTitle}</h2><p>{t.sectionProgress(importReview.index + 1, importReview.sections.length)}</p></div>
            </div>
            <p className="student-section-dialog-message">{t.sectionReviewMessage(pendingSection.name, pendingSection.sourceLevel)}</p>
            <div className="student-section-dialog-fields">
              <label><span>{t.cycle}</span><select required value={selectedCycleCode} onChange={(event) => { setSelectedCycleCode(event.target.value); setSelectedLevelCode(''); setImportError('') }}>
                <option value="">{t.selectCycle}</option>
                {cycles.map((cycle) => <option key={cycle.code} value={cycle.code}>{cycle.name}</option>)}
              </select></label>
              <label><span>{t.level}</span><select required disabled={!selectedCycleCode} value={selectedLevelCode} onChange={(event) => { setSelectedLevelCode(event.target.value); setImportError('') }}>
                <option value="">{t.selectLevel}</option>
                {pendingLevels.map((level) => <option key={level.code} value={level.code}>{level.name}</option>)}
              </select></label>
            </div>
            <div className="student-section-dialog-actions">
              <button className="students-cancel-button" type="button" onClick={cancelImportReview}>{t.cancelImport}</button>
              <button className="students-cancel-button" type="button" onClick={skipPendingSection}>{t.skipSection}</button>
              <button className="students-save-button" type="button" disabled={importing} onClick={addPendingSection}>{t.addSection}</button>
            </div>
          </section>
        </div>
      )}

      <section className="student-list-card">
        <div className="student-list-heading">
          <div><h2>{t.list}</h2><p>{filtersActive ? t.filteredCount(filteredStudents.length, students.length) : t.count(students.length)}</p></div>
          <div className="student-list-heading-actions">
            <button className="students-import-button no-print" type="button" disabled={!filteredStudents.length} onClick={printFilteredStudents}>{t.printList}</button>
            <span className="student-list-icon no-print"><Icon name="users" size={19} /></span>
          </div>
        </div>
        <div className={`student-filter-toolbar no-print${filtersActive ? ' is-active' : ''}`} aria-label={t.filtersTitle}>
          <div className="student-filter-toolbar-title" aria-hidden="true"><span></span>{t.filtersTitle}</div>
          <label className="student-search-field">
            <span className="students-visually-hidden">{t.searchLabel}</span>
            <span className="student-search-icon" aria-hidden="true">⌕</span>
            <input
              type="search"
              value={studentSearch}
              placeholder={t.searchPlaceholder}
              onChange={(event) => { setStudentSearch(event.target.value); setCurrentPage(1) }}
            />
          </label>
          <label>
            <span className="students-visually-hidden">{t.fields.className}</span>
            <select value={classFilter} onChange={(event) => { setClassFilter(event.target.value); setCurrentPage(1) }}>
              <option value="">{t.allClasses}</option>
              {classes.map((schoolClass) => <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>)}
            </select>
          </label>
          <label>
            <span className="students-visually-hidden">{t.statusLabel}</span>
            <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setCurrentPage(1) }}>
              <option value="">{t.allStatuses}</option>
              <option value="active">{t.active}</option>
              <option value="pending">{t.pending}</option>
            </select>
          </label>
          <label>
            <span className="students-visually-hidden">{t.fields.registrationType}</span>
            <select value={registrationFilter} onChange={(event) => { setRegistrationFilter(event.target.value); setCurrentPage(1) }}>
              <option value="">{t.allRegistrationTypes}</option>
              <option value="new">{t.registrationTypes.new}</option>
              <option value="renewal">{t.registrationTypes.renewal}</option>
              <option value="unassigned">{t.registrationTypes.unassigned}</option>
            </select>
          </label>
          <label>
            <span className="students-visually-hidden">{t.documentsTitle}</span>
            <select value={documentFilter} onChange={(event) => { setDocumentFilter(event.target.value); setCurrentPage(1) }}>
              <option value="">{t.allDocumentStates}</option>
              <option value="missing">{t.documentMissing}</option>
              <option value="complete">{t.documentComplete}</option>
              <option value="no_requirements">{t.documentNoRequirements}</option>
              <option value="unassigned">{t.documentUnassigned}</option>
            </select>
          </label>
          {filtersActive && (
            <button className="student-clear-filter" type="button" onClick={clearStudentFilters}>{t.clearFilters}</button>
          )}
        </div>
        <div className="student-print-header" aria-hidden="true">
          <div className="student-print-identity">
            {institutionIdentity.logo && <img className="student-print-logo" src={institutionIdentity.logo} alt="" />}
            <div>
              <strong>{institutionIdentity.name || (locale === 'ar' ? 'المؤسسة التعليمية' : 'Établissement scolaire')}</strong>
              <small>LM EDU · School Management System</small>
            </div>
          </div>
          <h2>{t.printTitle}</h2>
          <p>{t.printCount(filteredStudents.length)}</p>
        </div>
        <div className="student-list-scroll">
          <table className="student-list-table">
            <thead><tr>
              <th>{t.columns.photo}</th><th>{t.columns.id}</th><th>{t.columns.fullName}</th><th>{t.columns.gender}</th>
              <th>{t.columns.birthDate}</th><th>{t.fields.className}</th><th>{isAr ? 'الملاحظات' : 'Observations'}</th><th>{t.columns.actions}</th>
            </tr></thead>
            <tbody>
              {printableStudents.map((student) => (
                <tr key={student.id}>
                  <td>
                    {student.hasPhoto
                      ? <img className="student-table-photo" src={`/api/students/${encodeURIComponent(student.id)}/photo`} alt={fullName(student)} />
                      : <span className="student-table-photo-placeholder" aria-label={t.noPhoto}><Icon name="users" size={16} /></span>}
                  </td>
                  <td><span className="student-registration-id">{student.massarNumber}</span></td>
                  <td>
                    <button className="student-name-link no-print" type="button" onClick={() => openStudent(student)}>{fullName(student)}</button>
                    <span className="student-print-name">{fullName(student)}</span>
                  </td>
                  <td>{detailValue(student.gender)}</td>
                  <td>{detailValue(student.birthDate)}</td>
                  <td>{student.className}</td>
                  <td>
                    <div className="student-notes-cell">
                      {student.receiptNumber && (
                        <span className="student-status-badge active">
                          {isAr ? 'مؤدّى' : 'Payé'}
                        </span>
                      )}
                      {student.profileCompleted === false && (
                        <button
                          type="button"
                          className="student-status-badge pending is-clickable no-print"
                          onClick={() => editStudent(student)}
                        >
                          {isAr ? 'بانتظار الاستكمال' : 'À compléter'}
                        </button>
                      )}
                      {student.notes && (
                        <span className="student-note-text">{student.notes}</span>
                      )}
                      {!student.receiptNumber && student.profileCompleted !== false && !student.notes && (
                        <span>—</span>
                      )}
                    </div>
                  </td>
                  <td><div className="student-table-actions no-print">
                    <button className="student-action-button view" type="button" title={`${t.viewAction}: ${fullName(student)}`} aria-label={`${t.viewAction}: ${fullName(student)}`} onClick={() => openStudent(student)}><Icon name="eye" size={16} /></button>
                    <button className="student-action-button edit" type="button" title={`${t.editAction}: ${fullName(student)}`} aria-label={`${t.editAction}: ${fullName(student)}`} onClick={() => editStudent(student)}><Icon name="edit" size={16} /></button>
                    <button className="student-action-button delete" type="button" title={`${t.deleteAction}: ${fullName(student)}`} aria-label={`${t.deleteAction}: ${fullName(student)}`} onClick={() => { setDeleteTarget(student); setError('') }}><Icon name="trash" size={16} /></button>
                  </div></td>
                </tr>
              ))}
              {filteredStudents.length === 0 && <tr><td className="student-list-empty" colSpan="8">{filtersActive ? t.noResults : t.empty}</td></tr>}
            </tbody>
          </table>
        </div>
        {filteredStudents.length > 0 && (
          <div className="student-mobile-list no-print">
            {printableStudents.map((student) => (
              <article className="student-mobile-card" key={student.id}>
                <div className="student-mobile-heading">
                  <div className="student-mobile-identity">
                    {student.hasPhoto
                      ? <img className="student-mobile-photo" src={`/api/students/${encodeURIComponent(student.id)}/photo`} alt={fullName(student)} />
                      : <span className="student-mobile-photo-placeholder" aria-label={t.none}><Icon name="users" size={18} /></span>}
                    <div>
                    <button className="student-mobile-name" type="button" onClick={() => openStudent(student)}>{fullName(student)}</button>
                    <p><span>{t.columns.id}</span> <b dir="ltr">{student.massarNumber}</b></p>
                    </div>
                  </div>
                  <span className={`student-status-badge ${student.status === 'pending' ? 'pending' : 'active'}`}>
                    {student.status === 'pending' ? t.pending : t.active}
                  </span>
                </div>
                <dl className="student-mobile-details">
                  <div><dt>{t.fields.className}</dt><dd>{detailValue(student.className)}</dd></div>
                  <div><dt>{t.columns.birthDate}</dt><dd>{detailValue(student.birthDate)}</dd></div>
                  <div><dt>{t.columns.gender}</dt><dd>{detailValue(student.gender)}</dd></div>
                  <div><dt>{t.fields.registrationType}</dt><dd>{registrationTypeLabel(student.registrationType)}</dd></div>
                  <div><dt>{t.documentsTitle}</dt><dd>{documentSummary(student)}</dd></div>
                </dl>
                <div className="student-mobile-actions">
                  <button className="student-action-button view" type="button" title={t.viewAction} aria-label={t.viewAction} onClick={() => openStudent(student)}><Icon name="eye" size={17} /></button>
                  <button className="student-action-button edit" type="button" title={t.editAction} aria-label={t.editAction} onClick={() => editStudent(student)}><Icon name="edit" size={17} /></button>
                  <button className="student-action-button delete" type="button" title={t.deleteAction} aria-label={t.deleteAction} onClick={() => { setDeleteTarget(student); setError('') }}><Icon name="trash" size={17} /></button>
                </div>
              </article>
            ))}
          </div>
        )}
        {filteredStudents.length === 0 && (
          <div className="student-mobile-empty no-print">
            <p>{filtersActive ? t.noResults : t.empty}</p>
            {filtersActive && <button className="student-clear-filter" type="button" onClick={clearStudentFilters}>{t.resetFilters}</button>}
          </div>
        )}
        {filteredStudents.length > 0 && (
          <div className="student-pagination no-print" aria-label={isAr ? 'ترقيم الصفحات' : 'Pagination'}>
            <label>
              <span>{t.paginationRows}</span>
              <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setCurrentPage(1) }}>
                {[10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            <span className="student-pagination-range">
              {(effectivePage - 1) * pageSize + 1}–{Math.min(effectivePage * pageSize, filteredStudents.length)} / {filteredStudents.length}
            </span>
            <div className="student-pagination-actions">
              <button type="button" disabled={effectivePage <= 1} onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}>{t.paginationPrevious}</button>
              <span>{t.paginationPage} {effectivePage} {t.paginationOf} {totalPages}</span>
              <button type="button" disabled={effectivePage >= totalPages} onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}>{t.paginationNext}</button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
