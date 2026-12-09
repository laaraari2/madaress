import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchTimetableOverview, moveTimetableSlot, removeTimetableSlot, saveTimetableSlot } from '../../data/timetablesApi'
import { TIMETABLE_DAYS, TIMETABLE_TIME_SLOTS } from '../../data/timetableConstants'
import './Timetables.css'

const getClassCycleValue = (schoolClass) => schoolClass.cycleCode || schoolClass.cycle || ''
const getClassLevelValue = (schoolClass) => schoolClass.levelCode || schoolClass.level || ''

const copy = {
  ar: {
    title: 'جداول الحصص الأسبوعية',
    subtitle: 'برمجة حصص الأقسام والأساتذة. اسحب الحصة لنقلها، واختر مدة ساعتين للحصة المزدوجة.',
    byClass: 'حسب القسم',
    byTeacher: 'حسب الأستاذ',
    cycle: 'السلك',
    level: 'المستوى',
    class: 'القسم',
    selectCycle: 'اختر السلك',
    selectLevel: 'اختر المستوى',
    selectClass: 'اختر القسم',
    selectTeacher: 'اختر الأستاذ',
    print: 'طباعة الجدول',
    exportExcel: 'تصدير Excel',
    addSlot: '+ حصة',
    editSlot: 'تعديل الحصة',
    subject: 'المادة الدراسية',
    teacher: 'الأستاذ(ة)',
    room: 'القاعة (اختياري)',
    duration: 'مدة الحصة',
    singlePeriod: 'حصة واحدة',
    doublePeriod: 'حصة مزدوجة (ساعتان)',
    doubleLesson: 'حصة مزدوجة',
    chooseSubject: '— اختر المادة —',
    chooseTeacher: '— اختر الأستاذ —',
    save: 'حفظ الحصة',
    delete: 'حذف الحصة',
    cancel: 'إلغاء',
    timeCol: 'التوقيت',
    emptyClasses: 'أضف الأقسام في الإعدادات أولاً.',
    emptyTeachers: 'أضف الأساتذة في صفحة الموظفون أولاً.',
    readOnlyTeacherHint: 'للتعديل أو إضافة حصة، انتقل إلى وضع «حسب القسم».',
  },
  fr: {
    title: 'Emplois du temps',
    subtitle: 'Planification par classe et enseignant. Glissez une séance pour la déplacer ou choisissez une séance double.',
    byClass: 'Par classe',
    byTeacher: 'Par enseignant',
    cycle: 'Cycle',
    level: 'Niveau',
    class: 'Classe',
    selectCycle: 'Choisir le cycle',
    selectLevel: 'Choisir le niveau',
    selectClass: 'Choisir la classe',
    selectTeacher: 'Choisir l’enseignant',
    print: 'Imprimer',
    exportExcel: 'Exporter Excel',
    addSlot: '+ Séance',
    editSlot: 'Modifier la séance',
    subject: 'Matière',
    teacher: 'Enseignant(e)',
    room: 'Salle (optionnel)',
    duration: 'Durée de la séance',
    singlePeriod: 'Une séance',
    doublePeriod: 'Séance double (2 heures)',
    doubleLesson: 'Séance double',
    chooseSubject: '— Choisir la matière —',
    chooseTeacher: '— Choisir l’enseignant —',
    save: 'Enregistrer',
    delete: 'Supprimer',
    cancel: 'Annuler',
    timeCol: 'Horaire',
    emptyClasses: 'Ajoutez des classes dans les paramètres.',
    emptyTeachers: 'Ajoutez des enseignants dans Personnel.',
    readOnlyTeacherHint: 'Passez en mode « Par classe » pour modifier les séances.',
  },
}

