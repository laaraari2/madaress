import { useEffect, useMemo, useState } from 'react'
import Icon from '../ui/Icon'
import { fetchSettings } from '../../data/settingsApi'
import { fetchStudents } from '../../data/studentsApi'
import './Dashboard.css'

const copy = {
  ar: {
    welcome: 'مرحباً بكم في', year: 'السنة الدراسية', students: 'إجمالي التلاميذ',
    active: 'التسجيلات النشطة', pending: 'تسجيلات قيد المراجعة', missing: 'وثائق ناقصة',
    distribution: 'توزيع التلاميذ حسب القسم', distributionHint: 'التوزيع الحالي للسنة الدراسية',
    followUp: 'المتابعة والإجراءات', followUpHint: 'حالات تحتاج إلى مراجعة',
    recent: 'آخر التلاميذ المسجلين', viewAll: 'عرض الكل', settings: 'الإعدادات',
    loading: 'جارٍ تحميل بيانات لوحة القيادة...', error: 'تعذر تحميل بيانات لوحة القيادة',
    emptyStudents: 'لا يوجد تلاميذ مسجلون بعد.', emptyFollow: 'لا توجد حالات تحتاج إلى متابعة.',
    unassigned: 'نوع التسجيل غير محدد', pendingStatus: 'قيد المراجعة',
    missingDocuments: 'وثائق ناقصة', activeStatus: 'نشط',
    tableStudent: 'التلميذ', tableClass: 'القسم', tableStatus: 'الحالة', tableDate: 'تاريخ التسجيل',
  },
  fr: {
    welcome: 'Bienvenue à', year: 'Année scolaire', students: 'Total des élèves',
    active: 'Inscriptions actives', pending: 'Inscriptions à revoir', missing: 'Documents manquants',
    distribution: 'Répartition des élèves par classe', distributionHint: 'Répartition de l’année en cours',
    followUp: 'Suivi et actions', followUpHint: 'Dossiers nécessitant une revue',
    recent: 'Derniers élèves inscrits', viewAll: 'Voir tout', settings: 'Paramètres',
    loading: 'Chargement du tableau de bord...', error: 'Impossible de charger les données du tableau de bord',
    emptyStudents: 'Aucun élève inscrit pour le moment.', emptyFollow: 'Aucun dossier ne nécessite de suivi.',
    unassigned: 'Type d’inscription non défini', pendingStatus: 'À revoir',
    missingDocuments: 'Documents manquants', activeStatus: 'Actif',
    tableStudent: 'Élève', tableClass: 'Classe', tableStatus: 'Statut', tableDate: 'Date d’inscription',
  },
}

function initials(student) {
  return `${student.firstName?.charAt(0) || ''}${student.surname?.charAt(0) || ''}`.toUpperCase()
}

