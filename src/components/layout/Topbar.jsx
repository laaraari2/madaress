import { useState } from 'react'
import Icon from '../ui/Icon'
import './Topbar.css'

export default function Topbar({
  isAr,
  schoolName,
  activeNav,
  setActiveNav,
  onSearch,
  menuOpen,
  setMenuOpen,
  toggleLocale,
  currentUser,
  onLogout,
  t,
}) {
  const [search, setSearch] = useState('')
  const titles = {
    ar: {
      overview: 'نظرة عامة',
      students: 'التلاميذ',
      staff: 'الموظفون',
      timetables: 'جداول الحصص',
      attendance: 'الحضور والغياب',
      'attendance-students': 'حضور التلاميذ',
      'attendance-teachers': 'حضور الأساتذة',
      'attendance-staff': 'حضور الموظفين',
      finance: 'المالية والأداءات',
      settings: 'الإعدادات',
    },
    fr: {
      overview: 'Vue d’ensemble',
      students: 'Élèves',
      staff: 'Personnel',
      timetables: 'Emplois du temps',
      attendance: 'Présence et absences',
      'attendance-students': 'Présence des élèves',
      'attendance-teachers': 'Présence des enseignants',
      'attendance-staff': 'Présence du personnel',
      finance: 'Finances et paiements',
      settings: 'Paramètres',
    },
  }
  const currentTitle = (isAr ? titles.ar : titles.fr)[activeNav]

  const submitSearch = (event) => {
    event.preventDefault()
    const query = search.trim()
    if (!query) return
    setActiveNav('students')
    onSearch?.(query)
    window.dispatchEvent(new CustomEvent('student-search', { detail: query }))
  }

  return (
    <header className="topbar">
      <button
        className="icon-button menu-button"
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-expanded={menuOpen}
        aria-controls="app-sidebar"
        aria-label={menuOpen
          ? (isAr ? 'إغلاق القائمة' : 'Fermer le menu')
          : (isAr ? 'فتح القائمة' : 'Ouvrir le menu')}
      >
        <Icon name="menu" />
      </button>
      <div className="topbar-context">
        <div className="topbar-brand" aria-label="LM EDU">
          <span className="topbar-brand-mark" aria-hidden="true">LM</span>
          <span className="topbar-brand-copy">
            <strong>LM EDU</strong>
            <small>Smart Education Management</small>
          </span>
        </div>
        <div className="topbar-page-meta" aria-label={isAr ? 'الموقع الحالي' : 'Emplacement actuel'}>
          <strong>{currentTitle}</strong>
          <span>{schoolName}</span>
        </div>
      </div>
      <form className="search-box" role="search" onSubmit={submitSearch}>
        <Icon name="search" size={18} />
        <input value={search} onChange={(event) => setSearch(event.target.value)} aria-label={t.search} placeholder={t.search} />
      </form>
      <div className="top-actions">
        {currentUser && (
          <div className="topbar-user">
            <span className="topbar-user-role">
              {isAr ? currentUser.displayNameAr : currentUser.displayNameFr}
            </span>
            <button
              className="topbar-logout"
              type="button"
              onClick={onLogout}
              title={isAr ? 'تسجيل الخروج' : 'Déconnexion'}
            >
              {isAr ? 'خروج' : 'Quitter'}
            </button>
          </div>
        )}
        <button className="locale-toggle" type="button" onClick={toggleLocale} aria-label={isAr ? 'Changer en français' : 'Switch to Arabic'}>
          <span className={isAr ? 'selected' : ''}>ع</span>
          <span className={!isAr ? 'selected' : ''}>FR</span>
        </button>
      </div>
    </header>
  )
}