export default function Timetables({ locale }) {
  const t = copy[locale] || copy.ar
  const isAr = locale === 'ar'

  const [mode, setMode] = useState('class') // 'class' | 'teacher'
  const [selectedClassId, setSelectedClassId] = useState('')
  const [selectedCycleCode, setSelectedCycleCode] = useState('')
  const [selectedLevelCode, setSelectedLevelCode] = useState('')
  const [selectedTeacherId, setSelectedTeacherId] = useState('')
  const [data, setData] = useState({ slots: [], classes: [], subjects: [], teachers: [], institutionIdentity: {} })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [editingCell, setEditingCell] = useState(null) // { dayOfWeek, slotIndex, slot }
  const [slotDraft, setSlotDraft] = useState({ subjectId: '', subjectName: '', teacherId: '', teacherName: '', room: '', durationPeriods: 1, sourceSlotId: '' })
  const [slotError, setSlotError] = useState('')
  const [saving, setSaving] = useState(false)
  const [draggingSlotId, setDraggingSlotId] = useState('')
  const [moving, setMoving] = useState(false)

  const classCycleOptions = useMemo(() => {
    const options = new Map()
    for (const schoolClass of data.classes || []) {
      const value = getClassCycleValue(schoolClass)
      if (value && !options.has(value)) {
        options.set(value, { value, label: schoolClass.cycle || value })
      }
    }
    return [...options.values()]
  }, [data.classes])
  const cycleClasses = useMemo(
    () => (data.classes || []).filter((schoolClass) => getClassCycleValue(schoolClass) === selectedCycleCode),
    [data.classes, selectedCycleCode],
  )
  const classLevelOptions = useMemo(() => {
    const options = new Map()
    for (const schoolClass of cycleClasses) {
      const value = getClassLevelValue(schoolClass)
      if (value && !options.has(value)) {
        options.set(value, { value, label: schoolClass.level || value })
      }
    }
    return [...options.values()]
  }, [cycleClasses])
  const selectableClasses = useMemo(
    () => cycleClasses.filter((schoolClass) => getClassLevelValue(schoolClass) === selectedLevelCode),
    [cycleClasses, selectedLevelCode],
  )

  const activeDays = useMemo(() => {
    const configuredDays = data.timetableSchedule?.days
    if (!Array.isArray(configuredDays)) return TIMETABLE_DAYS
    const selectedDays = TIMETABLE_DAYS.filter((day) => configuredDays.includes(day.id))
    return selectedDays.length ? selectedDays : TIMETABLE_DAYS
  }, [data.timetableSchedule])
  const activeTimeSlots = useMemo(() => {
    const periodCount = data.timetableSchedule?.periodCount
    const count = Number.isInteger(periodCount) && periodCount > 0 ? periodCount : TIMETABLE_TIME_SLOTS.length
    return TIMETABLE_TIME_SLOTS.slice(0, count).map((slot) => {
      const configured = data.timetableSchedule?.periods?.find((period) => period.id === slot.id)
      const start = configured?.start || slot.start
      const end = configured?.end || slot.end
      return { ...slot, start, end, label: `${start} - ${end}` }
    })
  }, [data.timetableSchedule])
  const afternoonStartSlotId = useMemo(() => {
    const toMinutes = (time) => {
      const [hours, minutes] = time.split(':').map(Number)
      return hours * 60 + minutes
    }
    for (let index = 1; index < activeTimeSlots.length; index += 1) {
      const previousEnd = toMinutes(activeTimeSlots[index - 1].end)
      const currentStart = toMinutes(activeTimeSlots[index].start)
      if (currentStart - previousEnd >= 60) return activeTimeSlots[index].id
    }
    return null
  }, [activeTimeSlots])

  const loadData = useCallback(async (clsId = selectedClassId, tId = selectedTeacherId, m = mode) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetchTimetableOverview({
        classId: m === 'class' ? clsId : '',
        teacherId: m === 'teacher' ? tId : '',
        locale,
      })
      setData(res)
      if (m === 'class' && !clsId && res.classes?.length) {
        setSelectedClassId(res.classes[0].id)
      }
      if (m === 'teacher' && !tId && res.teachers?.length) {
        setSelectedTeacherId(res.teachers[0].id)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setLoading(false)
    }
  }, [locale, mode, selectedClassId, selectedTeacherId])

  useEffect(() => {
    let active = true
    fetchTimetableOverview({
      classId: mode === 'class' ? selectedClassId : '',
      teacherId: mode === 'teacher' ? selectedTeacherId : '',
      locale,
    })
      .then((res) => {
        if (!active) return
        setData(res)
        if (mode === 'class') {
          const currentClass = res.classes?.find((schoolClass) => schoolClass.id === selectedClassId)
          const nextClass = currentClass || res.classes?.[0]
          if (nextClass) {
            if (nextClass.id !== selectedClassId) setSelectedClassId(nextClass.id)
            setSelectedCycleCode(getClassCycleValue(nextClass))
            setSelectedLevelCode(getClassLevelValue(nextClass))
          } else {
            if (selectedClassId) setSelectedClassId('')
            setSelectedCycleCode('')
            setSelectedLevelCode('')
          }
        }
        if (mode === 'teacher' && !selectedTeacherId && res.teachers?.length) {
          setSelectedTeacherId(res.teachers[0].id)
        }
        setError('')
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [locale, mode, selectedClassId, selectedTeacherId])

  const slotMap = useMemo(() => {
    const map = new Map()
    for (const s of data.slots || []) {
      map.set(`${s.dayOfWeek}-${s.slotIndex}`, s)
    }
    return map
  }, [data.slots])

  const openCellEditor = (dayOfWeek, slotIndex) => {
    if (mode !== 'class' || !selectedClassId) return
    const existing = slotMap.get(`${dayOfWeek}-${slotIndex}`)
    const lessonGroup = existing?.lessonGroupId
      ? (data.slots || []).filter((slot) => slot.lessonGroupId === existing.lessonGroupId)
      : existing ? [existing] : []
    const firstSlot = lessonGroup.length
      ? lessonGroup.reduce((first, slot) => Math.min(first, slot.slotIndex), lessonGroup[0].slotIndex)
      : slotIndex
    const sourceSlot = lessonGroup.find((slot) => slot.slotIndex === firstSlot) || existing
    setSlotDraft({
      subjectId: existing?.subjectId || '',
      subjectName: existing?.subjectName || '',
      teacherId: existing?.teacherId || '',
      teacherName: existing?.teacherName || '',
      room: existing?.room || '',
      durationPeriods: lessonGroup.length > 1 ? 2 : 1,
      sourceSlotId: sourceSlot?.id || '',
    })
    setSlotError('')
    setEditingCell({ dayOfWeek, slotIndex: firstSlot, slot: sourceSlot || null })
  }

  const handleSaveSlot = async (e) => {
    e.preventDefault()
    if (!editingCell || !selectedClassId) return
    setSaving(true)
    setSlotError('')
    try {
      await saveTimetableSlot({
        classId: selectedClassId,
        dayOfWeek: editingCell.dayOfWeek,
        slotIndex: editingCell.slotIndex,
        ...slotDraft,
      })
      setEditingCell(null)
      await loadData()
    } catch (err) {
      setSlotError(err instanceof Error ? err.message : 'Error')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteSlot = async () => {
    if (!editingCell?.slot?.id) return
    setSaving(true)
    try {
      await removeTimetableSlot(editingCell.slot.id)
      setEditingCell(null)
      await loadData()
    } catch (err) {
      setSlotError(err instanceof Error ? err.message : 'Error')
    } finally {
      setSaving(false)
    }
  }

  const handleDrop = async (event, dayOfWeek, targetSlotIndex) => {
    event.preventDefault()
    if (mode !== 'class') return
    const slotId = event.dataTransfer.getData('text/plain')
    if (!slotId) return
    setDraggingSlotId('')
    setMoving(true)
    setError('')
    try {
      await moveTimetableSlot({ slotId, targetDayOfWeek: dayOfWeek, targetSlotIndex })
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setMoving(false)
    }
  }

  const activeTitle = useMemo(() => {
    if (mode === 'class') {
      const cls = (data.classes || []).find((c) => c.id === selectedClassId)
      return cls ? `${t.byClass}: ${cls.name}` : t.title
    }
    const tch = (data.teachers || []).find((x) => x.id === selectedTeacherId)
    return tch ? `${t.byTeacher}: ${tch.fullName}` : t.title
  }, [data.classes, data.teachers, mode, selectedClassId, selectedTeacherId, t])

  const printTimetable = () => {
    document.body.classList.add('printing-timetable')
    window.requestAnimationFrame(() => {
      window.print()
      window.setTimeout(() => document.body.classList.remove('printing-timetable'), 300)
    })
  }

  const exportExcel = async () => {
    const { default: ExcelJS } = await import('exceljs')
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet(t.title, {
      views: [{ rightToLeft: isAr }],
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1, paperSize: 9 },
    })
    const cols = [
      { header: isAr ? 'اليوم / التوقيت' : 'Jour / Horaire', width: 18 },
      ...activeTimeSlots.map((s) => ({ header: s.label, width: 22 })),
    ]
    cols.forEach((c, idx) => { sheet.getColumn(idx + 1).width = c.width })

    sheet.mergeCells(1, 1, 1, activeTimeSlots.length + 1)
    const inst = sheet.getCell('A1')
    inst.value = `${data.institutionIdentity?.name || ''} — ${activeTitle}`
    inst.font = { size: 14, bold: true, color: { argb: 'FFFFFFFF' } }
    inst.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }
    inst.alignment = { vertical: 'middle', horizontal: 'center' }
    sheet.getRow(1).height = 28

    const headerRow = sheet.getRow(2)
    headerRow.height = 24
    cols.forEach((c, idx) => {
      const cell = headerRow.getCell(idx + 1)
      cell.value = c.header
      cell.font = { bold: true, color: { argb: 'FF1E3A8A' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } }
      cell.alignment = { vertical: 'middle', horizontal: 'center' }
    })

    activeDays.forEach((day, rIdx) => {
      const r = sheet.getRow(3 + rIdx)
      r.height = 38
      const dayCell = r.getCell(1)
      dayCell.value = isAr ? day.ar : day.fr
      dayCell.font = { bold: true }
      dayCell.alignment = { vertical: 'middle', horizontal: 'center' }
      activeTimeSlots.forEach((slot, sIdx) => {
        const item = slotMap.get(`${day.id}-${slot.id}`)
        const cell = r.getCell(sIdx + 2)
        if (item) {
          const secondLine = mode === 'class' ? item.teacherName : item.className
          cell.value = [item.subjectName, secondLine, item.room].filter(Boolean).join('\n')
        } else {
          cell.value = '—'
        }
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        }
      })
    })

    const buffer = await workbook.xlsx.writeBuffer()
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `lm-edu-timetable-${new Date().toISOString().slice(0, 10)}.xlsx`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="tt-page">
      <div className="tt-header no-print">
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
        <div className="staff-header-actions">
          <button type="button" className="staff-btn-secondary" onClick={exportExcel}>{t.exportExcel}</button>
          <button type="button" className="staff-btn-primary" onClick={printTimetable}>{t.print}</button>
        </div>
      </div>

      <div className="tt-controls no-print">
        <div className="tt-mode-switch">
          <button
            type="button"
            className={`tt-mode-btn${mode === 'class' ? ' active' : ''}`}
            onClick={() => setMode('class')}
          >
            {t.byClass}
          </button>
          <button
            type="button"
            className={`tt-mode-btn${mode === 'teacher' ? ' active' : ''}`}
            onClick={() => setMode('teacher')}
          >
            {t.byTeacher}
          </button>
        </div>

        {mode === 'class' ? (
          <div className="tt-class-selectors">
            <label className="tt-class-filter">
              <span>{t.cycle}</span>
              <select
                className="tt-select"
                value={selectedCycleCode}
                onChange={(event) => {
                  const cycleCode = event.target.value
                  const nextCycleClasses = (data.classes || []).filter(
                    (schoolClass) => getClassCycleValue(schoolClass) === cycleCode,
                  )
                  const nextClass = nextCycleClasses[0]
                  setSelectedCycleCode(cycleCode)
                  setSelectedLevelCode(nextClass ? getClassLevelValue(nextClass) : '')
                  setSelectedClassId(nextClass?.id || '')
                }}
                disabled={!classCycleOptions.length}
              >
                <option value="" disabled>{t.selectCycle}</option>
                {classCycleOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="tt-class-filter">
              <span>{t.level}</span>
              <select
                className="tt-select"
                value={selectedLevelCode}
                onChange={(event) => {
                  const levelCode = event.target.value
                  const nextClass = cycleClasses.find(
                    (schoolClass) => getClassLevelValue(schoolClass) === levelCode,
                  )
                  setSelectedLevelCode(levelCode)
                  setSelectedClassId(nextClass?.id || '')
                }}
                disabled={!selectedCycleCode || !classLevelOptions.length}
              >
                <option value="" disabled>{t.selectLevel}</option>
                {classLevelOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="tt-class-filter">
              <span>{t.class}</span>
              <select
                className="tt-select"
                value={selectedClassId}
                onChange={(event) => setSelectedClassId(event.target.value)}
                disabled={!selectableClasses.length}
              >
                {!selectableClasses.length && (
                  <option value="">{data.classes?.length ? t.selectClass : t.emptyClasses}</option>
                )}
                {selectableClasses.map((schoolClass) => (
                  <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <select className="tt-select" value={selectedTeacherId} onChange={(e) => setSelectedTeacherId(e.target.value)}>
            {!(data.teachers?.length) && <option value="">{t.emptyTeachers}</option>}
            {(data.teachers || []).map((tch) => (
              <option key={tch.id} value={tch.id}>{tch.fullName}</option>
            ))}
          </select>
        )}
      </div>

      {mode === 'teacher' && (
        <p className="no-print" style={{ margin: 0, color: 'var(--muted)', fontSize: '0.86rem' }}>{t.readOnlyTeacherHint}</p>
      )}
      {error && <p className="student-import-feedback error no-print" role="alert">{error}</p>}

      <div className="tt-print-header">
        <div>
          <strong>{data.institutionIdentity?.name || ''}</strong>
          <div><small>{data.institutionIdentity?.academicYear || ''}</small></div>
        </div>
        <h2 style={{ margin: 0 }}>{activeTitle}</h2>
      </div>

      <section className="tt-grid-card" aria-busy={moving}>
        {loading ? (
          <p className="student-document-empty">...</p>
        ) : (
          <table className="tt-grid-table" dir={isAr ? 'rtl' : 'ltr'}>
            <colgroup>
              <col className="tt-time-column" />
              {activeTimeSlots.map((slot) => <col key={slot.id} />)}
            </colgroup>
            <thead>
              <tr>
                <th className="tt-time-col">{isAr ? 'اليوم / التوقيت' : 'Jour / Horaire'}</th>
                {activeTimeSlots.map((slot) => (
                  <th
                    key={slot.id}
                    dir={isAr ? 'rtl' : 'ltr'}
                    className={slot.id === afternoonStartSlotId ? 'tt-afternoon-start' : ''}
                  >
                    <span className="tt-time-range" dir={isAr ? 'rtl' : 'ltr'}>
                      <bdi dir="ltr">{slot.start}</bdi>
                      <span aria-hidden="true">-</span>
                      <bdi dir="ltr">{slot.end}</bdi>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeDays.map((day) => (
                <tr key={day.id}>
                  <td className="tt-time-col">{isAr ? day.ar : day.fr}</td>
                  {activeTimeSlots.map((slot) => {
                    const item = slotMap.get(`${day.id}-${slot.id}`)
                    const lessonGroup = item?.lessonGroupId
                      ? data.slots
                        .filter((scheduledSlot) => (
                          scheduledSlot.lessonGroupId === item.lessonGroupId
                          && scheduledSlot.dayOfWeek === day.id
                        ))
                        .sort((a, b) => a.slotIndex - b.slotIndex)
                      : []
                    const isContiguousDouble = lessonGroup.length === 2
                      && lessonGroup[0].slotIndex + 1 === lessonGroup[1].slotIndex
                    const hasFollowingPeriod = activeTimeSlots.some(
                      (activeSlot) => activeSlot.id === slot.id + 1,
                    )
                    const isDoubleLessonStart = isContiguousDouble
                      && slot.id === lessonGroup[0].slotIndex
                      && hasFollowingPeriod
                    const isDoubleLessonContinuation = isDoubleLessonStart
                      ? false
                      : isContiguousDouble
                        && slot.id === lessonGroup[1].slotIndex
                        && activeTimeSlots.some((activeSlot) => activeSlot.id === lessonGroup[0].slotIndex)
                    if (isDoubleLessonContinuation) return null
                    const cellSpan = isDoubleLessonStart ? 2 : 1
                    return (
                      <td
                        key={slot.id}
                        colSpan={cellSpan}
                        className={`tt-cell${draggingSlotId ? ' is-drop-target' : ''}${slot.id === afternoonStartSlotId ? ' tt-afternoon-start' : ''}`}
                        onDragOver={(event) => {
                          if (mode === 'class' && draggingSlotId) event.preventDefault()
                        }}
                        onDrop={(event) => handleDrop(event, day.id, slot.id)}
                      >
                        <button
                          type="button"
                          className={`tt-slot-btn${item ? ' has-slot' : ''}${draggingSlotId === item?.id ? ' is-dragging' : ''}`}
                          title={item
                            ? [item.subjectName, mode === 'class' ? item.teacherName : item.className, item.room, item.lessonGroupId ? t.doubleLesson : ''].filter(Boolean).join(' — ')
                            : (mode === 'class' ? t.addSlot : '—')}
                          aria-label={item
                            ? [item.subjectName, mode === 'class' ? item.teacherName : item.className, item.room, item.lessonGroupId ? t.doubleLesson : ''].filter(Boolean).join(' — ')
                            : (mode === 'class' ? t.addSlot : '—')}
                          draggable={mode === 'class' && Boolean(item)}
                          onDragStart={(event) => {
                            if (!item) return
                            event.dataTransfer.setData('text/plain', item.id)
                            event.dataTransfer.effectAllowed = 'move'
                            setDraggingSlotId(item.id)
                          }}
                          onDragEnd={() => setDraggingSlotId('')}
                          onClick={() => openCellEditor(day.id, slot.id)}
                        >
                          {item ? (
                            <>
                              <strong>{item.subjectName}</strong>
                              <span>{mode === 'class' ? (item.teacherName || '—') : item.className}</span>
                              {item.room && <small>{item.room}</small>}
                              {item.lessonGroupId && <small className="tt-double-label">{t.doubleLesson}</small>}
                            </>
                          ) : (
                            <span>{mode === 'class' ? t.addSlot : '—'}</span>
                          )}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {editingCell && (
        <div className="staff-modal-backdrop no-print" role="dialog" aria-modal="true">
          <form className="staff-modal" onSubmit={handleSaveSlot}>
            <div className="staff-modal-head">
              <h2>
                {t.editSlot} — {isAr ? TIMETABLE_DAYS.find((d) => d.id === editingCell.dayOfWeek)?.ar : TIMETABLE_DAYS.find((d) => d.id === editingCell.dayOfWeek)?.fr} ({activeTimeSlots.find((slot) => slot.id === editingCell.slotIndex)?.label})
              </h2>
              <button type="button" className="staff-btn-ghost" onClick={() => setEditingCell(null)}>{t.cancel}</button>
            </div>
            {slotError && <p className="student-import-feedback error" role="alert">{slotError}</p>}
            <div className="staff-form-grid">
              <label>
                <span>{t.subject}</span>
                <select
                  required
                  value={slotDraft.subjectName}
                  onChange={(e) => {
                    const subj = (data.subjects || []).find((s) => s.name === e.target.value)
                    setSlotDraft((d) => ({ ...d, subjectId: subj?.id || '', subjectName: e.target.value }))
                  }}
                >
                  <option value="">{t.chooseSubject}</option>
                  {(data.subjects || []).map((s) => (
                    <option key={s.id} value={s.name}>{s.name} ({s.code})</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t.teacher}</span>
                <select
                  value={slotDraft.teacherId}
                  onChange={(e) => {
                    const tch = (data.teachers || []).find((x) => x.id === e.target.value)
                    setSlotDraft((d) => ({ ...d, teacherId: e.target.value, teacherName: tch?.fullName || '' }))
                  }}
                >
                  <option value="">{t.chooseTeacher}</option>
                  {(data.teachers || []).map((tch) => (
                    <option key={tch.id} value={tch.id}>{tch.fullName}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t.duration}</span>
                <select
                  value={slotDraft.durationPeriods}
                  onChange={(event) => setSlotDraft((draft) => ({ ...draft, durationPeriods: Number(event.target.value) }))}
                >
                  <option value={1}>{t.singlePeriod}</option>
                  <option value={2} disabled={editingCell.slotIndex >= activeTimeSlots.length}>{t.doublePeriod}</option>
                </select>
              </label>
              <label className="full">
                <span>{t.room}</span>
                <input value={slotDraft.room} onChange={(e) => setSlotDraft((d) => ({ ...d, room: e.target.value }))} />
              </label>
            </div>
            <div className="staff-modal-actions">
              {editingCell.slot?.id && (
                <button type="button" className="staff-btn-secondary" style={{ color: 'var(--danger-text)', marginInlineEnd: 'auto' }} disabled={saving} onClick={handleDeleteSlot}>
                  {t.delete}
                </button>
              )}
              <button type="button" className="staff-btn-secondary" onClick={() => setEditingCell(null)}>{t.cancel}</button>
              <button type="submit" className="staff-btn-primary" disabled={saving}>{t.save}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