export default function Dashboard({ locale, isAr, setActiveNav }) {
  const t = copy[locale]
  const [settings, setSettings] = useState(null)
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([fetchSettings(locale), fetchStudents(locale)])
      .then(([snapshot, studentRows]) => {
        if (!active) return
        setSettings(snapshot)
        setStudents(studentRows)
      })
      .catch((requestError) => {
        if (!active) return
        setError(requestError.message)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [locale])

  const metrics = useMemo(() => {
    const activeCount = students.filter((student) => student.status === 'active').length
    const pendingCount = students.filter((student) => student.status === 'pending').length
    const missingCount = students.reduce((sum, student) => sum + (Number(student.missingDocumentsCount) || 0), 0)
    return [
      { label: t.students, value: students.length, icon: 'users', tone: 'violet' },
      { label: t.active, value: activeCount, icon: 'check', tone: 'teal' },
      { label: t.pending, value: pendingCount, icon: 'calendar', tone: 'amber' },
      { label: t.missing, value: missingCount, icon: 'calendar', tone: 'blue' },
    ]
  }, [students, t])

  const distribution = useMemo(() => {
    const counts = new Map()
    students.forEach((student) => {
      const name = student.className || (isAr ? 'غير محدد' : 'Non définie')
      counts.set(name, (counts.get(name) || 0) + 1)
    })
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [students, isAr])

  const followUp = useMemo(() => students.filter((student) =>
    student.status === 'pending'
    || student.registrationType === 'unassigned'
    || (Number(student.missingDocumentsCount) || 0) > 0
  ).slice(0, 5), [students])

  const recentStudents = useMemo(() => [...students]
    .filter((student) => student.createdAt)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 6), [students])

  const institutionName = settings?.institution ? (isAr ? settings.institution.nameAr : settings.institution.nameFr) : ''
  const academicYear = settings?.institution?.academicYear || ''
  const dateLabel = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-MA' : 'fr-FR', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  }).format(new Date())
  const maxDistribution = distribution.length ? Math.max(...distribution.map(([, count]) => count)) : 1
  const formatName = (student) => [student.firstName, student.surname].filter(Boolean).join(' ')
  const formatDate = (value) => value
    ? new Intl.DateTimeFormat(locale === 'ar' ? 'ar-MA' : 'fr-FR', { day: 'numeric', month: 'short' }).format(new Date(value))
    : ''
  const reasonFor = (student) => {
    if (student.status === 'pending') return t.pendingStatus
    if (student.registrationType === 'unassigned') return t.unassigned
    return t.missingDocuments
  }

  return (
    <div className="dashboard">
      {loading ? (
        <div className="dashboard-state" role="status">{t.loading}</div>
      ) : error ? (
        <div className="dashboard-state dashboard-error" role="alert">
          <Icon name="close" size={22} />
          <span><strong>{t.error}</strong><small>{error}</small></span>
        </div>
      ) : (
        <>
          <section className="welcome-banner">
            <div className="welcome-identity">
              <div className={settings?.institutionLogo ? 'welcome-institution-mark has-logo' : 'welcome-institution-mark'} aria-hidden="true">
                {settings?.institutionLogo
                  ? <img src={settings.institutionLogo} alt="" />
                  : <Icon name="grid" size={24} />}
              </div>
              <div className="welcome-copy">
                <p>LM EDU · Smart Education Management</p>
                <h1>{institutionName}</h1>
                <div className="welcome-meta">
                  <span><Icon name="calendar" size={16} />{t.year} · {academicYear}</span>
                  <span>{dateLabel}</span>
                </div>
              </div>
            </div>
            <div className="welcome-actions">
              <button type="button" onClick={() => setActiveNav('students')}><Icon name="users" size={17} />{t.students}</button>
              <button type="button" onClick={() => setActiveNav('settings')}><Icon name="settings" size={17} />{t.settings}</button>
            </div>
          </section>

          <section className="metrics-grid" aria-label={isAr ? 'مؤشرات رئيسية' : 'Indicateurs principaux'}>
            {metrics.map((metric) => (
              <article className={`metric-card tone-${metric.tone}`} key={metric.label}>
                <div className="metric-icon"><Icon name={metric.icon} size={20} /></div>
                <div><span>{metric.label}</span><strong>{metric.value}</strong></div>
              </article>
            ))}
          </section>

          <section className="dashboard-main-grid">
            <article className="panel distribution-panel">
              <div className="panel-heading"><div><h2>{t.distribution}</h2><p>{t.distributionHint}</p></div></div>
              {distribution.length ? (
                <div className="distribution-chart" role="img" aria-label={t.distribution}>
                  {distribution.map(([name, count]) => (
                    <div className="distribution-row" key={name}>
                      <span className="distribution-name" title={name}>{name}</span>
                      <div className="distribution-track"><i style={{ width: `${Math.max(8, (count / maxDistribution) * 100)}%` }} /></div>
                      <strong>{count}</strong>
                    </div>
                  ))}
                </div>
              ) : <div className="panel-empty">{t.emptyStudents}</div>}
            </article>

            <article className="panel follow-panel">
              <div className="panel-heading"><div><h2>{t.followUp}</h2><p>{t.followUpHint}</p></div><span className="follow-count">{followUp.length}</span></div>
              {followUp.length ? (
                <div className="follow-list">
                  {followUp.map((student) => (
                    <button className="follow-row" type="button" key={student.id} onClick={() => setActiveNav('students')}>
                      <span className="student-avatar">{initials(student)}</span>
                      <span className="follow-info"><strong>{formatName(student)}</strong><small>{reasonFor(student)}</small></span>
                      <Icon name="arrow" size={16} />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="panel-empty follow-empty"><span className="empty-check"><Icon name="check" size={18} /></span>{t.emptyFollow}</div>
              )}
            </article>
          </section>

          <section className="panel students-panel">
            <div className="panel-heading">
              <h2>{t.recent}</h2>
              <button className="text-button" type="button" onClick={() => setActiveNav('students')}>{t.viewAll}<Icon name="arrow" size={15} /></button>
            </div>
            {recentStudents.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>{t.tableStudent}</th><th>{t.tableClass}</th><th>{t.tableStatus}</th><th>{t.tableDate}</th></tr></thead>
                  <tbody>
                    {recentStudents.map((student) => (
                      <tr key={student.id}>
                        <td><div className="student-cell"><span className="student-avatar">{initials(student)}</span><strong>{formatName(student)}</strong></div></td>
                        <td>{student.className || '—'}</td>
                        <td><span className={`status-pill ${student.status}`}>{student.status === 'pending' ? t.pendingStatus : t.activeStatus}</span></td>
                        <td>{formatDate(student.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="panel-empty">{t.emptyStudents}</div>}
          </section>
        </>
      )}
    </div>
  )
}
