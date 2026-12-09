import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  deleteStudentAbsence,
  fetchAttendanceOverview,
  recordStudentAbsence,
  updateStudentAbsenceAction,
} from '../../data/attendanceApi'
import { deleteStaffAbsence, recordStaffAbsence } from '../../data/staffApi'
import { TIMETABLE_TIME_SLOTS } from '../../data/timetableConstants'
import './Attendance.css'

const ABSENCE_ACTIONS = [
  { value: '', ar: '— اختر إجراءً —', fr: '— Choisir une action —' },
  { value: 'parent_called', ar: 'اتصال هاتفي بولي الأمر', fr: 'Appel au tuteur' },
  { value: 'whatsapp_sent', ar: 'إشعار عبر واتساب', fr: 'Message WhatsApp' },
  { value: 'parent_summoned', ar: 'استدعاء ولي الأمر', fr: 'Convocation du tuteur' },
  { value: 'medical_justified', ar: 'شهادة طبية / تبرير', fr: 'Certificat médical / Justifié' },
  { value: 'written_warning', ar: 'إنذار / التزام كتابي', fr: 'Avertissement / Engagement' },
]

function formatWhatsAppPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('0')) return `212${digits.slice(1)}`
  return digits
}

function getTimetableSlotLabel(slotIndex, schedule) {
  const defaultSlot = TIMETABLE_TIME_SLOTS.find((slot) => slot.id === slotIndex)
  const period = schedule?.periods?.find((item) => item.id === slotIndex)
  const start = period?.start || defaultSlot?.start
  const end = period?.end || defaultSlot?.end
  return start && end ? `${start} - ${end}` : `H${slotIndex}`
}

const copy = {
  ar: {
    title: 'تتبع الغياب والحضور',
    subtitle: 'تسجيل ومراقبة غياب التلاميذ حسب الحصة وغياب الموظفين.',
    exportExcel: 'تصدير Excel',
    tabs: {
      students: 'التلاميذ',
      teachers: 'الأساتذة',
      staff: 'الموظفين',
    },
    kpis: {
      absentStudents: 'غياب التلاميذ اليوم',
      unjustified: 'غياب غير مبرر',
      late: 'تأخرات اليوم',
      absentStaff: 'غياب الموظفين اليوم',
    },
    selectClass: 'اختر قسماً لديه حصص اليوم',
    noScheduledClasses: 'لا توجد أقسام مبرمجة لها حصص في هذا اليوم.',
    selectClassHint: 'اختر قسماً لعرض حصصه وتسجيل غياب التلاميذ.',
    absenceType: 'نوع الغياب',
    lessonSubject: 'المادة',
    clickToMark: 'اضغط لتسجيل الغياب أو إلغائه',
    noStudents: 'لا يوجد تلاميذ مسجلون في هذا القسم.',
    searchPlaceholder: 'ابحث بالاسم أو رقم مسار أو القسم...',
    types: {
      present: 'حاضر ✓',
      unjustified: 'غير مبرر',
      justified: 'مبرر',
      late: 'متأخر',
    },
    clear: 'إلغاء الغياب',
    cols: {
      name: 'الاسم الكامل',
      classOrRole: 'القسم / المهمة',
      phone: 'الهاتف',
      status: 'الحالة اليوم',
      actions: 'تسجيل سريع',
    },
    empty: 'لا توجد بيانات مطابقة.',
  },
  fr: {
    title: 'Suivi des absences',
    subtitle: 'Suivi des absences des élèves par séance et du personnel.',
    exportExcel: 'Exporter Excel',
    tabs: {
      students: 'Élèves',
      teachers: 'Enseignants',
      staff: 'Personnel',
    },
    kpis: {
      absentStudents: 'Élèves absents',
      unjustified: 'Non justifiées',
      late: 'Retards du jour',
      absentStaff: 'Personnel absent',
    },
    selectClass: 'Choisir une classe avec cours aujourd’hui',
    noScheduledClasses: 'Aucune classe n’a de cours prévu ce jour.',
    selectClassHint: 'Choisissez une classe pour afficher ses cours et enregistrer les absences.',
    absenceType: 'Type d’absence',
    lessonSubject: 'Matière',
    clickToMark: 'Cliquer pour marquer ou annuler l’absence',
    noStudents: 'Aucun élève inscrit dans cette classe.',
    searchPlaceholder: 'Rechercher par nom, Massar ou classe...',
    types: {
      present: 'Présent ✓',
      unjustified: 'Non justifiée',
      justified: 'Justifiée',
      late: 'Retard',
    },
    clear: 'Annuler',
    cols: {
      name: 'Nom complet',
      classOrRole: 'Classe / Poste',
      phone: 'Téléphone',
      status: 'Statut du jour',
      actions: 'Marquage rapide',
    },
    empty: 'Aucune donnée correspondante.',
  },
}

