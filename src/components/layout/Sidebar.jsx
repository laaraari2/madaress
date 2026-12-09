import { useState } from 'react'
import Icon from '../ui/Icon'
import './Sidebar.css'

export default function Sidebar({
  isAr,
  schoolName,
  institutionLogo,
  sidebarCollapsed,
  setSidebarCollapsed,
  activeNav,
  setActiveNav,
  menuOpen,
  setMenuOpen,
  userRole = 'director',
  t,
}) {
  const [attendanceOpen, setAttendanceOpen] = useState(
    () => activeNav === 'attendance-students' || activeNav === 'attendance-teachers' || activeNav === 'attendance-staff',
  )
  const navKeys = userRole === 'secretary'
    ? ['overview', 'students', 'staff', 'timetables', 'attendance', 'settings']
    : ['overview', 'students', 'staff', 'timetables', 'attendance', 'finance', 'settings']
  const collapseArrowRotated = isAr ? sidebarCollapsed : !sidebarCollapsed
  const isAttendanceActive = activeNav === 'attendance'
    || activeNav === 'attendance-students'
    || activeNav === 'attendance-teachers'
    || activeNav === 'attendance-staff'
  const showAttendanceSub = attendanceOpen

  return (
    <>
      <aside id="app-sidebar" className={`sidebar ${menuOpen ? 'sidebar-open' : ''} ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        <div className="brand">
          <div className="institution-brand">
            <div className={institutionLogo ? 'institution-mark has-logo' : 'institution-mark'} aria-hidden="true">
              {institutionLogo
                ? <img src={institutionLogo} alt="" />
                : <Icon name="grid" size={18} />}
            </div>
            <strong title={schoolName || t.school}>{schoolName || t.school}</strong>
          </div>
          <button
            className="icon-button sidebar-collapse"
            type="button"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            aria-label={sidebarCollapsed ? t.sidebar.expand : t.sidebar.collapse}
            title={sidebarCollapsed ? t.sidebar.expand : t.sidebar.collapse}
            aria-expanded={!sidebarCollapsed}
          >
            <span className={collapseArrowRotated ? 'sidebar-collapse-icon rotated' : 'sidebar-collapse-icon'}>
              <Icon name="arrow" size={18} />
            </span>
          </button>
          <button
            className="icon-button sidebar-close"
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label={isAr ? 'إغلاق القائمة' : 'Fermer le menu'}
          >
            <Icon name="close" />
          </button>
        </div>

        <nav className="main-nav" aria-label={isAr ? 'التنقل الرئيسي' : 'Navigation principale'}>
          {navKeys.map((key) => {
            if (key === 'attendance') {
              return (
                <div key={key}>
                  <button
                    className={isAttendanceActive ? 'nav-item active' : 'nav-item'}
                    onClick={() => {
                      if (sidebarCollapsed) {
                        setSidebarCollapsed(false)
                        setAttendanceOpen(true)
                      } else {
                        setAttendanceOpen((prev) => !prev)
                      }
                    }}
                    aria-expanded={showAttendanceSub}
                    aria-label={t.nav[key]}
                    title={sidebarCollapsed ? t.nav[key] : undefined}
                    type="button"
                    style={{ width: '100%' }}
                  >
                    <Icon name="check" />
                    <span>{t.nav[key]}</span>
                    <small className={showAttendanceSub ? 'nav-chevron is-open' : 'nav-chevron'} aria-hidden="true">▾</small>
                  </button>
                  {showAttendanceSub && (
                    <div className="nav-submenu">
                      <button
                        type="button"
                        className={activeNav === 'attendance-students' ? 'nav-subitem active' : 'nav-subitem'}
                        onClick={() => { setActiveNav('attendance-students'); setMenuOpen(false) }}
                      >
                        • {t.nav['attendance-students']}
                      </button>
                      <button
                        type="button"
                        className={activeNav === 'attendance-teachers' ? 'nav-subitem active' : 'nav-subitem'}
                        onClick={() => { setActiveNav('attendance-teachers'); setMenuOpen(false) }}
                      >
                        • {t.nav['attendance-teachers']}
                      </button>
                      <button
                        type="button"
                        className={activeNav === 'attendance-staff' ? 'nav-subitem active' : 'nav-subitem'}
                        onClick={() => { setActiveNav('attendance-staff'); setMenuOpen(false) }}
                      >
                        • {t.nav['attendance-staff']}
                      </button>
                    </div>
                  )}
                </div>
              )
            }
            return (
              <button
                key={key}
                className={activeNav === key ? 'nav-item active' : 'nav-item'}
                onClick={() => { setActiveNav(key); setMenuOpen(false) }}
                aria-label={t.nav[key]}
                title={sidebarCollapsed ? t.nav[key] : undefined}
                type="button"
              >
                <Icon name={
                  key === 'overview'
                    ? 'grid'
                    : key === 'students'
                      ? 'users'
                      : key === 'staff'
                        ? 'teacher'
                        : key === 'timetables'
                          ? 'calendar'
                          : key === 'finance'
                            ? 'wallet'
                            : 'settings'
                } />
                <span>{t.nav[key]}</span>
              </button>
            )
          })}
        </nav>
        <footer className="sidebar-footer" aria-label="Powered by LM EDU">
          <span className="sidebar-footer-mark" title="Powered by LM EDU" aria-hidden="true">LM</span>
          <span className="sidebar-footer-copy"><small>Powered by</small><strong>LM EDU</strong></span>
        </footer>
      </aside>

      {menuOpen && <button className="scrim" aria-label={isAr ? 'إغلاق القائمة' : 'Fermer le menu'} onClick={() => setMenuOpen(false)} />}
    </>
  )
}
