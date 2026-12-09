import { useCallback, useEffect, useState } from 'react'
import { moroccoDirectorates } from '../../data/moroccoDirectorates'
import {
  normalizeSectionName,
  readImportedSections,
  removeImportedSection,
  updateImportedSection,
} from '../../data/schoolStructure'
import {
  fetchSettings,
  migrateLegacySettingsIfNeeded,
  updateInstitutionLogo as persistInstitutionLogo,
  updateInstitutionSettings,
  updateDocumentRequirements,
  updatePricing,
  updateServices,
  updateStructure,
  updateSubjects,
  updatePreferences,
} from '../../data/settingsApi'
import { DEFAULT_TIMETABLE_SCHEDULE, TIMETABLE_DAYS, TIMETABLE_TIME_SLOTS } from '../../data/timetableConstants'
import './Settings.css'

const LEVEL_PRICES_STORAGE_KEY = 'school-settings-level-prices-v1'
const SCHOOL_SERVICES_STORAGE_KEY = 'school-settings-services-v1'
const SCHOOL_YEAR_MONTHS = 10
const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024
const REGISTRATION_PRICE_KEY = 'institution-registration-fee'
const SCHOOL_SERVICE_KEYS = ['transport', 'canteen', 'afterSchoolCare', 'extracurricular', 'clubs', 'healthSupport', 'library']

const getLevelPriceKey = (cycleCode, levelCode) => JSON.stringify([cycleCode, levelCode])
const getPricingCycleKey = (cycleCode, index) => JSON.stringify([cycleCode, index])

const readSchoolServices = () => {
  try {
    const savedServices = JSON.parse(localStorage.getItem(SCHOOL_SERVICES_STORAGE_KEY) || '{}')
    if (!savedServices || typeof savedServices !== 'object' || Array.isArray(savedServices)) return {}
    return Object.fromEntries(SCHOOL_SERVICE_KEYS.map((key) => {
      const service = savedServices[key]
      const amount = service?.amount
      return [key, {
        enabled: service?.enabled === true,
        amount: typeof amount === 'string' && amount.trim() !== '' && Number.isFinite(Number(amount)) && Number(amount) >= 0 ? amount : '',
      }]
    }))
  } catch {
    return {}
  }
}

const readLevelPrices = () => {
  try {
    const savedPrices = JSON.parse(localStorage.getItem(LEVEL_PRICES_STORAGE_KEY) || '{}')
    if (!savedPrices || typeof savedPrices !== 'object' || Array.isArray(savedPrices)) return {}

    return Object.fromEntries(Object.entries(savedPrices).filter(([, amount]) => (
      typeof amount === 'string' && amount.trim() !== '' && Number.isFinite(Number(amount)) && Number(amount) >= 0
    )))
  } catch {
    return {}
  }
}

const initializeClasses = (structure) => {
  const classes = structure.classes.map((row) => ({
    ...row,
    cycle: row.cycle || structure.levels.find((level) => level.name === row.level)?.cycle || '',
  }))

  for (const section of readImportedSections()) {
    const level = structure.levels.find((item) => item.code === section.levelCode)
    const cycle = structure.cycles.find((item) => item.code === section.cycleCode)
    if (!level || !cycle || level.cycle !== cycle.name) continue
    if (classes.some((item) => normalizeSectionName(item.name) === normalizeSectionName(section.name))) continue
    classes.push({ name: section.name, level: level.name, cycle: cycle.name, capacity: section.capacity || 30 })
  }
  return classes
}