function getLocalDate() {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 10)
}

export default function Attendance({ locale, initialSearch = '', initialTab = 'students' }) {
  const t = copy[locale] || copy.ar
  const isAr = locale === 'ar'

  const [date, setDate] = useState(getLocalDate)
  const [classId, setClassId] = useState('')
  const activeTab = initialTab === 'teachers' ? 'teachers' : initialTab === 'staff' ? 'staff' : 'students'
  const [studentView, setStudentView] = useState('mark') // 'mark' | 'log'
  const [teacherView, setTeacherView] = useState('mark') // 'mark' | 'log'
  const [logTypeFilter, setLogTypeFilter] = useState('all')
  const [teacherTypeFilter, setTeacherTypeFilter] = useState('all')
  const [absenceType, setAbsenceType] = useState('unjustified')
  const [search, setSearch] = useState(initialSearch)
  const [selectedTeacherId, setSelectedTeacherId] = useState('')
  const [data, setData] = useState({
    kpis: {},
    students: [],
    studentAbsences: [],
    absenceHistory: [],
    teacherAbsenceHistory: [],
    teacherMonthlySummary: [],
    lessonAbsences: [],
    lessonSlots: [],
    scheduledClasses: [],
    staff: [],
    classes: [],
    timetableSchedule: null,
    institutionIdentity: {},
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savingLesson, setSavingLesson] = useState('')

  const activeTimeSlots = useMemo(() => {
    const periodCount = data.timetableSchedule?.periodCount
    const count = Number.isInteger(periodCount) && periodCount > 0 ? periodCount : TIMETABLE_TIME_SLOTS.length
    return TIMETABLE_TIME_SLOTS.slice(0, count)
  }, [data.timetableSchedule])

  const loadData = useCallback(async (targetDate = date, targetClass = classId) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetchAttendanceOverview({ date: targetDate, classId: targetClass, locale })
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setLoading(false)
    }
  }, [classId, date, locale])

  useEffect(() => {
    let active = true
    fetchAttendanceOverview({ date, classId, locale })
      .then((res) => {
        if (active) {
          setData(res)
          setError('')
          if (classId && !res.scheduledClasses?.some((schoolClass) => schoolClass.id === classId)) {
            setClassId('')
          }
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [date, classId, locale])

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (data.students || []).filter((s) => {
      if (!q) return true
      return s.fullName.toLowerCase().includes(q)
        || s.massarNumber.toLowerCase().includes(q)
        || s.className.toLowerCase().includes(q)
    })
  }, [data.students, search])

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (data.absenceHistory || []).filter((item) => {
      if (logTypeFilter !== 'all' && item.absenceType !== logTypeFilter) return false
      if (!q) return true
      return item.studentName.toLowerCase().includes(q)
        || (item.massarNumber || '').toLowerCase().includes(q)
        || (item.className || '').toLowerCase().includes(q)
    })
  }, [data.absenceHistory, logTypeFilter, search])

  const roleStaff = useMemo(() => {
    const isTeacherCat = (cat) => cat === 'teacher_permanent' || cat === 'teacher_hourly'
    return (data.staff || []).filter((m) => {
      if (activeTab === 'teachers') {
        if (!isTeacherCat(m.category)) return false
        const hasAbsence = Boolean(m.absence) || (m.lessonAbsences && m.lessonAbsences.length > 0)
        const worksToday = (m.scheduledSlots && m.scheduledSlots.length > 0) || hasAbsence
        if (!worksToday) return false
        if (teacherTypeFilter !== 'all' && m.category !== teacherTypeFilter) return false
        return true
      }
      return !isTeacherCat(m.category)
    })
  }, [activeTab, data.staff, teacherTypeFilter])

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase()
    return roleStaff.filter((m) => {
      if (!q) return true
      return m.fullName.toLowerCase().includes(q) || m.roleTitle.toLowerCase().includes(q)
    })
  }, [roleStaff, search])

  const getLessonAbsence = (student, slotIndex) => {
    const lessonAbsence = data.lessonAbsences.find(
      (absence) => absence.studentId === student.id && absence.slotIndex === slotIndex,
    )
    if (lessonAbsence) return lessonAbsence
    const legacyAbsence = student.absence
    if (!legacyAbsence) return null
    const appliesToSlot = legacyAbsence.periodSlot === 'full_day'
      || (legacyAbsence.periodSlot === 'morning' && slotIndex <= 4)
      || (legacyAbsence.periodSlot === 'afternoon' && slotIndex >= 5)
    return appliesToSlot ? legacyAbsence : null
  }

  const toggleLessonAbsence = async (student, slotIndex) => {
    const cellKey = `${student.id}-${slotIndex}`
    const existing = getLessonAbsence(student, slotIndex)
    setSavingLesson(cellKey)
    setError('')
    try {
      if (existing?.absenceType === absenceType) {
        await deleteStudentAbsence(existing.id)
      } else {
        await recordStudentAbsence({
          studentId: student.id,
          classId: student.classId,
          absenceDate: date,
          slotIndex,
          absenceType,
        })
      }
      await loadData(date, classId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setSavingLesson('')
    }
  }

  const toggleTeacherSlot = async (member, slotIndex) => {
    const slotAbs = (member.lessonAbsences || []).find((a) => a.slotIndex === slotIndex)
    try {
      if (slotAbs) {
        await deleteStaffAbsence(member.id, slotAbs.id)
      } else if (member.absence) {
        await deleteStaffAbsence(member.id, member.absence.id)
      } else {
        await recordStaffAbsence(member.id, {
          absenceDate: date,
          slotIndex,
          absenceType,
          hoursMissed: 1,
        })
      }
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  const clearAllTeacherAbsences = async (member) => {
    try {
      const toDelete = [
        ...(member.absence ? [member.absence.id] : []),
        ...(member.lessonAbsences || []).map((a) => a.id),
      ]
      for (const id of toDelete) {
        await deleteStaffAbsence(member.id, id)
      }
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  const markStaff = async (member, absenceType) => {
    try {
      await recordStaffAbsence(member.id, {
        absenceDate: date,
        absenceType,
        hoursMissed: activeTab === 'teachers' ? (member.scheduledHours || 0) : 0,
      })
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  const clearStaff = async (staffId, absenceId) => {
    try {
      await deleteStaffAbsence(staffId, absenceId)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  const exportExcel = async () => {
    const { default: ExcelJS } = await import('exceljs')
    const workbook = new ExcelJS.Workbook()
    const lessonSlots = activeTab === 'students' ? data.lessonSlots : []
    const columns = activeTab === 'students' && classId
      ? [
        { header: '#', width: 6 },
        { header: t.cols.name, width: 28 },
        ...lessonSlots.map((slot) => ({
          header: `$<span className="att-time-label" dir="ltr">{getTimetableSlotLabel(slot.slotIndex, data.timetableSchedule).split(' - ').map((part, index) => <span key={index}>{part}</span>)}</span>\n${slot.subjectCode || slot.subjectName}`,
          width: 16,
        })),
      ]
      : [
        { header: '#', width: 6 },
        { header: t.cols.name, width: 28 },
        { header: t.cols.classOrRole, width: 20 },
        { header: t.cols.phone, width: 16 },
        { header: t.cols.status, width: 16 },
      ]
    const sheet = workbook.addWorksheet(t.tabs[activeTab], {
      views: [{ rightToLeft: isAr }],
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
    })
    const rows = activeTab === 'students' && classId
      ? filteredStudents.map((student, index) => [
        index + 1,
        student.fullName,
        ...lessonSlots.map((slot) => {
          const absence = getLessonAbsence(student, slot.slotIndex)
          return absence ? t.types[absence.absenceType] : t.types.present
        }),
      ])
      : filteredStaff.map((m, i) => [
        i + 1,
        m.fullName,
        m.roleTitle || '—',
        m.phone || '—',
        m.absence ? t.types[m.absence.absenceType] : t.types.present,
      ])

    sheet.columns = columns
    sheet.insertRow(1, [`${data.institutionIdentity?.name || ''} — ${t.tabs[activeTab]} (${date})`])
    sheet.mergeCells(1, 1, 1, columns.length)
    sheet.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } }
    sheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }
    sheet.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' }
    sheet.getRow(1).height = 28
    sheet.getRow(2).font = { bold: true }
    rows.forEach((r) => sheet.addRow(r))

    const buffer = await workbook.xlsx.writeBuffer()
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `lm-edu-attendance-${activeTab}-${date}.xlsx`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="att-page">
      <div className="att-header">
        <div>
          <h1>{t.tabs[activeTab]}</h1>
          <p>{activeTab === 'students' ? t.selectClassHint : t.subtitle}</p>
        </div>
        <div className="staff-header-actions">
          <input type="date" className="att-date-input" value={date} onChange={(e) => setDate(e.target.value)} />
          <button
            type="button"
            className="staff-btn-secondary"
            disabled={activeTab === 'students' && !classId}
            onClick={exportExcel}
          >
            {t.exportExcel}
          </button>
        </div>
      </div>

      {error && <p className="student-import-feedback error" role="alert">{error}</p>}

      <div className="att-kpis">
        {activeTab === 'students' ? (
          <>
            <div className="staff-summary-tile tone-indigo">
              <div className="staff-summary-meta">
                <span>{t.kpis.absentStudents}</span>
                <strong>{data.kpis?.absentStudents || 0}</strong>
              </div>
              <div className="staff-summary-icon" aria-hidden="true">🎓</div>
            </div>
            <div className="staff-summary-tile tone-amber">
              <div className="staff-summary-meta">
                <span>{t.kpis.unjustified}</span>
                <strong>{data.kpis?.unjustifiedStudents || 0}</strong>
              </div>
              <div className="staff-summary-icon" aria-hidden="true">⚠️</div>
            </div>
            <div className="staff-summary-tile tone-purple">
              <div className="staff-summary-meta">
                <span>{t.kpis.late}</span>
                <strong>{data.kpis?.lateStudents || 0}</strong>
              </div>
              <div className="staff-summary-icon" aria-hidden="true">⏱️</div>
            </div>
          </>
        ) : (
          <>
            <div className="staff-summary-tile tone-indigo">
              <div className="staff-summary-meta">
                <span>
                  {activeTab === 'teachers'
                    ? (isAr ? 'إجمالي الأساتذة' : 'Total enseignants')
                    : (isAr ? 'إجمالي الموظفين' : 'Total personnel')}
                </span>
                <strong>{roleStaff.length}</strong>
              </div>
              <div className="staff-summary-icon" aria-hidden="true">👥</div>
            </div>
            <div className="staff-summary-tile tone-amber">
              <div className="staff-summary-meta">
                <span>
                  {activeTab === 'teachers'
                    ? (isAr ? 'غياب الأساتذة اليوم' : 'Enseignants absents')
                    : t.kpis.absentStaff}
                </span>
                <strong>{roleStaff.filter((m) => Boolean(m.absence) || (m.lessonAbsences && m.lessonAbsences.length > 0)).length}</strong>
              </div>
              <div className="staff-summary-icon" aria-hidden="true">👨‍🏫</div>
            </div>
            <div className="staff-summary-tile tone-emerald">
              <div className="staff-summary-meta">
                <span>{isAr ? 'الحاضرون اليوم' : 'Présents'}</span>
                <strong>{roleStaff.filter((m) => !m.absence && !(m.lessonAbsences && m.lessonAbsences.length > 0)).length}</strong>
              </div>
              <div className="staff-summary-icon" aria-hidden="true">✓</div>
            </div>
          </>
        )}
      </div>

      {activeTab === 'teachers' && (
        <div className="staff-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={teacherView === 'mark'}
            className={`staff-tab-btn${teacherView === 'mark' ? ' active' : ''}`}
            onClick={() => setTeacherView('mark')}
          >
            <span>{isAr ? 'تسجيل الحضور و الغياب' : 'Présence et absences'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={teacherView === 'log'}
            className={`staff-tab-btn${teacherView === 'log' ? ' active' : ''}`}
            onClick={() => setTeacherView('log')}
          >
            <span>{isAr ? 'سجل الحضور' : 'Journal de présence'}</span>
            <span className="staff-tab-count">{(data.teacherAbsenceHistory || []).length}</span>
          </button>
        </div>
      )}

      {activeTab === 'students' && (
        <div className="staff-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={studentView === 'mark'}
            className={`staff-tab-btn${studentView === 'mark' ? ' active' : ''}`}
            onClick={() => setStudentView('mark')}
          >
            <span>{isAr ? 'تسجيل الغياب' : 'Enregistrer les absences'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studentView === 'log'}
            className={`staff-tab-btn${studentView === 'log' ? ' active' : ''}`}
            onClick={() => setStudentView('log')}
          >
            <span>{isAr ? 'سجل الغياب' : 'Historique des absences'}</span>
            <span className="staff-tab-count">{(data.absenceHistory || []).length}</span>
          </button>
        </div>
      )}

      <section className="att-card">
        <div className="staff-toolbar">
          <input
            type="search"
            className="staff-search-input"
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {activeTab === 'students' && studentView === 'mark' && (
            <div className="staff-subfilters">
              <select
                className="tt-select"
                style={{ minWidth: 220 }}
                aria-label={t.selectClass}
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                <option value="">{t.selectClass}</option>
                {(data.scheduledClasses || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <label className="att-type-filter">
                <span>{t.absenceType}</span>
                <select
                  className="tt-select"
                  style={{ minWidth: 160 }}
                  value={absenceType}
                  onChange={(e) => setAbsenceType(e.target.value)}
                >
                  <option value="unjustified">{t.types.unjustified}</option>
                  <option value="justified">{t.types.justified}</option>
                  <option value="late">{t.types.late}</option>
                </select>
              </label>
            </div>
          )}
          {activeTab === 'students' && studentView === 'log' && (
            <div className="staff-subfilters">
              <select
                className="tt-select"
                style={{ minWidth: 170 }}
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                <option value="">{isAr ? 'جميع الأقسام' : 'Toutes les classes'}</option>
                {(data.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              {['all', 'unjustified', 'justified', 'late'].map((typeKey) => (
                <button
                  key={typeKey}
                  type="button"
                  className={`staff-chip-btn${logTypeFilter === typeKey ? ' active' : ''}`}
                  onClick={() => setLogTypeFilter(typeKey)}
                >
                  {typeKey === 'all' ? (isAr ? 'الكل' : 'Tous') : t.types[typeKey]}
                </button>
              ))}
            </div>
          )}
          {activeTab === 'teachers' && (
            <div className="staff-subfilters">
              {[
                { key: 'all', label: isAr ? 'الكل' : 'Tous' },
                { key: 'teacher_hourly', label: isAr ? 'غير القارّين (بالساعة)' : 'Vacataires (horaires)' },
                { key: 'teacher_permanent', label: isAr ? 'القارّون' : 'Permanents' },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`staff-chip-btn${teacherTypeFilter === item.key ? ' active' : ''}`}
                  onClick={() => setTeacherTypeFilter(item.key)}
                >
                  {item.label}
                </button>
              ))}
              <label className="att-type-filter">
                <span>{t.absenceType}</span>
                <select
                  className="tt-select"
                  style={{ minWidth: 140 }}
                  value={absenceType}
                  onChange={(e) => setAbsenceType(e.target.value)}
                >
                  <option value="unjustified">{t.types.unjustified}</option>
                  <option value="justified">{t.types.justified}</option>
                  <option value="late">{t.types.late}</option>
                </select>
              </label>
            </div>
          )}
        </div>

        {loading ? (
          <p className="student-document-empty">...</p>
        ) : activeTab === 'students' && studentView === 'log' ? (
          filteredHistory.length === 0 ? (
            <p className="student-document-empty">{t.empty}</p>
          ) : (
            <div className="staff-table-wrap">
              <table className="att-table">
                <thead>
                  <tr>
                    <th>{isAr ? 'التاريخ' : 'Date'}</th>
                    <th>{t.cols.name}</th>
                    <th>{isAr ? 'القسم' : 'Classe'}</th>
                    <th>{isAr ? 'الحصة / التوقيت' : 'Séance'}</th>
                    <th>{t.absenceType}</th>
                    <th>{isAr ? 'الإجراء المتخذ' : 'Mesure prise'}</th>
                    <th>{isAr ? 'إجراءات سريعة' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.map((item) => {
                    const slotLabel = item.slotIndex
                      ? getTimetableSlotLabel(item.slotIndex, data.timetableSchedule)
                      : (isAr ? 'اليوم كامل' : 'Journée')
                    const waPhone = formatWhatsAppPhone(item.phone)
                    const waText = encodeURIComponent(
                      isAr
                        ? `السلام عليكم، نخبركم من إدارة المؤسسة بتغيب التلميذ(ة) ${item.studentName} (${item.className}) بتاريخ ${item.absenceDate} (${slotLabel}). المرجو التواصل معنا لتبرير الغياب.`
                        : `Bonjour, nous vous informons de l'absence de l'élève ${item.studentName} (${item.className}) le ${item.absenceDate} (${slotLabel}).`,
                    )
                    return (
                      <tr key={item.id}>
                        <td dir="ltr">{item.absenceDate}</td>
                        <td>
                          <strong>{item.studentName}</strong>
                          {item.massarNumber && <small className="att-student-massar">{item.massarNumber}</small>}
                        </td>
                        <td>{item.className}</td>
                        <td dir="ltr">{slotLabel}</td>
                        <td>
                          <span className={`staff-badge ${item.absenceType === 'justified' ? 'is-green' : item.absenceType === 'late' ? 'is-amber' : 'is-red'}`}>
                            {t.types[item.absenceType]}
                          </span>
                        </td>
                        <td>
                          <select
                            className="att-date-input"
                            style={{ height: 30, fontSize: '0.78rem', fontWeight: 600 }}
                            value={item.actionTaken || ''}
                            onChange={async (e) => {
                              const nextAction = e.target.value
                              await updateStudentAbsenceAction(item.id, {
                                actionTaken: nextAction,
                                absenceType: nextAction === 'medical_justified' ? 'justified' : item.absenceType,
                              })
                              await loadData()
                            }}
                          >
                            {ABSENCE_ACTIONS.map((act) => (
                              <option key={act.value || 'empty'} value={act.value}>
                                {isAr ? act.ar : act.fr}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <div className="att-action-pills">
                            {waPhone && (
                              <a
                                href={`https://wa.me/${waPhone}?text=${waText}`}
                                target="_blank"
                                rel="noreferrer"
                                className="att-pill-btn is-justified"
                                style={{ textDecoration: 'none' }}
                                title={isAr ? 'إشعار ولي الأمر عبر واتساب' : 'Notifier par WhatsApp'}
                                onClick={async () => {
                                  if (!item.actionTaken) {
                                    await updateStudentAbsenceAction(item.id, { actionTaken: 'whatsapp_sent' })
                                    await loadData()
                                  }
                                }}
                              >
                                {isAr ? 'واتساب' : 'WhatsApp'}
                              </a>
                            )}
                            {item.absenceType !== 'justified' && (
                              <button
                                type="button"
                                className="att-pill-btn is-justified"
                                onClick={async () => {
                                  await updateStudentAbsenceAction(item.id, {
                                    absenceType: 'justified',
                                    actionTaken: item.actionTaken || 'medical_justified',
                                  })
                                  await loadData()
                                }}
                              >
                                {t.types.justified} ✓
                              </button>
                            )}
                            <button
                              type="button"
                              className="att-pill-btn is-clear"
                              onClick={async () => {
                                await deleteStudentAbsence(item.id)
                                await loadData()
                              }}
                            >
                              {t.clear}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'students' ? (
          !classId ? (
            <p className="student-document-empty">
              {data.scheduledClasses?.length ? t.selectClassHint : t.noScheduledClasses}
            </p>
          ) : filteredStudents.length === 0 ? (
            <p className="student-document-empty">{data.students?.length ? t.empty : t.noStudents}</p>
          ) : data.lessonSlots.length === 0 ? (
            <p className="student-document-empty">{t.empty}</p>
          ) : (
            <div className="staff-table-wrap">
              <table className="att-table att-lesson-table">
                <thead>
                  <tr>
                    <th rowSpan={2}>{t.cols.name}</th>
                    {data.lessonSlots.map((slot) => (
                      <th key={`time-${slot.slotIndex}`} dir="ltr" className="att-th-time">
                        {getTimetableSlotLabel(slot.slotIndex, data.timetableSchedule)}
                      </th>
                    ))}
                  </tr>
                  <tr>
                    {data.lessonSlots.map((slot) => (
                      <th key={`subj-${slot.slotIndex}`} className="att-th-subject" title={slot.subjectName}>
                        <span className="att-subj-code">{slot.subjectCode || slot.subjectName || t.lessonSubject}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((student) => (
                    <tr key={student.id}>
                      <td>
                        <strong>{student.fullName}</strong>
                        {student.massarNumber && <small className="att-student-massar">{student.massarNumber}</small>}
                      </td>
                      {data.lessonSlots.map((slot) => {
                        const absence = getLessonAbsence(student, slot.slotIndex)
                        const cellKey = `${student.id}-${slot.slotIndex}`
                        return (
                          <td key={slot.slotIndex} className="att-lesson-cell">
                            <button
                              type="button"
                              className={`att-lesson-status${absence ? ` is-${absence.absenceType}` : ' is-present'}`}
                              disabled={savingLesson === cellKey}
                              aria-label={`${student.fullName} — ${slot.subjectName} — ${absence
                                ? (absence.absenceType === 'late'
                                  ? t.types.late
                                  : (isAr ? 'غائب' : 'Absent'))
                                : t.types.present}`}
                              title={t.clickToMark}
                              onClick={() => toggleLessonAbsence(student, slot.slotIndex)}
                            >
                              {absence
                                ? (absence.absenceType === 'late'
                                  ? t.types.late
                                  : (isAr ? 'غائب' : 'Absent'))
                                : t.types.present}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'teachers' && teacherView === 'log' ? (
          selectedTeacherId ? (
            (() => {
              const monthlyRow = (data.teacherMonthlySummary || []).find((row) => row.staffId === selectedTeacherId)
              const detail = data.teacherMonthHistory?.[selectedTeacherId]
              const monthLabel = date.slice(0, 7)
              return (
                <div className="att-dossier">
                  <div className="att-dossier-header">
                    <button type="button" className="att-pill-btn" onClick={() => setSelectedTeacherId('')}>
                      {isAr ? '← رجوع إلى الملخص' : '← Retour au résumé'}
                    </button>
                    <div>
                      <span className="att-dossier-month" dir="ltr">{monthLabel}</span>
                      <h3>{monthlyRow?.fullName || (isAr ? 'ملف الأستاذ' : 'Dossier enseignant')}</h3>
                    </div>
                  </div>
                  {detail && (
                    <>
                      <div className="att-dossier-totals">
                        <div><span>{isAr ? 'حصص مبرمجة' : 'Périodes prévues'}</span><strong>{detail.totals.scheduled}</strong></div>
                        <div><span>{isAr ? 'عملت' : 'Travaillées'}</span><strong>{detail.totals.worked}</strong></div>
                        <div><span>{isAr ? 'غياب مبرر' : 'Justifiées'}</span><strong>{detail.totals.justified}</strong></div>
                        <div><span>{isAr ? 'غياب غير مبرر' : 'Non justifiées'}</span><strong>{detail.totals.unjustified}</strong></div>
                        <div><span>{isAr ? 'تأخرات' : 'Retards'}</span><strong>{detail.totals.late}</strong></div>
                      </div>
                      {detail.periods.length === 0 ? (
                        <p className="student-document-empty">{t.empty}</p>
                      ) : (
                        <div className="staff-table-wrap">
                          <table className="att-table att-dossier-table">
                            <thead>
                              <tr>
                                <th>{isAr ? 'التاريخ' : 'Date'}</th>
                                <th>{isAr ? 'التوقيت' : 'Horaire'}</th>
                                <th>{isAr ? 'القسم' : 'Classe'}</th>
                                <th>{isAr ? 'المادة' : 'Matière'}</th>
                                <th>{isAr ? 'الحالة' : 'Statut'}</th>
                                <th>{isAr ? 'إجراء' : 'Action'}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {detail.periods.map((period) => (
                                <tr key={`${period.date}-${period.slotIndex}`}>
                                  <td dir="ltr">{period.date}</td>
                                  <td dir="ltr">{period.timeLabel}</td>
                                  <td>{period.className || '—'}</td>
                                  <td>{period.subjectName || period.subjectCode || '—'}</td>
                                  <td>
                                    <span className={`staff-badge ${period.status === 'present' ? 'is-green' : period.status === 'late' ? 'is-amber' : period.status === 'justified' ? 'is-green' : 'is-red'}`}>
                                      {period.status === 'present'
                                        ? t.types.present
                                        : period.status === 'late'
                                          ? t.types.late
                                          : period.status === 'justified'
                                            ? t.types.justified
                                            : t.types.unjustified}
                                    </span>
                                  </td>
                                  <td>
                                    {period.recordId ? (
                                      <button
                                        type="button"
                                        className="att-pill-btn is-clear"
                                        onClick={async () => {
                                          await clearStaff(selectedTeacherId, period.recordId)
                                          await loadData(date, classId)
                                        }}
                                      >
                                        {t.clear}
                                      </button>
                                    ) : '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )
            })()
          ) : (
            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: '0.96rem' }}>
                {isAr ? 'ملخص حصص الحضور للشهر' : 'Résumé mensuel des périodes de présence'}
              </h3>
              {!(data.teacherMonthlySummary?.length) ? (
                <p className="student-document-empty">{t.empty}</p>
              ) : (
                <div className="staff-table-wrap">
                  <table className="att-table">
                    <thead>
                      <tr>
                        <th>{t.cols.name}</th>
                        <th>{isAr ? 'الفئة' : 'Catégorie'}</th>
                        <th>{isAr ? 'حصص مبرمجة' : 'Périodes prévues'}</th>
                        <th>{isAr ? 'فترات غياب' : 'Périodes absentes'}</th>
                        <th>{isAr ? 'حصص العمل للشهر' : 'Périodes travaillées'}</th>
                        <th>{isAr ? 'ملف' : 'Dossier'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.teacherMonthlySummary || []).map((row) => (
                        <tr key={row.staffId}>
                          <td><strong>{row.fullName}</strong></td>
                          <td>
                            <span className={`staff-badge ${row.category === 'teacher_hourly' ? 'is-purple' : 'is-blue'}`}>
                              {row.category === 'teacher_hourly' ? (isAr ? 'غير قار (بالساعة)' : 'Vacataire') : (isAr ? 'أستاذ قار' : 'Permanent')}
                            </span>
                          </td>
                          <td dir="ltr">{row.scheduledHours}</td>
                          <td dir="ltr">{row.missedHours}</td>
                          <td dir="ltr"><strong>{row.workedPeriods ?? row.attendedHours ?? 0}</strong></td>
                          <td>
                            <button type="button" className="att-pill-btn" onClick={() => setSelectedTeacherId(row.staffId)}>
                              {isAr ? 'ملف' : 'Dossier'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )
        ) : filteredStaff.length === 0 ? (
          <p className="student-document-empty">{t.empty}</p>
        ) : activeTab === 'teachers' ? (
          <div className="staff-table-wrap">
            <table className="att-table att-lesson-table att-staff-lesson-table">
              <thead>
                <tr>
                  <th rowSpan={2}>{t.cols.name}</th>
                  {activeTimeSlots.map((ts) => (
                    <th key={`t-time-${ts.id}`} dir="ltr" className="att-th-time">
                      <span className="att-time-label" dir="ltr">{getTimetableSlotLabel(ts.id, data.timetableSchedule).split(' - ').map((part, index) => <span key={index}>{part}</span>)}</span>
                    </th>
                  ))}
                  <th rowSpan={2}>{isAr ? 'حصص العمل للشهر' : 'Périodes travaillées ce mois'}</th>
                  <th rowSpan={2}>{isAr ? 'عدد ساعات الحضور' : 'Heures de présence'}</th>
                  <th rowSpan={2}>{t.cols.actions}</th>
                </tr>
                <tr>
                  {activeTimeSlots.map((ts, idx) => (
                    <th key={`t-sub-${ts.id}`} className="att-th-subject">
                      <span className="att-subj-code">{isAr ? `ح${idx + 1}` : `S${idx + 1}`}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map((member) => {
                  const hasAnyAbs = Boolean(member.absence) || (member.lessonAbsences && member.lessonAbsences.length > 0)
                  const monthlySummary = (data.teacherMonthlySummary || []).find((row) => row.staffId === member.id)
                  return (
                  <tr key={member.id}>
                    <td>
                      <strong>{member.fullName}</strong>
                      <small className="att-student-massar">
                        {member.category === 'teacher_hourly'
                          ? (isAr ? 'غير قار (بالساعة)' : 'Vacataire')
                          : (isAr ? 'أستاذ قار' : 'Permanent')}
                      </small>
                    </td>
                    {activeTimeSlots.map((ts) => {
                      const slot = (member.scheduledSlots || []).find((s) => s.slotIndex === ts.id)
                      if (!slot) {
                        return <td key={`${member.id}-${ts.id}`} style={{ color: 'var(--muted)' }}>—</td>
                      }
                      const abs = (member.lessonAbsences || []).find((a) => a.slotIndex === ts.id) || member.absence
                      return (
                        <td key={`${member.id}-${ts.id}`} className="att-lesson-cell">
                          <div style={{ display: 'grid', gap: 4, justifyItems: 'center' }}>
                            <span className="att-subj-code" title={`${slot.className} — ${slot.subjectName}`}>
                              {slot.className}
                            </span>
                            <button
                              type="button"
                              className={`att-lesson-status${abs ? ` is-${abs.absenceType}` : ' is-present'}`}
                              title={t.clickToMark}
                              onClick={() => toggleTeacherSlot(member, ts.id)}
                            >
                              {abs
                                ? (abs.absenceType === 'late'
                                  ? t.types.late
                                  : (isAr ? 'غائب' : 'Absent'))
                                : t.types.present}
                            </button>
                          </div>
                        </td>
                      )
                    })}
                    <td dir="ltr">
                      <strong>{monthlySummary?.workedPeriods ?? 0}</strong>
                    </td>
                    <td dir="ltr">
                      <strong>{member.attendedHours ?? member.scheduledHours ?? 0} {isAr ? 'س' : 'h'}</strong>
                    </td>
                    <td>
                      <div className="att-action-pills">
                        <button type="button" className="att-pill-btn is-unjustified" onClick={() => markStaff(member, 'unjustified')}>
                          {isAr ? 'غائب' : t.types.unjustified}
                        </button>
                        <button type="button" className="att-pill-btn is-justified" onClick={() => markStaff(member, 'justified')}>
                          {t.types.justified}
                        </button>
                        <button type="button" className="att-pill-btn is-late" onClick={() => markStaff(member, 'late')}>
                          {t.types.late}
                        </button>
                        {hasAnyAbs && (
                          <button type="button" className="att-pill-btn is-clear" onClick={() => clearAllTeacherAbsences(member)}>
                            {isAr ? 'حاضر' : t.clear}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="staff-table-wrap">
            <table className="att-table">
              <thead>
                <tr>
                  <th>{t.cols.name}</th>
                  <th>{t.cols.classOrRole}</th>
                  <th>{t.cols.phone}</th>
                  <th>{t.cols.status}</th>
                  <th>{t.cols.actions}</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map((member) => (
                  <tr key={member.id}>
                    <td><strong>{member.fullName}</strong></td>
                    <td>{member.roleTitle || '—'}</td>
                    <td dir="ltr">{member.phone || '—'}</td>
                    <td>
                      {member.absence ? (
                        <span className={`staff-badge ${member.absence.absenceType === 'justified' ? 'is-green' : member.absence.absenceType === 'late' ? 'is-amber' : 'is-red'}`}>
                          {t.types[member.absence.absenceType]}
                        </span>
                      ) : (
                        <span className="staff-badge is-green">{t.types.present}</span>
                      )}
                    </td>
                    <td>
                      <div className="att-action-pills">
                        <button type="button" className="att-pill-btn is-unjustified" onClick={() => markStaff(member, 'unjustified')}>
                          {t.types.unjustified}
                        </button>
                        <button type="button" className="att-pill-btn is-justified" onClick={() => markStaff(member, 'justified')}>
                          {t.types.justified}
                        </button>
                        <button type="button" className="att-pill-btn is-late" onClick={() => markStaff(member, 'late')}>
                          {t.types.late}
                        </button>
                        {member.absence && (
                          <button type="button" className="att-pill-btn is-clear" onClick={() => clearStaff(member.id, member.absence.id)}>
                            {t.clear}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