const settingsCopy = {
  ar: {
    title: 'الإعدادات',
    subtitle: 'إدارة بيانات المؤسسة والبنية التربوية',
    tabs: { institution: 'معلومات المؤسسة', structure: 'البنية التربوية', timetable: 'الأيام والتوقيت', pricing: 'أثمنة المستويات', services: 'الخدمات', documents: 'وثائق التسجيل', appearance: 'تفضيلات المظهر' },
    pricing: {
      title: 'أثمنة المستويات',
      subtitle: 'حدد الواجب الشهري لكل مستوى. الواجب السنوي يُؤدى مرة واحدة عن 10 أشهر (من شتنبر إلى يونيو).',
      amount: 'الواجب الشهري',
      annual: 'الواجب السنوي (10 أشهر)',
      registration: 'واجب التسجيل الموحد (مرة واحدة في السنة)',
      registrationHint: 'مبلغ موحد لجميع التلاميذ، بغض النظر عن المستوى.',
      currency: 'درهم مغربي (MAD)',
      empty: 'أضف مستويات من قسم البنية التربوية لإدخال أثمنتها.',
      save: 'حفظ الأثمنة',
      saved: 'تم حفظ الأثمنة بنجاح',
      saveError: 'تعذر حفظ الأثمنة. تحقق من إعدادات التخزين وحاول مجدداً.',
      invalid: 'يرجى إدخال مبلغ صحيح غير سالب.',
    },
    services: {
      title: 'خدمات المؤسسة',
      subtitle: 'فعّل الخدمات التي تقدمها المؤسسة، ثم أدخل ثمن كل خدمة مفعّلة.',
      amount: 'الثمن',
      services: {
        transport: 'النقل المدرسي (واجب شهري)',
        canteen: 'المطعم المدرسي',
        afterSchoolCare: 'الحراسة التربوية',
        extracurricular: 'الأنشطة الموازية',
        clubs: 'الأندية والورشات',
        healthSupport: 'الصحة والرفاه',
        library: 'المكتبة',
      },
      save: 'حفظ الخدمات',
      saved: 'تم حفظ إعدادات الخدمات بنجاح',
      saveError: 'تعذر حفظ إعدادات الخدمات. تحقق من إعدادات التخزين وحاول مجدداً.',
      invalid: 'يرجى إدخال مبلغ صحيح غير سالب.',
      currency: 'درهم مغربي (MAD)',
    },
    timetable: {
      title: 'أيام الدراسة والحصص',
      subtitle: 'حدد أيام العمل وعدد الحصص اليومية ووقت بداية ونهاية كل حصة.',
      daysTitle: 'أيام العمل',
      periodCount: 'عدد الحصص اليومية',
      period: 'الحصة',
      start: 'وقت البداية',
      end: 'وقت النهاية',
      periodHint: 'يمكن تعديل توقيت كل حصة بشكل مستقل.',
      save: 'حفظ إعدادات الجدول',
      saved: 'تم حفظ إعدادات الجدول بنجاح.',
      saveError: 'تعذر حفظ إعدادات الجدول.',
    },
    documents: {
      title: 'وثائق التسجيل',
      subtitle: 'حدد الوثائق المطلوبة لكل مستوى حسب نوع التسجيل. شهادة المغادرة مطلوبة افتراضياً للتسجيل الجديد ويمكن تعديلها.',
      newRegistration: 'تسجيل جديد',
      renewal: 'إعادة التسجيل',
      level: 'المستوى',
      selectLevel: 'اختر المستوى',
      nameAr: 'اسم الوثيقة بالعربية',
      nameFr: 'اسم الوثيقة بالفرنسية',
      add: 'إضافة وثيقة',
      remove: 'حذف',
      save: 'حفظ الوثائق المطلوبة',
      saved: 'تم حفظ وثائق التسجيل بنجاح.',
      saveError: 'تعذر حفظ وثائق التسجيل.',
      empty: 'لا توجد وثائق مطلوبة لهذا الاختيار.',
      emptyLevels: 'أضف المستويات أولاً من البنية التربوية.',
    },
    appearance: {
      title: 'تفضيلات المظهر',
      subtitle: 'اختر النمط واللون المعتمد للتطبيق',
      modeTitle: 'النمط',
      light: 'فاتح',
      dark: 'داكن',
      paletteTitle: 'لوحات الألوان',
      palettes: { violet: 'بنفسجي', blue: 'أزرق', teal: 'فيروزي' },
      systemIdentity: 'هوية النظام',
      systemIdentityHint: 'هوية المنتج ثابتة ومنفصلة عن هوية المؤسسة.',
      systemName: 'الاسم الكامل',
      systemProduct: 'وصف المنتج',
      systemTagline: 'الشعار',
    },
    institution: {
      identity: 'هوية المؤسسة',
      identityHint: 'الاسم والشعار المعتمد للمؤسسة',
      uploadLogo: 'إضافة شعار',
      replaceLogo: 'تغيير الشعار',
      removeLogo: 'حذف الشعار',
      logoInvalid: 'اختار صورة بصيغة PNG أو JPEG أو WebP.',
      logoTooLarge: 'حجم الشعار يجب ألا يتجاوز 2 ميغابايت.',
      logoReadError: 'تعذر قراءة الصورة. حاول اختيار ملف آخر.',
      logoStorageError: 'تعذر حفظ الشعار في هذا الجهاز.',
      logoSaved: 'تم حفظ الشعار بنجاح.',
      details: 'معلومات المؤسسة',
      detailsHint: 'ابدأ باختيار الجهة والمديرية، ثم أكمل بيانات المؤسسة.',
      groups: { location: 'الموقع الإداري', identity: 'معلومات المؤسسة', administration: 'المسؤولون', contact: 'معلومات التواصل' },
      selectRegion: 'اختر الجهة',
      selectDirectorate: 'اختر المديرية الإقليمية',
      otherDirectorate: 'أخرى',
      customDirectorate: 'اسم المديرية',
      year: 'السنة الدراسية',
      yearHint: 'الفترة المعتمدة للتقارير والحضور',
      fields: { nameAr: 'اسم المؤسسة بالعربية', nameFr: 'اسم المؤسسة بالفرنسية', type: 'نوع المؤسسة', identifier: 'معرف المؤسسة', founder: 'اسم المؤسس', director: 'اسم المدير', region: 'الجهة', directorate: 'المديرية الإقليمية', phone: 'الهاتف', email: 'البريد الإلكتروني', city: 'المدينة', address: 'العنوان', academicYear: 'السنة الدراسية' },
      types: [
        { value: 'preschool', label: 'التعليم الأولي' },
        { value: 'primary', label: 'الابتدائي' },
        { value: 'lower-secondary', label: 'الثانوي الإعدادي' },
        { value: 'upper-secondary', label: 'الثانوي التأهيلي' },
        { value: 'multi-cycle', label: 'مؤسسة متعددة الأسلاك' },
      ],
      regions: [
        { value: 'tanger-tetouan-al-hoceima', label: 'طنجة - تطوان - الحسيمة' },
        { value: 'oriental', label: 'الشرق' },
        { value: 'fes-meknes', label: 'فاس - مكناس' },
        { value: 'rabat-sale-kenitra', label: 'الرباط - سلا - القنيطرة' },
        { value: 'beni-mellal-khenifra', label: 'بني ملال - خنيفرة' },
        { value: 'casablanca-settat', label: 'الدار البيضاء - سطات' },
        { value: 'marrakech-safi', label: 'مراكش - آسفي' },
        { value: 'draa-tafilalet', label: 'درعة - تافيلالت' },
        { value: 'souss-massa', label: 'سوس - ماسة' },
        { value: 'guelmim-oued-noun', label: 'كلميم - واد نون' },
        { value: 'laayoune-sakia-el-hamra', label: 'العيون - الساقية الحمراء' },
        { value: 'dakhla-oued-ed-dahab', label: 'الداخلة - وادي الذهب' },
      ],
      save: 'حفظ التغييرات',
      saved: 'تم حفظ التغييرات بنجاح',
    },
    structure: {
      tabs: { cycles: 'الأسلاك', levels: 'المستويات', classes: 'الأقسام', subjects: 'المواد الدراسية' },
      descriptions: {
        cycles: 'تنظيم مراحل التعليم المعتمدة بالمؤسسة.',
        levels: 'المستويات المرتبطة بكل سلك ومسار.',
        classes: 'الأقسام والمعامل المفعلة للسنة الجارية.',
        subjects: 'المواد الدراسية ورموزها المعتمدة لإسناد الأساتذة.',
      },
      add: 'إضافة',
      edit: 'تعديل',
      delete: 'حذف',
      saveEdit: 'حفظ التعديل',
      cancel: 'إلغاء',
      deleteConfirm: 'واش متأكد من حذف هذا العنصر؟',
      feedback: {
        cycleHasLevels: 'لا يمكن حذف هذا السلك لأنه مرتبط بمستويات. أعد ربط المستويات أو احذفها أولاً.',
        levelHasClasses: 'لا يمكن حذف هذا المستوى لأنه مرتبط بأقسام. أعد ربط الأقسام أو احذفها أولاً.',
        saveError: 'تعذر حفظ القسم في إعدادات هذا الجهاز. تحقق من التخزين وحاول مجدداً.',
      },
      cycleName: 'السلك',
      cycleCode: 'الرمز',
      cycleDesc: 'الوصف المختصر',
      selectCycle: 'اختر السلك',
      selectLevel: 'اختر المستوى',
      noLevels: 'لا توجد مستويات مرتبطة بهذا السلك',
      noClasses: 'لا توجد أقسام مرتبطة بهذا المستوى',
      levelNameAr: 'اسم المستوى بالعربية',
      levelNameFr: 'اسم المستوى بالفرنسية',
      levelCycle: 'السلك',
      levelCode: 'الرمز',
      className: 'اسم القسم',
      classLevel: 'المستوى',
      classCapacity: 'السعة',
      subjectName: 'المادة الدراسية',
      subjectCode: 'الرمز',
      cycleColumns: ['السلك', 'الرمز', 'الوصف', 'الإجراءات'],
      levelColumns: ['بالعربية', 'بالفرنسية', 'السلك', 'الرمز', 'الإجراءات'],
      classColumns: ['القسم', 'السلك', 'المستوى', 'السعة', 'الإجراءات'],
      subjectColumns: ['المادة', 'الرمز', 'الإجراءات'],
      cycles: [
        { name: 'التعليم الأولي', code: 'PRES', desc: 'مرحلة التعليم الأولي' },
        { name: 'الابتدائي', code: 'PRIM', desc: 'تعليم المستوى الابتدائي' },
        { name: 'الإعدادي', code: 'COLL', desc: 'السلك الإعدادي' },
        { name: 'الثانوي التأهيلي', code: 'LYCE', desc: 'السلك الثانوي التأهيلي' },
      ],
      levels: [
        { name: 'المستوى الأول للتعليم الأولي', nameAr: 'المستوى الأول للتعليم الأولي', nameFr: 'Première année préscolaire', cycle: 'التعليم الأولي', code: 'MG1' },
        { name: 'الأول ابتدائي', nameAr: 'الأول ابتدائي', nameFr: 'Première année primaire', cycle: 'الابتدائي', code: 'CP' },
        { name: 'الثاني ابتدائي', nameAr: 'الثاني ابتدائي', nameFr: 'Deuxième année primaire', cycle: 'الابتدائي', code: 'CE1' },
        { name: 'الثالث ابتدائي', nameAr: 'الثالث ابتدائي', nameFr: 'Troisième année primaire', cycle: 'الابتدائي', code: 'CE2' },
        { name: 'الرابع ابتدائي', nameAr: 'الرابع ابتدائي', nameFr: 'Quatrième année primaire', cycle: 'الابتدائي', code: 'CM1' },
        { name: 'الخامس ابتدائي', nameAr: 'الخامس ابتدائي', nameFr: 'Cinquième année primaire', cycle: 'الابتدائي', code: 'CM2' },
        { name: 'السادس ابتدائي', nameAr: 'السادس ابتدائي', nameFr: 'Sixième année primaire', cycle: 'الابتدائي', code: '6AP' },
        { name: 'السنة الأولى إعدادي', nameAr: 'السنة الأولى إعدادي', nameFr: '1re année du collège', cycle: 'الإعدادي', code: '1AC' },
        { name: 'السنة الثانية باكالوريا', nameAr: 'السنة الثانية باكالوريا', nameFr: 'Terminale', cycle: 'الثانوي التأهيلي', code: '2BAC' },
      ],
      classes: [
        { name: 'MG1-1', level: 'المستوى الأول للتعليم الأولي', capacity: 22 },
        { name: 'CP-1', level: 'الأول ابتدائي', capacity: 28 },
        { name: 'CP-2', level: 'الأول ابتدائي', capacity: 28 },
        { name: 'CE1-1', level: 'الثاني ابتدائي', capacity: 28 },
        { name: 'CE1-2', level: 'الثاني ابتدائي', capacity: 28 },
        { name: 'CE2-1', level: 'الثالث ابتدائي', capacity: 28 },
        { name: 'CE2-2', level: 'الثالث ابتدائي', capacity: 28 },
        { name: 'CM1-1', level: 'الرابع ابتدائي', capacity: 28 },
        { name: 'CM1-2', level: 'الرابع ابتدائي', capacity: 28 },
        { name: 'CM2-1', level: 'الخامس ابتدائي', capacity: 28 },
        { name: 'CM2-2', level: 'الخامس ابتدائي', capacity: 28 },
        { name: '6AP-1', level: 'السادس ابتدائي', capacity: 28 },
        { name: '6AP-2', level: 'السادس ابتدائي', capacity: 28 },
        { name: 'الإعدادي الأول أ', level: 'السنة الأولى إعدادي', capacity: 30 },
        { name: 'بكالوريا علوم أ', level: 'السنة الثانية باكالوريا', capacity: 32 },
      ],
    },
  },
  fr: {
    title: 'Paramètres',
    subtitle: 'Gérer les informations de l’établissement et la structure pédagogique',
    tabs: { institution: 'Informations de l’établissement', structure: 'Structure pédagogique', timetable: 'Jours et horaires', pricing: 'Tarifs par niveau', services: 'Services', documents: 'Documents d’inscription', appearance: 'Préférences d’affichage' },
    pricing: {
      title: 'Tarifs par niveau',
      subtitle: 'Définissez le tarif mensuel par niveau. Les frais annuels sont payés une fois pour 10 mois (de septembre à juin).',
      amount: 'Frais mensuels',
      annual: 'Frais annuels (10 mois)',
      registration: 'Frais d’inscription uniques (une fois par an)',
      registrationHint: 'Montant identique pour tous les élèves, quel que soit leur niveau.',
      currency: 'Dirham marocain (MAD)',
      empty: 'Ajoutez des niveaux dans la structure pédagogique pour saisir leurs tarifs.',
      save: 'Enregistrer les tarifs',
      saved: 'Tarifs enregistrés avec succès',
      saveError: 'Impossible d’enregistrer les tarifs. Vérifiez le stockage et réessayez.',
      invalid: 'Veuillez saisir un montant valide et positif ou nul.',
    },
    services: {
      title: 'Services de l’établissement',
      subtitle: 'Activez les services proposés par votre établissement, puis saisissez le tarif de chaque service activé.',
      amount: 'Tarif',
      services: {
        transport: 'Transport scolaire (tarif mensuel)',
        canteen: 'Cantine scolaire',
        afterSchoolCare: 'Garde pédagogique',
        extracurricular: 'Activités parascolaires',
        clubs: 'Clubs et ateliers',
        healthSupport: 'Santé et bien-être',
        library: 'Bibliothèque',
      },
      save: 'Enregistrer les services',
      saved: 'Paramètres des services enregistrés',
      saveError: 'Impossible d’enregistrer les services. Vérifiez le stockage et réessayez.',
      invalid: 'Veuillez saisir un montant valide et positif ou nul.',
      currency: 'Dirham marocain (MAD)',
    },
    timetable: {
      title: 'Jours et séances',
      subtitle: 'Choisissez les jours ouvrés, le nombre de séances et les heures de début et de fin.',
      daysTitle: 'Jours ouvrés',
      periodCount: 'Séances par jour',
      period: 'Séance',
      start: 'Début',
      end: 'Fin',
      periodHint: 'Les horaires de chaque séance peuvent être modifiés.',
      save: 'Enregistrer les paramètres',
      saved: 'Paramètres de l’emploi du temps enregistrés.',
      saveError: 'Impossible d’enregistrer les paramètres de l’emploi du temps.',
    },
    documents: {
      title: 'Documents d’inscription',
      subtitle: 'Définissez les documents requis par niveau et type d’inscription. Le certificat de départ est requis par défaut pour les nouvelles inscriptions et reste modifiable.',
      newRegistration: 'Nouvelle inscription',
      renewal: 'Réinscription',
      level: 'Niveau',
      selectLevel: 'Choisir un niveau',
      nameAr: 'Nom du document en arabe',
      nameFr: 'Nom du document en français',
      add: 'Ajouter un document',
      remove: 'Supprimer',
      save: 'Enregistrer les documents requis',
      saved: 'Documents d’inscription enregistrés.',
      saveError: 'Impossible d’enregistrer les documents d’inscription.',
      empty: 'Aucun document requis pour cette sélection.',
      emptyLevels: 'Ajoutez d’abord des niveaux dans la structure pédagogique.',
    },
    appearance: {
      title: 'Préférences d’affichage',
      subtitle: 'Choisissez le thème et la couleur accentuée',
      modeTitle: 'Mode',
      light: 'Clair',
      dark: 'Sombre',
      paletteTitle: 'Palettes',
      palettes: { violet: 'Violet', blue: 'Bleu', teal: 'Turquoise' },
      systemIdentity: 'Identité du système',
      systemIdentityHint: 'L’identité du produit est fixe et distincte de celle de l’établissement.',
      systemName: 'Nom complet',
      systemProduct: 'Description du produit',
      systemTagline: 'Signature',
    },
    institution: {
      identity: 'Identité de l’établissement',
      identityHint: 'Nom et marque officielle',
      uploadLogo: 'Ajouter un logo',
      replaceLogo: 'Changer le logo',
      removeLogo: 'Supprimer le logo',
      logoInvalid: 'Choisissez une image PNG, JPEG ou WebP.',
      logoTooLarge: 'Le logo ne doit pas dépasser 2 Mo.',
      logoReadError: 'Impossible de lire l’image. Essayez un autre fichier.',
      logoStorageError: 'Impossible d’enregistrer le logo sur cet appareil.',
      logoSaved: 'Logo enregistré.',
      details: 'Informations générales',
      detailsHint: 'Choisissez d’abord la région et la direction, puis complétez les informations.',
      groups: { location: 'Localisation administrative', identity: 'Informations de l’établissement', administration: 'Responsables', contact: 'Coordonnées' },
      selectRegion: 'Choisir une région',
      selectDirectorate: 'Choisir une direction provinciale',
      otherDirectorate: 'Autre',
      customDirectorate: 'Nom de la direction',
      year: 'Année scolaire',
      yearHint: 'Période utilisée pour les rapports et présences',
      fields: { nameAr: 'Nom de l’établissement en arabe', nameFr: 'Nom de l’établissement en français', type: 'Type d’établissement', identifier: 'Identifiant', founder: 'Nom du fondateur', director: 'Nom du directeur', region: 'Région', directorate: 'Direction provinciale', phone: 'Téléphone', email: 'Adresse e-mail', city: 'Ville', address: 'Adresse', academicYear: 'Année scolaire' },
      types: [
        { value: 'preschool', label: 'Préscolaire' },
        { value: 'primary', label: 'Primaire' },
        { value: 'lower-secondary', label: 'Secondaire collégial' },
        { value: 'upper-secondary', label: 'Secondaire qualifiant' },
        { value: 'multi-cycle', label: 'Établissement multi-cycles' },
      ],
      regions: [
        { value: 'tanger-tetouan-al-hoceima', label: 'Tanger-Tétouan-Al Hoceïma' },
        { value: 'oriental', label: 'L’Oriental' },
        { value: 'fes-meknes', label: 'Fès-Meknès' },
        { value: 'rabat-sale-kenitra', label: 'Rabat-Salé-Kénitra' },
        { value: 'beni-mellal-khenifra', label: 'Béni Mellal-Khénifra' },
        { value: 'casablanca-settat', label: 'Casablanca-Settat' },
        { value: 'marrakech-safi', label: 'Marrakech-Safi' },
        { value: 'draa-tafilalet', label: 'Drâa-Tafilalet' },
        { value: 'souss-massa', label: 'Souss-Massa' },
        { value: 'guelmim-oued-noun', label: 'Guelmim-Oued Noun' },
        { value: 'laayoune-sakia-el-hamra', label: 'Laâyoune-Sakia El Hamra' },
        { value: 'dakhla-oued-ed-dahab', label: 'Dakhla-Oued Ed-Dahab' },
      ],
      save: 'Enregistrer les modifications',
      saved: 'Modifications enregistrées avec succès',
    },
    structure: {
      tabs: { cycles: 'Cycles', levels: 'Niveaux', classes: 'Classes', subjects: 'Matières' },
      descriptions: {
        cycles: 'Organiser les cycles d’enseignement de l’établissement.',
        levels: 'Niveaux associés à chaque cycle ou filière.',
        classes: 'Classes et groupes actifs pour l’année en cours.',
        subjects: 'Matières scolaires et leurs codes pour l’affectation des enseignants.',
      },
      add: 'Ajouter',
      edit: 'Modifier',
      delete: 'Supprimer',
      saveEdit: 'Enregistrer',
      cancel: 'Annuler',
      deleteConfirm: 'Confirmer la suppression de cet élément ?',
      feedback: {
        cycleHasLevels: 'Ce cycle est lié à des niveaux. Réaffectez-les ou supprimez-les avant de supprimer le cycle.',
        levelHasClasses: 'Ce niveau est lié à des classes. Réaffectez-les ou supprimez-les avant de supprimer le niveau.',
        saveError: 'Impossible d’enregistrer la classe sur cet appareil. Vérifiez le stockage et réessayez.',
      },
      cycleName: 'Cycle',
      cycleCode: 'Code',
      cycleDesc: 'Description courte',
      selectCycle: 'Choisir un cycle',
      selectLevel: 'Choisir un niveau',
      noLevels: 'Aucun niveau associé à ce cycle',
      noClasses: 'Aucune classe associée à ce niveau',
      levelNameAr: 'Nom du niveau en arabe',
      levelNameFr: 'Nom du niveau en français',
      levelCycle: 'Cycle',
      levelCode: 'Code',
      className: 'Nom de la classe',
      classLevel: 'Niveau',
      classCapacity: 'Capacité',
      subjectName: 'Matière',
      subjectCode: 'Code',
      cycleColumns: ['Cycle', 'Code', 'Description', 'Actions'],
      levelColumns: ['Arabe', 'Français', 'Cycle', 'Code', 'Actions'],
      classColumns: ['Classe', 'Cycle', 'Niveau', 'Capacité', 'Actions'],
      subjectColumns: ['Matière', 'Code', 'Actions'],
      cycles: [
        { name: 'Préscolaire', code: 'PRES', desc: 'Éducation préscolaire' },
        { name: 'Primaire', code: 'PRIM', desc: 'Cycle primaire' },
        { name: 'Collège', code: 'COLL', desc: 'Cycle secondaire collégial' },
        { name: 'Lycée', code: 'LYCE', desc: 'Cycle secondaire qualifiant' },
      ],
      levels: [
        { name: 'Première année préscolaire', nameAr: 'المستوى الأول للتعليم الأولي', nameFr: 'Première année préscolaire', cycle: 'Préscolaire', code: 'MG1' },
        { name: 'Première année primaire', nameAr: 'الأول ابتدائي', nameFr: 'Première année primaire', cycle: 'Primaire', code: 'CP' },
        { name: 'Deuxième année primaire', nameAr: 'الثاني ابتدائي', nameFr: 'Deuxième année primaire', cycle: 'Primaire', code: 'CE1' },
        { name: 'Troisième année primaire', nameAr: 'الثالث ابتدائي', nameFr: 'Troisième année primaire', cycle: 'Primaire', code: 'CE2' },
        { name: 'Quatrième année primaire', nameAr: 'الرابع ابتدائي', nameFr: 'Quatrième année primaire', cycle: 'Primaire', code: 'CM1' },
        { name: 'Cinquième année primaire', nameAr: 'الخامس ابتدائي', nameFr: 'Cinquième année primaire', cycle: 'Primaire', code: 'CM2' },
        { name: 'Sixième année primaire', nameAr: 'السادس ابتدائي', nameFr: 'Sixième année primaire', cycle: 'Primaire', code: '6AP' },
        { name: '1re année du collège', nameAr: 'السنة الأولى إعدادي', nameFr: '1re année du collège', cycle: 'Collège', code: '1AC' },
        { name: 'Terminale', nameAr: 'السنة الثانية باكالوريا', nameFr: 'Terminale', cycle: 'Lycée', code: '2BAC' },
      ],
      classes: [
        { name: 'MG1-1', level: 'Première année préscolaire', capacity: 22 },
        { name: 'CP-1', level: 'Première année primaire', capacity: 28 },
        { name: 'CP-2', level: 'Première année primaire', capacity: 28 },
        { name: 'CE1-1', level: 'Deuxième année primaire', capacity: 28 },
        { name: 'CE1-2', level: 'Deuxième année primaire', capacity: 28 },
        { name: 'CE2-1', level: 'Troisième année primaire', capacity: 28 },
        { name: 'CE2-2', level: 'Troisième année primaire', capacity: 28 },
        { name: 'CM1-1', level: 'Quatrième année primaire', capacity: 28 },
        { name: 'CM1-2', level: 'Quatrième année primaire', capacity: 28 },
        { name: 'CM2-1', level: 'Cinquième année primaire', capacity: 28 },
        { name: 'CM2-2', level: 'Cinquième année primaire', capacity: 28 },
        { name: '6AP-1', level: 'Sixième année primaire', capacity: 28 },
        { name: '6AP-2', level: 'Sixième année primaire', capacity: 28 },
        { name: '1AC A', level: '1re année du collège', capacity: 30 },
        { name: '2BAC Sciences A', level: 'Terminale', capacity: 32 },
      ],
    },
  },
}

export default function Settings({ locale, isAr, userRole = 'director', themeMode, setThemeMode, themePalette, setThemePalette, institutionLogo, setInstitutionLogo, setInstitutionNames, settingsLoadError }) {
  const st = settingsCopy[locale]
  const isSecretary = userRole === 'secretary'
  const [primaryTab, setPrimaryTab] = useState('institution')
  const [structureTab, setStructureTab] = useState('cycles')
  const [settingsReady, setSettingsReady] = useState(false)
  const [persistenceError, setPersistenceError] = useState('')
  const [levelPrices, setLevelPrices] = useState(readLevelPrices)
  const [expandedPricingCycles, setExpandedPricingCycles] = useState({})
  const [pricingFeedback, setPricingFeedback] = useState('')
  const [schoolServices, setSchoolServices] = useState(readSchoolServices)
  const [servicesFeedback, setServicesFeedback] = useState('')
  const [documentRequirements, setDocumentRequirements] = useState([])
  const [documentsLevelId, setDocumentsLevelId] = useState('')
  const [documentsRegistrationType, setDocumentsRegistrationType] = useState('new')
  const [documentsFeedback, setDocumentsFeedback] = useState('')
  const [documentsSaving, setDocumentsSaving] = useState(false)
  const [timetableSchedule, setTimetableSchedule] = useState(DEFAULT_TIMETABLE_SCHEDULE)
  const [timetableFeedback, setTimetableFeedback] = useState('')
  const [timetableSaving, setTimetableSaving] = useState(false)
  const [logoFeedback, setLogoFeedback] = useState('')
  const [institution, setInstitution] = useState({
    nameAr: 'المؤسسة التعليمية',
    nameFr: 'Établissement scolaire',
    type: 'multi-cycle',
    identifier: 'MRK-024-2026',
    founder: '',
    director: '',
    region: '',
    directorate: '',
    customDirectorate: '',
    phone: '+212 5 22 45 18 20',
    email: 'contact@school.ma',
    city: isAr ? 'الدار البيضاء' : 'Casablanca',
    address: isAr ? '18 شارع المسيرة، الدار البيضاء' : '18, boulevard Massira, Casablanca',
    academicYear: '2026–2027',
  })
  const [saved, setSaved] = useState(false)
  const [cycles, setCycles] = useState(st.structure.cycles)
  const [levels, setLevels] = useState(st.structure.levels)
  const [classes, setClasses] = useState(() => initializeClasses(st.structure))
  const [subjects, setSubjects] = useState([])
  const [addOpen, setAddOpen] = useState(false)
  const [draft, setDraft] = useState({})
  const [editingIndex, setEditingIndex] = useState(null)
  const [structureFeedback, setStructureFeedback] = useState('')
  const [expandedClassCycles, setExpandedClassCycles] = useState({})
  const [expandedClassLevels, setExpandedClassLevels] = useState({})

  const applySnapshot = useCallback((snapshot) => {
    setInstitution(snapshot.institution)
    setInstitutionNames({
      ar: snapshot.institution.nameAr,
      fr: snapshot.institution.nameFr,
    })
    setCycles(snapshot.cycles)
    setLevels(snapshot.levels)
    setClasses(snapshot.classes)
    setSubjects(snapshot.subjects || [])
    setLevelPrices(snapshot.pricing)
    setSchoolServices(snapshot.services)
    setDocumentRequirements(snapshot.documentRequirements || [])
    setTimetableSchedule(snapshot.timetableSchedule || DEFAULT_TIMETABLE_SCHEDULE)
    setInstitutionLogo(snapshot.institutionLogo)
    setThemeMode(snapshot.preferences.themeMode)
    setThemePalette(snapshot.preferences.themePalette)
  }, [setInstitutionLogo, setInstitutionNames, setThemeMode, setThemePalette])

  useEffect(() => {
    let active = true
    const loadSettings = async () => {
      try {
        let snapshot = await fetchSettings(locale)
        snapshot = await migrateLegacySettingsIfNeeded(snapshot, locale)
        const mergedClasses = initializeClasses({
          cycles: snapshot.cycles,
          levels: snapshot.levels,
          classes: snapshot.classes,
        })
        if (!active) return
        applySnapshot(snapshot)
        setSettingsReady(true)
        setPersistenceError('')
        if (mergedClasses.length > snapshot.classes.length) {
          try {
            const result = await updateStructure({
              cycles: snapshot.cycles,
              levels: snapshot.levels,
              classes: mergedClasses,
            }, locale)
            if (active) applySnapshot(result.settings)
          } catch (error) {
            if (active) setPersistenceError(error.message)
          }
        }
      } catch (error) {
        if (!active) return
        setPersistenceError(error.message)
      }
    }
    loadSettings()
    return () => { active = false }
  }, [applySnapshot, locale])

  const updateInstitution = (field, value) => {
    setInstitution((current) => ({ ...current, [field]: value }))
    setSaved(false)
  }
  const updateRegion = (region) => {
    setInstitution((current) => ({ ...current, region, directorate: '', customDirectorate: '' }))
    setSaved(false)
  }
  const updateDirectorate = (directorate) => {
    setInstitution((current) => ({ ...current, directorate, customDirectorate: directorate === 'other' ? current.customDirectorate : '' }))
    setSaved(false)
  }
  const saveInstitution = async (event) => {
    event.preventDefault()
    try {
      const result = await updateInstitutionSettings(institution, locale)
      applySnapshot(result.settings)
      setSaved(true)
      setPersistenceError('')
    } catch (error) {
      setSaved(false)
      setPersistenceError(error.message)
    }
  }
  const updateInstitutionLogo = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setLogoFeedback('logoInvalid')
      event.target.value = ''
      return
    }
    if (file.size > MAX_LOGO_SIZE_BYTES) {
      setLogoFeedback('logoTooLarge')
      event.target.value = ''
      return
    }

    const reader = new FileReader()
    reader.onerror = () => setLogoFeedback('logoReadError')
    reader.onload = async () => {
      if (typeof reader.result !== 'string') {
        setLogoFeedback('logoReadError')
        return
      }
      try {
        const result = await persistInstitutionLogo(reader.result, locale)
        applySnapshot(result.settings)
        setLogoFeedback('logoSaved')
        setPersistenceError('')
      } catch (error) {
        setLogoFeedback('logoStorageError')
        setPersistenceError(error.message)
      }
    }
    reader.readAsDataURL(file)
  }
  const removeInstitutionLogo = async () => {
    try {
      const result = await persistInstitutionLogo(null, locale)
      applySnapshot(result.settings)
      setLogoFeedback('')
      setPersistenceError('')
    } catch (error) {
      setLogoFeedback('logoStorageError')
      setPersistenceError(error.message)
    }
  }
  const saveLevelPrices = async (event) => {
    event.preventDefault()
    const registrationFee = levelPrices[REGISTRATION_PRICE_KEY]?.trim() || ''
    if (registrationFee && (!Number.isFinite(Number(registrationFee)) || Number(registrationFee) < 0)) {
      setPricingFeedback('invalid')
      return
    }
    const nextPrices = registrationFee ? { [REGISTRATION_PRICE_KEY]: registrationFee } : {}

    for (const level of levels) {
      const cycle = cycles.find((item) => item.name === level.cycle)
      if (!cycle?.code || !level.code) continue

      const amount = levelPrices[getLevelPriceKey(cycle.code, level.code)]?.trim() || ''
      if (!amount) continue
      if (!Number.isFinite(Number(amount)) || Number(amount) < 0) {
        setPricingFeedback('invalid')
        return
      }

      nextPrices[getLevelPriceKey(cycle.code, level.code)] = amount
    }

    try {
      const result = await updatePricing(nextPrices, locale)
      applySnapshot(result.settings)
      setPricingFeedback('saved')
      setPersistenceError('')
    } catch (error) {
      setPricingFeedback('saveError')
      setPersistenceError(error.message)
    }
  }
  const saveSchoolServices = async (event) => {
    event.preventDefault()
    const nextServices = {}

    for (const key of SCHOOL_SERVICE_KEYS) {
      const service = schoolServices[key] || { enabled: false, amount: '' }
      const amount = service.amount.trim()
      if (service.enabled && (!amount || !Number.isFinite(Number(amount)) || Number(amount) < 0)) {
        setServicesFeedback('invalid')
        return
      }
      nextServices[key] = { enabled: service.enabled, amount }
    }

    try {
      const result = await updateServices(nextServices, locale)
      applySnapshot(result.settings)
      setServicesFeedback('saved')
      setPersistenceError('')
    } catch (error) {
      setServicesFeedback('saveError')
      setPersistenceError(error.message)
    }
  }
  const saveTimetableSchedule = async (event) => {
    event.preventDefault()
    setTimetableSaving(true)
    setTimetableFeedback('')
    try {
      const result = await updatePreferences({ timetableSchedule }, locale)
      applySnapshot(result.settings)
      setTimetableFeedback('saved')
      setPersistenceError('')
    } catch (error) {
      setTimetableFeedback('saveError')
      setPersistenceError(error.message)
    } finally {
      setTimetableSaving(false)
    }
  }
  const activeDocumentLevelId = levels.some((level) => level.id === documentsLevelId)
    ? documentsLevelId
    : levels[0]?.id || ''
  const visibleDocumentRequirements = documentRequirements.filter((requirement) => (
    requirement.levelId === activeDocumentLevelId && requirement.registrationType === documentsRegistrationType
  ))
  const addDocumentRequirement = () => {
    if (!activeDocumentLevelId) return
    setDocumentRequirements((current) => [...current, {
      id: '',
      draftKey: `draft-${Date.now()}-${current.length}`,
      levelId: activeDocumentLevelId,
      registrationType: documentsRegistrationType,
      nameAr: '',
      nameFr: '',
      sortOrder: visibleDocumentRequirements.length,
    }])
    setDocumentsFeedback('')
  }
  const saveDocumentRequirements = async (event) => {
    event.preventDefault()
    if (documentRequirements.some((requirement) => !requirement.nameAr?.trim() || !requirement.nameFr?.trim())) {
      setDocumentsFeedback('saveError')
      return
    }
    setDocumentsSaving(true)
    try {
      const payload = documentRequirements.map(({ id, levelId, registrationType, nameAr, nameFr, sortOrder }) => ({
        id,
        levelId,
        registrationType,
        nameAr: nameAr.trim(),
        nameFr: nameFr.trim(),
        sortOrder,
      }))
      const result = await updateDocumentRequirements(payload, locale)
      applySnapshot(result.settings)
      setDocumentsFeedback('saved')
      setPersistenceError('')
    } catch (error) {
      setDocumentsFeedback('saveError')
      setPersistenceError(error.message)
    } finally {
      setDocumentsSaving(false)
    }
  }
  const persistSubjects = async (nextSubjects) => {
    try {
      const result = await updateSubjects(nextSubjects, locale)
      applySnapshot(result.settings)
      setPersistenceError('')
      setStructureFeedback('')
      return true
    } catch (error) {
      setPersistenceError(error.message)
      setStructureFeedback('saveError')
      return false
    }
  }
  const persistStructure = async (nextCycles, nextLevels, nextClasses, nextSubjects = subjects) => {
    try {
      const result = await updateStructure({
        cycles: nextCycles,
        levels: nextLevels,
        classes: nextClasses,
        subjects: nextSubjects,
      }, locale)
      applySnapshot(result.settings)
      setPersistenceError('')
      setStructureFeedback('')
      return true
    } catch (error) {
      setPersistenceError(error.message)
      setStructureFeedback('saveError')
      return false
    }
  }
  const openAdd = () => {
    setDraft(
      structureTab === 'cycles'
        ? { name: '', code: '', desc: '' }
        : structureTab === 'levels'
          ? { name: '', nameAr: '', nameFr: '', cycle: '', code: '' }
          : structureTab === 'subjects'
            ? { name: '', code: '' }
            : { name: '', cycle: '', level: '', capacity: '' },
    )
    setEditingIndex(null)
    setStructureFeedback('')
    setAddOpen(true)
  }
  const openEdit = (index, row) => {
    const nextDraft = { ...row, capacity: row.capacity === undefined ? '' : String(row.capacity) }
    if (structureTab === 'levels') {
      nextDraft.nameAr = row.nameAr || (isAr ? row.name : '')
      nextDraft.nameFr = row.nameFr || (isAr ? '' : row.name)
    }
    setDraft(nextDraft)
    setEditingIndex(index)
    setStructureFeedback('')
    setAddOpen(true)
  }
  const submitRecord = async (event) => {
    event.preventDefault()
    if (structureTab !== 'levels' && !draft.name?.trim()) return
    if (structureTab === 'levels' && (!draft.nameAr?.trim() || !draft.nameFr?.trim())) return

    let nextCycles = cycles
    let nextLevels = levels
    let nextClasses = classes
    let nextSubjects = subjects
    if (structureTab === 'cycles') {
      const previous = editingIndex === null ? null : cycles[editingIndex]
      const name = draft.name.trim()
      const description = draft.desc.trim()
      const record = {
        ...previous,
        name,
        nameAr: isAr ? name : previous?.nameAr || name,
        nameFr: isAr ? previous?.nameFr || name : name,
        code: draft.code.trim().toUpperCase(),
        desc: description,
        descAr: isAr ? description : previous?.descAr || description,
        descFr: isAr ? previous?.descFr || description : description,
      }
      nextCycles = editingIndex === null ? [...cycles, record] : cycles.map((row, index) => index === editingIndex ? record : row)
      if (previous && previous.code !== record.code) {
        nextLevels = levels.map((row) => row.cycleCode === previous.code ? { ...row, cycleCode: record.code } : row)
        nextClasses = classes.map((row) => row.cycleCode === previous.code ? { ...row, cycleCode: record.code } : row)
      }
    } else if (structureTab === 'levels') {
      if (!cycles.some((cycle) => cycle.name === draft.cycle)) return
      const nameAr = draft.nameAr.trim()
      const nameFr = draft.nameFr.trim()
      const previous = editingIndex === null ? null : levels[editingIndex]
      const selectedCycle = cycles.find((cycle) => cycle.name === draft.cycle)
      const record = {
        ...previous,
        name: isAr ? nameAr : nameFr,
        nameAr,
        nameFr,
        cycle: draft.cycle,
        cycleCode: selectedCycle.code,
        code: draft.code.trim().toUpperCase(),
      }
      nextLevels = editingIndex === null ? [...levels, record] : levels.map((row, index) => index === editingIndex ? record : row)
      if (previous && (previous.code !== record.code || previous.cycleCode !== record.cycleCode)) {
        nextClasses = classes.map((row) => row.levelCode === previous.code
          ? { ...row, levelCode: record.code, cycleCode: record.cycleCode }
          : row)
      }
    } else if (structureTab === 'subjects') {
      const previous = editingIndex === null ? null : subjects[editingIndex]
      const name = draft.name.trim()
      const record = {
        ...previous,
        name,
        nameAr: isAr ? name : previous?.nameAr || name,
        nameFr: isAr ? previous?.nameFr || name : name,
        code: (draft.code || '').trim().toUpperCase(),
      }
      if (!record.code) return
      if (subjects.some((row, i) => i !== editingIndex && String(row.code || '').toUpperCase() === record.code)) {
        setPersistenceError(isAr ? `الرمز ${record.code} مستعمل مسبقاً في مادة أخرى، اختر رمزاً مختلفاً.` : `Le code ${record.code} existe déjà.`)
        setStructureFeedback('saveError')
        return
      }
      nextSubjects = editingIndex === null ? [...subjects, record] : subjects.map((row, index) => index === editingIndex ? record : row)
    } else {
      const selectedLevel = levels.find((level) => level.name === draft.level && level.cycle === draft.cycle)
      if (!selectedLevel) return
      const previous = editingIndex === null ? null : classes[editingIndex]
      const name = draft.name.trim()
      const record = {
        ...previous,
        name,
        nameAr: isAr ? name : previous?.nameAr || name,
        nameFr: isAr ? previous?.nameFr || name : name,
        cycle: draft.cycle,
        cycleCode: cycles.find((cycle) => cycle.name === draft.cycle)?.code,
        level: selectedLevel.name,
        levelCode: selectedLevel.code,
        capacity: Number(draft.capacity) || 30,
      }
      nextClasses = editingIndex === null ? [...classes, record] : classes.map((row, index) => index === editingIndex ? record : row)
    }

    if (!settingsReady) return
    const ok = structureTab === 'subjects'
      ? await persistSubjects(nextSubjects)
      : await persistStructure(nextCycles, nextLevels, nextClasses, nextSubjects)
    if (!ok) return
    if (structureTab === 'classes' && editingIndex !== null) {
      const previous = classes[editingIndex]
      const record = nextClasses[editingIndex]
      try {
        const isImported = readImportedSections().some((section) => (
          normalizeSectionName(section.name) === normalizeSectionName(previous.name)
        ))
        if (isImported) {
          updateImportedSection(previous.name, {
            name: record.name,
            cycleCode: record.cycleCode || '',
            levelCode: record.levelCode || '',
            capacity: record.capacity,
          })
        }
      } catch (error) {
        setPersistenceError(error.message)
      }
    }
    setAddOpen(false)
    setEditingIndex(null)
    setStructureFeedback('')
  }
  const deleteRecord = async (index) => {
    const record = structureTab === 'cycles'
      ? cycles[index]
      : structureTab === 'levels'
        ? levels[index]
        : structureTab === 'subjects'
          ? subjects[index]
          : classes[index]
    if (structureTab === 'cycles' && levels.some((level) => level.cycle === record.name)) {
      setStructureFeedback('cycleHasLevels')
      return
    }
    if (structureTab === 'levels' && classes.some((schoolClass) => schoolClass.level === record.name && schoolClass.cycle === record.cycle)) {
      setStructureFeedback('levelHasClasses')
      return
    }
    if (!window.confirm(st.structure.deleteConfirm)) return

    if (!settingsReady) return
    const nextCycles = structureTab === 'cycles' ? cycles.filter((_, rowIndex) => rowIndex !== index) : cycles
    const nextLevels = structureTab === 'levels' ? levels.filter((_, rowIndex) => rowIndex !== index) : levels
    const nextClasses = structureTab === 'classes' ? classes.filter((_, rowIndex) => rowIndex !== index) : classes
    const nextSubjects = structureTab === 'subjects' ? subjects.filter((_, rowIndex) => rowIndex !== index) : subjects
    const ok = structureTab === 'subjects'
      ? await persistSubjects(nextSubjects)
      : await persistStructure(nextCycles, nextLevels, nextClasses, nextSubjects)
    if (!ok) return
    if (structureTab === 'classes') {
      try {
        removeImportedSection(record.name)
      } catch (error) {
        setPersistenceError(error.message)
      }
    }
    setAddOpen(false)
    setEditingIndex(null)
    setStructureFeedback('')
  }
  const draftLevels = levels.filter((level) => level.cycle === draft.cycle)
  const directorateOptions = moroccoDirectorates[institution.region] || []
  const institutionFieldGroups = [
    [st.institution.groups.location, [
      ['region', st.institution.fields.region],
      ['directorate', st.institution.fields.directorate],
      ...(institution.directorate === 'other' ? [['customDirectorate', st.institution.customDirectorate]] : []),
    ]],
    [st.institution.groups.identity, [['nameAr', st.institution.fields.nameAr], ['nameFr', st.institution.fields.nameFr], ['type', st.institution.fields.type], ['identifier', st.institution.fields.identifier]]],
    [st.institution.groups.administration, [['founder', st.institution.fields.founder], ['director', st.institution.fields.director]]],
    [st.institution.groups.contact, [['phone', st.institution.fields.phone], ['email', st.institution.fields.email], ['city', st.institution.fields.city], ['address', st.institution.fields.address]]],
  ]

  return (
    <div className="settings-page">
      <section className="settings-heading"><div><p className="eyebrow">{st.subtitle}</p><h1>{st.title}</h1></div></section>
      {!settingsReady && <p className="structure-feedback" role="status">{isAr ? 'جار تحميل إعدادات المؤسسة...' : 'Chargement des paramètres...'}</p>}
      {(settingsLoadError || persistenceError) && (
        <p className="structure-feedback" role="alert">{settingsLoadError || persistenceError}</p>
      )}
      <div className="settings-tabs" role="tablist" aria-label={st.title}>
        {[
          ['institution', st.tabs.institution],
          ['structure', st.tabs.structure],
          ['timetable', st.tabs.timetable],
          ...(!isSecretary ? [['pricing', st.tabs.pricing], ['services', st.tabs.services]] : []),
          ['documents', st.tabs.documents],
          ['appearance', st.tabs.appearance],
        ].map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={primaryTab === key} className={primaryTab === key ? 'settings-tab active' : 'settings-tab'} onClick={() => { setPrimaryTab(key); setAddOpen(false); setEditingIndex(null); setStructureFeedback('') }}>{label}</button>
        ))}
      </div>

      {primaryTab === 'institution' ? (
        <form className="institution-layout" onSubmit={saveInstitution}>
          <aside className="identity-card">
            <div className={institutionLogo ? 'identity-mark has-logo' : 'identity-mark'}>
              {institutionLogo
                ? <img className="identity-logo-image" src={institutionLogo} alt={st.institution.identity} />
                : <span aria-hidden="true"><span className="mark-arch" /><span className="mark-dot" /></span>}
            </div>
            <div className="identity-details">
              <h2>{st.institution.identity}</h2>
              <p>{st.institution.identityHint}</p>
              <div className="logo-actions">
                <label className="logo-upload-button">
                  <span>{institutionLogo ? st.institution.replaceLogo : st.institution.uploadLogo}</span>
                  <input className="logo-file-input" type="file" accept="image/png,image/jpeg,image/webp" disabled={!settingsReady} onChange={updateInstitutionLogo} />
                </label>
                {institutionLogo && <button className="logo-remove-button" type="button" onClick={removeInstitutionLogo}>{st.institution.removeLogo}</button>}
              </div>
              {logoFeedback && <p className="logo-feedback" role={logoFeedback === 'logoSaved' ? 'status' : 'alert'}>{st.institution[logoFeedback]}</p>}
            </div>
            <div className="academic-chip"><span>{isAr ? 'السنة الجارية' : 'Année en cours'}</span><strong>{institution.academicYear}</strong></div>
          </aside>
          <div className="institution-content">
            <section className="settings-section">
              <div className="settings-section-heading"><div><h2>{st.institution.details}</h2><p>{st.institution.detailsHint}</p></div></div>
              <div className="institution-field-groups">
                {institutionFieldGroups.map(([groupTitle, fields]) => (
                  <section className="institution-field-group" key={groupTitle}>
                    <h3>{groupTitle}</h3>
                    <div className="form-grid">
                      {fields.map(([field, label]) => (
                        <label className={field === 'address' || field === 'customDirectorate' ? 'form-field form-field-wide' : 'form-field'} key={field}>
                          <span>{label}</span>
                          {field === 'region' ? (
                            <select required value={institution.region} onChange={(event) => updateRegion(event.target.value)}>
                              <option value="">{st.institution.selectRegion}</option>
                              {st.institution.regions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                            </select>
                          ) : field === 'directorate' ? (
                            <select required disabled={!institution.region} value={institution.directorate} onChange={(event) => updateDirectorate(event.target.value)}>
                              <option value="">{st.institution.selectDirectorate}</option>
                              {directorateOptions.map((option) => <option key={option.value} value={option.value}>{option[locale]}</option>)}
                              <option value="other">{st.institution.otherDirectorate}</option>
                            </select>
                          ) : field === 'type' ? (
                            <select value={institution[field]} onChange={(event) => updateInstitution(field, event.target.value)}>
                              {st.institution.types.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                            </select>
                          ) : (
                            <input
                              required={field === 'customDirectorate'}
                              type={field === 'email' ? 'email' : 'text'}
                              value={institution[field]}
                              onChange={(event) => updateInstitution(field, event.target.value)}
                            />
                          )}
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </section>
            <section className="settings-section year-section">
              <div className="settings-section-heading"><div><h2>{st.institution.year}</h2><p>{st.institution.yearHint}</p></div></div>
              <label className="form-field year-field"><span>{st.institution.fields.academicYear}</span><input value={institution.academicYear} onChange={(event) => updateInstitution('academicYear', event.target.value)} /></label>
            </section>
            <div className="save-row" aria-live="polite">
              {saved && <span className="success-feedback"><span aria-hidden="true">✓</span>{st.institution.saved}</span>}
              <button className="primary-button" type="submit" disabled={!settingsReady}>{st.institution.save}</button>
            </div>
          </div>
        </form>
      ) : primaryTab === 'structure' ? (
        <div className="structure-layout">
          <div className="structure-content">
            <div className="structure-tabs" role="tablist" aria-label={st.tabs.structure}>
              {[['cycles', st.structure.tabs.cycles], ['levels', st.structure.tabs.levels], ['classes', st.structure.tabs.classes], ['subjects', st.structure.tabs.subjects]].map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={structureTab === key} className={structureTab === key ? 'structure-tab active' : 'structure-tab'} onClick={() => { setStructureTab(key); setAddOpen(false); setEditingIndex(null); setStructureFeedback('') }}>{label}</button>
              ))}
            </div>
            <section className="structure-table-panel">
              <div className="structure-panel-heading">
                <div><h2>{st.structure.tabs[structureTab]}</h2><p>{st.structure.descriptions[structureTab]}</p></div>
                <button className="primary-button compact" type="button" disabled={!settingsReady} onClick={openAdd}><span aria-hidden="true">+</span>{st.structure.add}</button>
              </div>
              {structureFeedback && (
                <p className="structure-feedback" role="alert">
                  {structureFeedback === 'saveError' && persistenceError ? persistenceError : st.structure.feedback[structureFeedback]}
                </p>
              )}
              {addOpen && (
                <form className={structureTab === 'classes' ? 'add-record-form class-record-form' : 'add-record-form'} onSubmit={submitRecord}>
                  {structureTab === 'cycles' && <>
                    <label><span>{st.structure.cycleName}</span><input required value={draft.name || ''} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
                    <label><span>{st.structure.cycleCode}</span><input required value={draft.code || ''} onChange={(event) => setDraft({ ...draft, code: event.target.value })} /></label>
                    <label><span>{st.structure.cycleDesc}</span><input value={draft.desc || ''} onChange={(event) => setDraft({ ...draft, desc: event.target.value })} /></label>
                  </>}
                  {structureTab === 'levels' && <>
                    <label><span>{st.structure.levelNameAr}</span><input required value={draft.nameAr || ''} onChange={(event) => setDraft((current) => ({ ...current, nameAr: event.target.value, name: isAr ? event.target.value : current.name }))} /></label>
                    <label><span>{st.structure.levelNameFr}</span><input required value={draft.nameFr || ''} onChange={(event) => setDraft((current) => ({ ...current, nameFr: event.target.value, name: isAr ? current.name : event.target.value }))} /></label>
                    <label><span>{st.structure.levelCycle}</span>
                      <select required value={draft.cycle || ''} onChange={(event) => setDraft({ ...draft, cycle: event.target.value })}>
                        <option value="">{st.structure.selectCycle}</option>
                        {cycles.map((cycle, index) => <option key={`${cycle.name}-${index}`} value={cycle.name}>{cycle.name}</option>)}
                      </select>
                    </label>
                    <label><span>{st.structure.levelCode}</span><input required value={draft.code || ''} onChange={(event) => setDraft({ ...draft, code: event.target.value })} /></label>
                  </>}
                  {structureTab === 'subjects' && <>
                    <label><span>{st.structure.subjectName}</span><input required value={draft.name || ''} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
                    <label><span>{st.structure.subjectCode}</span><input required dir="ltr" value={draft.code || ''} onChange={(event) => setDraft({ ...draft, code: event.target.value })} /></label>
                  </>}
                  {structureTab === 'classes' && <>
                    <label><span>{st.structure.levelCycle}</span>
                      <select required value={draft.cycle || ''} onChange={(event) => setDraft((current) => ({ ...current, cycle: event.target.value, level: '' }))}>
                        <option value="">{st.structure.selectCycle}</option>
                        {cycles.map((cycle, index) => <option key={`${cycle.name}-${index}`} value={cycle.name}>{cycle.name}</option>)}
                      </select>
                    </label>
                    <label><span>{st.structure.classLevel}</span>
                      <select required disabled={!draft.cycle || draftLevels.length === 0} value={draft.level || ''} onChange={(event) => setDraft({ ...draft, level: event.target.value })}>
                        <option value="">{draft.cycle && draftLevels.length === 0 ? st.structure.noLevels : st.structure.selectLevel}</option>
                        {draftLevels.map((level, index) => <option key={`${level.cycle}-${level.name}-${index}`} value={level.name}>{level.name}</option>)}
                      </select>
                    </label>
                    <label><span>{st.structure.className}</span><input required value={draft.name || ''} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
                    <label><span>{st.structure.classCapacity}</span><input type="number" min="1" value={draft.capacity || ''} onChange={(event) => setDraft({ ...draft, capacity: event.target.value })} /></label>
                  </>}
                  <div className="add-actions">
                    <button className="secondary-button" type="button" onClick={() => { setAddOpen(false); setEditingIndex(null) }}>{st.structure.cancel}</button>
                    <button className="primary-button compact" type="submit" disabled={!settingsReady || structureTab === 'levels' && !draft.cycle || structureTab === 'classes' && (!draft.cycle || !draft.level || draftLevels.length === 0)}>{editingIndex === null ? st.structure.add : st.structure.saveEdit}</button>
                  </div>
                </form>
              )}
              <div className="settings-table-wrap">
                {structureTab === 'cycles' ? (
                  <table className="settings-table"><thead><tr>{st.structure.cycleColumns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{cycles.map((row, index) => <tr key={`${row.code}-${index}`}><td><strong>{row.name}</strong></td><td><span className="code-chip">{row.code}</span></td><td>{row.desc}</td><td><div className="record-actions"><button className="record-action" type="button" onClick={() => openEdit(index, row)}>{st.structure.edit}</button><button className="record-action delete" type="button" onClick={() => deleteRecord(index)}>{st.structure.delete}</button></div></td></tr>)}</tbody></table>
                ) : structureTab === 'levels' ? (
                  <table className="settings-table"><thead><tr>{st.structure.levelColumns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{levels.map((row, index) => <tr key={`${row.code}-${index}`}><td><strong>{row.nameAr || row.name}</strong></td><td><strong>{row.nameFr || row.name}</strong></td><td>{row.cycle}</td><td><span className="code-chip">{row.code}</span></td><td><div className="record-actions"><button className="record-action" type="button" onClick={() => openEdit(index, row)}>{st.structure.edit}</button><button className="record-action delete" type="button" onClick={() => deleteRecord(index)}>{st.structure.delete}</button></div></td></tr>)}</tbody></table>
                ) : structureTab === 'subjects' ? (
                  <table className="settings-table"><thead><tr>{st.structure.subjectColumns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{subjects.map((row, index) => <tr key={`${row.code}-${index}`}><td><strong>{row.name}</strong></td><td><span className="code-chip">{row.code}</span></td><td><div className="record-actions"><button className="record-action" type="button" onClick={() => openEdit(index, row)}>{st.structure.edit}</button><button className="record-action delete" type="button" onClick={() => deleteRecord(index)}>{st.structure.delete}</button></div></td></tr>)}</tbody></table>
                ) : (
                  <div className="class-accordion">
                    {cycles.map((cycle, cycleIndex) => {
                      const cycleKey = JSON.stringify(['cycle', cycle.name, cycleIndex])
                      const cycleExpanded = Boolean(expandedClassCycles[cycleKey])
                      const cycleLevels = levels.filter((level) => level.cycle === cycle.name)
                      const cyclePanelId = `class-cycle-panel-${cycleIndex}`
                      return (
                        <section className="class-cycle-group" key={cycleKey}>
                          <h3 className="class-cycle-heading">
                            <button
                              className="class-cycle-toggle"
                              type="button"
                              aria-expanded={cycleExpanded}
                              aria-controls={cyclePanelId}
                              onClick={() => setExpandedClassCycles((current) => ({ ...current, [cycleKey]: !current[cycleKey] }))}
                            >
                              <span className="class-cycle-title">
                                <span>{cycle.name}</span>
                                {cycle.code && <span className="class-cycle-code">{cycle.code}</span>}
                              </span>
                              <span className="class-accordion-chevron" aria-hidden="true">⌄</span>
                            </button>
                          </h3>
                          <div className={cycleExpanded ? 'class-cycle-panel expanded' : 'class-cycle-panel'} id={cyclePanelId} aria-hidden={!cycleExpanded}>
                            <div className="class-cycle-panel-inner">
                              {cycleLevels.length ? cycleLevels.map((level, levelIndex) => {
                                const levelKey = JSON.stringify(['level', cycle.name, level.name, levelIndex])
                                const levelExpanded = Boolean(expandedClassLevels[levelKey])
                                const levelClasses = classes.filter((schoolClass) => schoolClass.cycle === cycle.name && schoolClass.level === level.name)
                                const levelPanelId = `class-level-panel-${cycleIndex}-${levelIndex}`
                                return (
                                  <section className="class-level-group" key={levelKey}>
                                    <h4 className="class-level-heading">
                                      <button
                                        className="class-level-toggle"
                                        type="button"
                                        aria-expanded={levelExpanded}
                                        aria-controls={levelPanelId}
                                        onClick={() => setExpandedClassLevels((current) => ({ ...current, [levelKey]: !current[levelKey] }))}
                                      >
                                        <span className="class-level-title">
                                          <span>{level.name}</span>
                                          {level.code && <span className="class-level-code">{level.code}</span>}
                                        </span>
                                        <span className="class-accordion-chevron" aria-hidden="true">⌄</span>
                                      </button>
                                    </h4>
                                    <div className={levelExpanded ? 'class-level-panel expanded' : 'class-level-panel'} id={levelPanelId} aria-hidden={!levelExpanded}>
                                      <div className="class-level-panel-inner">
                                        {levelClasses.length ? (
                                          <div className="class-card-list">
                                            {levelClasses.map((schoolClass) => {
                                              const classIndex = classes.indexOf(schoolClass)
                                              return (
                                                <article className="class-card" key={`${schoolClass.name}-${classIndex}`}>
                                                  <div className="class-card-name">
                                                    <strong>{schoolClass.name}</strong>
                                                    {schoolClass.code && <span className="class-card-code">{schoolClass.code}</span>}
                                                  </div>
                                                  <div className="record-actions">
                                                    <button className="record-action" type="button" onClick={() => openEdit(classIndex, schoolClass)}>{st.structure.edit}</button>
                                                    <button className="record-action delete" type="button" onClick={() => deleteRecord(classIndex)}>{st.structure.delete}</button>
                                                  </div>
                                                </article>
                                              )
                                            })}
                                          </div>
                                        ) : <p className="class-empty">{st.structure.noClasses}</p>}
                                      </div>
                                    </div>
                                  </section>
                                )
                              }) : <p className="class-empty">{st.structure.noLevels}</p>}
                            </div>
                          </div>
                        </section>
                      )
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      ) : primaryTab === 'pricing' ? (
        <section className="pricing-layout">
          <form className="pricing-card" onSubmit={saveLevelPrices}>
            <div className="pricing-heading">
              <h2>{st.pricing.title}</h2>
              <p>{st.pricing.subtitle}</p>
            </div>
            <section className="pricing-registration">
              <div>
                <h3>{st.pricing.registration}</h3>
                <p>{st.pricing.registrationHint}</p>
              </div>
              <label className="pricing-field">
                <span>{st.pricing.registration}</span>
                <span className="pricing-input-wrap">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={levelPrices[REGISTRATION_PRICE_KEY] ?? ''}
                    onInvalid={() => setPricingFeedback('invalid')}
                    onChange={(event) => {
                      setLevelPrices((current) => ({ ...current, [REGISTRATION_PRICE_KEY]: event.target.value }))
                      setPricingFeedback('')
                    }}
                  />
                  <span className="pricing-currency">{st.pricing.currency}</span>
                </span>
              </label>
            </section>
            <div className="pricing-list">
              {cycles.length ? cycles.map((cycle, cycleIndex) => {
                const cycleKey = getPricingCycleKey(cycle.code, cycleIndex)
                const headingId = `pricing-cycle-heading-${cycleIndex}`
                const panelId = `pricing-cycle-levels-${cycleIndex}`
                const isExpanded = Boolean(expandedPricingCycles[cycleKey])
                const cycleLevels = levels
                  .map((level, levelIndex) => ({ level, levelIndex }))
                  .filter(({ level }) => level.cycle === cycle.name)

                return (
                  <section className="pricing-cycle-group" key={cycleKey}>
                    <h3 className="pricing-cycle-heading">
                      <button
                        id={headingId}
                        className="pricing-cycle-toggle"
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={panelId}
                        onClick={() => setExpandedPricingCycles((current) => ({ ...current, [cycleKey]: !current[cycleKey] }))}
                      >
                        <span>{cycle.name}</span>
                        <span className={isExpanded ? 'pricing-cycle-chevron expanded' : 'pricing-cycle-chevron'} aria-hidden="true">⌄</span>
                      </button>
                    </h3>
                    <div id={panelId} className="pricing-cycle-panel" role="region" aria-labelledby={headingId} hidden={!isExpanded}>
                      {cycleLevels.length ? cycleLevels.map(({ level, levelIndex }) => {
                        const priceKey = getLevelPriceKey(cycle.code || '', level.code || '')
                        const inputId = `level-price-${cycleIndex}-${levelIndex}`

                        return (
                          <article className="pricing-row" key={`${priceKey}-${levelIndex}`}>
                            <div className="pricing-level">
                              <h4>{level.name}</h4>
                              {levelPrices[priceKey]?.trim() && (
                                <p className="pricing-annual">
                                  <span>{st.pricing.annual}: </span>
                                  <strong>{(Number(levelPrices[priceKey]) * SCHOOL_YEAR_MONTHS).toFixed(2)} {st.pricing.currency}</strong>
                                </p>
                              )}
                            </div>
                            <label className="pricing-field" htmlFor={inputId}>
                              <span>{st.pricing.amount}</span>
                              <span className="pricing-input-wrap">
                                <input
                                  id={inputId}
                                  aria-label={`${st.pricing.amount}: ${level.name}`}
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  inputMode="decimal"
                                  value={levelPrices[priceKey] ?? ''}
                                  onInvalid={() => setPricingFeedback('invalid')}
                                  onChange={(event) => {
                                    setLevelPrices((current) => ({ ...current, [priceKey]: event.target.value }))
                                    setPricingFeedback('')
                                  }}
                                />
                                <span className="pricing-currency">{st.pricing.currency}</span>
                              </span>
                            </label>
                          </article>
                        )
                      }) : <p className="pricing-empty">{st.pricing.empty}</p>}
                    </div>
                  </section>
                )
              }) : <p className="pricing-empty">{st.pricing.empty}</p>}
            </div>
            <div className="save-row pricing-save-row" aria-live="polite">
              {pricingFeedback && (
                <span className={pricingFeedback === 'saved' ? 'success-feedback' : 'pricing-error'} role={pricingFeedback === 'saved' ? 'status' : 'alert'}>
                  {pricingFeedback === 'saved' ? st.pricing.saved : st.pricing[pricingFeedback]}
                </span>
              )}
              <button className="primary-button" type="submit" disabled={!settingsReady}>{st.pricing.save}</button>
            </div>
          </form>
        </section>
      ) : primaryTab === 'services' ? (
        <section className="pricing-layout">
          <form className="pricing-card services-card" onSubmit={saveSchoolServices}>
            <div className="pricing-heading">
              <h2>{st.services.title}</h2>
              <p>{st.services.subtitle}</p>
            </div>
            <div className="services-fields">
              {SCHOOL_SERVICE_KEYS.map((key) => {
                const service = schoolServices[key] || { enabled: false, amount: '' }
                const inputId = `service-price-${key}`

                return (
                  <section className={service.enabled ? 'service-card enabled' : 'service-card'} key={key}>
                    <label className="service-toggle" htmlFor={`service-enabled-${key}`}>
                      <input
                        id={`service-enabled-${key}`}
                        type="checkbox"
                        checked={service.enabled}
                        onChange={(event) => {
                          setSchoolServices((current) => ({
                            ...current,
                            [key]: { ...(current[key] || { amount: '' }), enabled: event.target.checked },
                          }))
                          setServicesFeedback('')
                        }}
                      />
                      <span className="services-field-label">{st.services.services[key]}</span>
                    </label>
                    {service.enabled && (
                      <label className="service-price-field" htmlFor={inputId}>
                        <span>{st.services.amount}</span>
                        <span className="pricing-input-wrap">
                          <input
                            id={inputId}
                            type="number"
                            min="0"
                            step="0.01"
                            inputMode="decimal"
                            required
                            value={service.amount}
                            onInvalid={() => setServicesFeedback('invalid')}
                            onChange={(event) => {
                              setSchoolServices((current) => ({
                                ...current,
                                [key]: { ...(current[key] || { enabled: true }), amount: event.target.value },
                              }))
                              setServicesFeedback('')
                            }}
                          />
                          <span className="pricing-currency">{st.services.currency}</span>
                        </span>
                      </label>
                    )}
                  </section>
                )
              })}
            </div>
            <div className="save-row pricing-save-row" aria-live="polite">
              {servicesFeedback && (
                <span className={servicesFeedback === 'saved' ? 'success-feedback' : 'pricing-error'} role={servicesFeedback === 'saved' ? 'status' : 'alert'}>
                  {st.services[servicesFeedback]}
                </span>
              )}
              <button className="primary-button" type="submit" disabled={!settingsReady}>{st.services.save}</button>
            </div>
          </form>
        </section>
      ) : primaryTab === 'timetable' ? (
        <section className="pricing-layout">
          <form className="pricing-card" onSubmit={saveTimetableSchedule}>
            <div className="pricing-heading">
              <h2>{st.timetable.title}</h2>
              <p>{st.timetable.subtitle}</p>
            </div>
            <fieldset className="timetable-days-fieldset">
              <legend>{st.timetable.daysTitle}</legend>
              <div className="timetable-settings-days">
                {TIMETABLE_DAYS.map((day) => {
                  const checked = timetableSchedule.days.includes(day.id)
                  return (
                    <label className="timetable-setting-day" key={day.id}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!settingsReady || (checked && timetableSchedule.days.length <= 1)}
                        onChange={(event) => {
                          const nextDays = event.target.checked
                            ? [...timetableSchedule.days, day.id]
                            : timetableSchedule.days.filter((id) => id !== day.id)
                          setTimetableSchedule((current) => ({
                            ...current,
                            days: TIMETABLE_DAYS.filter((item) => nextDays.includes(item.id)).map((item) => item.id),
                          }))
                          setTimetableFeedback('')
                        }}
                      />
                      <span>{isAr ? day.ar : day.fr}</span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
            <label className="form-field timetable-period-count">
              <span>{st.timetable.periodCount}</span>
              <select
                value={timetableSchedule.periodCount}
                disabled={!settingsReady}
                onChange={(event) => {
                  setTimetableSchedule((current) => ({ ...current, periodCount: Number(event.target.value) }))
                  setTimetableFeedback('')
                }}
              >
                {TIMETABLE_TIME_SLOTS.map((slot, index) => (
                  <option key={slot.id} value={index + 1}>{index + 1}</option>
                ))}
              </select>
              <small>{st.timetable.periodHint}</small>
            </label>
            <div className="timetable-periods">
              {TIMETABLE_TIME_SLOTS.slice(0, timetableSchedule.periodCount).map((slot) => {
                const period = timetableSchedule.periods?.find((item) => item.id === slot.id) || slot
                return (
                  <section className="timetable-period-row" key={slot.id}>
                    <strong>{st.timetable.period} {slot.id}</strong>
                    <label className="form-field">
                      <span>{st.timetable.start}</span>
                      <input
                        type="time"
                        value={period.start}
                        disabled={!settingsReady}
                        onChange={(event) => {
                          setTimetableSchedule((current) => ({
                            ...current,
                            periods: current.periods.map((item) => item.id === slot.id ? { ...item, start: event.target.value } : item),
                          }))
                          setTimetableFeedback('')
                        }}
                      />
                    </label>
                    <label className="form-field">
                      <span>{st.timetable.end}</span>
                      <input
                        type="time"
                        value={period.end}
                        disabled={!settingsReady}
                        onChange={(event) => {
                          setTimetableSchedule((current) => ({
                            ...current,
                            periods: current.periods.map((item) => item.id === slot.id ? { ...item, end: event.target.value } : item),
                          }))
                          setTimetableFeedback('')
                        }}
                      />
                    </label>
                  </section>
                )
              })}
            </div>
            <div className="save-row" aria-live="polite">
              {timetableFeedback && (
                <span className={timetableFeedback === 'saved' ? 'success-feedback' : 'pricing-error'} role={timetableFeedback === 'saved' ? 'status' : 'alert'}>
                  {st.timetable[timetableFeedback]}
                </span>
              )}
              <button className="primary-button" type="submit" disabled={!settingsReady || timetableSaving}>
                {timetableSaving ? (isAr ? 'جار الحفظ...' : 'Enregistrement...') : st.timetable.save}
              </button>
            </div>
          </form>
        </section>
      ) : primaryTab === 'documents' ? (
        <section className="document-settings-layout">
          <form className="document-settings-card" onSubmit={saveDocumentRequirements}>
            <div className="pricing-heading">
              <h2>{st.documents.title}</h2>
              <p>{st.documents.subtitle}</p>
            </div>
            {levels.length ? (
              <>
                <div className="document-settings-controls">
                  <label className="form-field">
                    <span>{st.documents.level}</span>
                    <select disabled={documentsSaving} value={activeDocumentLevelId} onChange={(event) => { setDocumentsLevelId(event.target.value); setDocumentsFeedback('') }}>
                      <option value="">{st.documents.selectLevel}</option>
                      {levels.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}
                    </select>
                  </label>
                  <div className="document-type-tabs" role="tablist" aria-label={st.documents.title}>
                    {[
                      ['new', st.documents.newRegistration],
                      ['renewal', st.documents.renewal],
                    ].map(([type, label]) => (
                      <button
                        key={type}
                        type="button"
                        role="tab"
                        aria-selected={documentsRegistrationType === type}
                        className={documentsRegistrationType === type ? 'document-type-tab active' : 'document-type-tab'}
                        disabled={documentsSaving}
                        onClick={() => { setDocumentsRegistrationType(type); setDocumentsFeedback('') }}
                      >{label}</button>
                    ))}
                  </div>
                </div>
                <div className="document-requirement-list">
                  {visibleDocumentRequirements.map((requirement) => {
                    const requirementKey = requirement.id || requirement.draftKey
                    return (
                      <article className="document-requirement-row" key={requirementKey}>
                        <label className="form-field">
                          <span>{st.documents.nameAr}</span>
                          <input
                            required
                            maxLength="150"
                            disabled={documentsSaving}
                            value={requirement.nameAr}
                            onChange={(event) => {
                              setDocumentRequirements((current) => current.map((item) => (
                                (item.id || item.draftKey) === requirementKey ? { ...item, nameAr: event.target.value } : item
                              )))
                              setDocumentsFeedback('')
                            }}
                          />
                        </label>
                        <label className="form-field">
                          <span>{st.documents.nameFr}</span>
                          <input
                            required
                            maxLength="150"
                            disabled={documentsSaving}
                            value={requirement.nameFr}
                            onChange={(event) => {
                              setDocumentRequirements((current) => current.map((item) => (
                                (item.id || item.draftKey) === requirementKey ? { ...item, nameFr: event.target.value } : item
                              )))
                              setDocumentsFeedback('')
                            }}
                          />
                        </label>
                        <button
                          className="record-action delete"
                          type="button"
                          aria-label={`${st.documents.remove} ${requirement.nameAr || requirement.nameFr}`}
                          disabled={documentsSaving}
                          onClick={() => {
                            setDocumentRequirements((current) => current.filter((item) => (
                              (item.id || item.draftKey) !== requirementKey
                            )))
                            setDocumentsFeedback('')
                          }}
                        >{st.documents.remove}</button>
                      </article>
                    )
                  })}
                  {!visibleDocumentRequirements.length && <p className="document-requirement-empty">{st.documents.empty}</p>}
                </div>
                <div className="document-settings-actions">
                  <button className="secondary-button" type="button" disabled={!settingsReady || documentsSaving} onClick={addDocumentRequirement}>
                    <span aria-hidden="true">+</span>{st.documents.add}
                  </button>
                  <div className="save-row" aria-live="polite">
                    {documentsFeedback && (
                      <span className={documentsFeedback === 'saved' ? 'success-feedback' : 'pricing-error'} role={documentsFeedback === 'saved' ? 'status' : 'alert'}>
                        {st.documents[documentsFeedback]}
                      </span>
                    )}
                    <button className="primary-button" type="submit" disabled={!settingsReady || documentsSaving}>
                      {documentsSaving ? (isAr ? 'جار الحفظ...' : 'Enregistrement...') : st.documents.save}
                    </button>
                  </div>
                </div>
              </>
            ) : <p className="document-requirement-empty">{st.documents.emptyLevels}</p>}
          </form>
        </section>
      ) : (
        <section className="appearance-layout">
          <div className="appearance-card">
            <div className="appearance-heading">
              <h2>{st.appearance.title}</h2>
              <p>{st.appearance.subtitle}</p>
            </div>

            <fieldset className="theme-group">
              <legend>{st.appearance.modeTitle}</legend>
              <div className="mode-options">
                {[
                  ['light', st.appearance.light],
                  ['dark', st.appearance.dark],
                ].map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={themeMode === mode ? 'mode-option selected' : 'mode-option'}
                    aria-pressed={themeMode === mode}
                    disabled={!settingsReady}
                    onClick={() => setThemeMode(mode)}
                  >
                    <span className={`mode-preview ${mode}`} aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span>{label}</span>
                    {themeMode === mode && <b aria-hidden="true">✓</b>}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="theme-group">
              <legend>{st.appearance.paletteTitle}</legend>
              <div className="palette-options">
                {[
                  ['violet', 'var(--palette-violet)', st.appearance.palettes.violet],
                  ['blue', 'var(--palette-blue)', st.appearance.palettes.blue],
                  ['teal', 'var(--palette-teal)', st.appearance.palettes.teal],
                ].map(([palette, swatch, label]) => (
                  <button
                    key={palette}
                    type="button"
                    className={themePalette === palette ? 'palette-option selected' : 'palette-option'}
                    aria-pressed={themePalette === palette}
                    disabled={!settingsReady}
                    onClick={() => setThemePalette(palette)}
                  >
                    <span className="palette-swatch" style={{ background: swatch }} aria-hidden="true" />
                    <span>{label}</span>
                    {themePalette === palette && <b aria-hidden="true">✓</b>}
                  </button>
                ))}
              </div>
            </fieldset>

            <section className="system-identity" aria-label={st.appearance.systemIdentity}>
              <div className="system-identity-heading">
                <span className="system-identity-mark" aria-hidden="true">LM</span>
                <div>
                  <h3>LM EDU</h3>
                  <p>{st.appearance.systemIdentityHint}</p>
                </div>
              </div>
              <dl className="system-identity-details">
                <div><dt>{st.appearance.systemName}</dt><dd>LAARAARI MUSTAPAHA</dd></div>
                <div><dt>{st.appearance.systemProduct}</dt><dd>School Management System</dd></div>
                <div><dt>{st.appearance.systemTagline}</dt><dd>Smart Education Management</dd></div>
              </dl>
            </section>
          </div>
        </section>
      )}
    </div>
  )
}
