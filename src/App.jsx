import { useEffect, useRef, useState } from 'react'
import './App.css'
import Sidebar from './components/layout/Sidebar'
import Topbar from './components/layout/Topbar'
import Dashboard from './components/pages/Dashboard'
import Students from './components/pages/Students'
import Staff from './components/pages/Staff'
import Timetables from './components/pages/Timetables'
import Attendance from './components/pages/Attendance'
import Finance from './components/pages/Finance'
import Settings from './components/pages/Settings'
import Login from './components/pages/Login'
import { readInstitutionLogo } from './data/institutionLogo'
import { fetchCurrentUser, logoutCurrentUser } from './data/authApi'
import { fetchSettings, migrateLegacySettingsIfNeeded, updatePreferences } from './data/settingsApi'

const shellCopy = {
  ar: {
    school: 'المؤسسة التعليمية',
    admin: 'الإدارة',
    sidebar: { collapse: 'تصغير القائمة الجانبية', expand: 'توسيع القائمة الجانبية' },
    nav: {
      overview: 'نظرة عامة',
      students: 'التلاميذ',
      staff: 'الموظفون',
      timetables: 'جداول الحصص',
      attendance: 'الحضور و الغياب',
      'attendance-students': 'التلاميذ',
      'attendance-teachers': 'الأساتذة',
      'attendance-staff': 'الموظفين',
      finance: 'المالية والأداءات',
      settings: 'الإعدادات',
    },
    search: 'ابحث في المدرسة...',
  },
  fr: {
    school: 'Établissement scolaire',
    admin: 'Administration',
    sidebar: { collapse: 'Réduire la barre latérale', expand: 'Développer la barre latérale' },
    nav: {
      overview: 'Vue d’ensemble',
      students: 'Élèves',
      staff: 'Personnel',
      timetables: 'Emplois du temps',
      attendance: 'Présence & Absences',
      'attendance-students': 'Élèves',
      'attendance-teachers': 'Enseignants',
      'attendance-staff': 'Personnel',
      finance: 'Finances',
      settings: 'Paramètres',
    },
    search: 'Rechercher à l’école...',
  },
}

export default function App() {
  const [locale, setLocale] = useState('ar')
  const [activeNav, setActiveNav] = useState('overview')
  const [topSearch, setTopSearch] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('school-sidebar-collapsed') === 'true'
    } catch {
      return false
    }
  })
  const [institutionNames, setInstitutionNames] = useState({
    ar: shellCopy.ar.school,
    fr: shellCopy.fr.school,
  })
  const [institutionLogo, setInstitutionLogo] = useState(readInstitutionLogo)
  const [themeMode, setThemeMode] = useState(() => {
    try {
      return localStorage.getItem('school-theme-mode') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })
  const [themePalette, setThemePalette] = useState(() => {
    try {
      const saved = localStorage.getItem('school-theme-palette')
      return ['violet', 'blue', 'teal'].includes(saved) ? saved : 'blue'
    } catch {
      return 'blue'
    }
  })
  const [settingsLoadError, setSettingsLoadError] = useState('')
  const [currentUser, setCurrentUser] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)
  const persistedPreferences = useRef(null)
  const t = shellCopy[locale]
  const isAr = locale === 'ar'

  useEffect(() => {
    let active = true
    fetchCurrentUser()
      .then((user) => {
        if (active) setCurrentUser(user)
      })
      .finally(() => {
        if (active) setAuthChecked(true)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    fetchSettings(locale)
      .then((snapshot) => migrateLegacySettingsIfNeeded(snapshot, locale))
      .then((snapshot) => {
        if (!active) return
        setInstitutionNames({
          ar: snapshot.institution.nameAr,
          fr: snapshot.institution.nameFr,
        })
        setInstitutionLogo(snapshot.institutionLogo)
        setThemeMode(snapshot.preferences.themeMode)
        setThemePalette(snapshot.preferences.themePalette)
        persistedPreferences.current = JSON.stringify(snapshot.preferences)
        setSettingsLoadError('')
      })
      .catch((error) => {
        if (!active) return
        setSettingsLoadError(error.message)
      })
    return () => { active = false }
  }, [locale])

  useEffect(() => {
    document.documentElement.lang = locale
    document.documentElement.dir = isAr ? 'rtl' : 'ltr'
    document.title = 'LM EDU | School Management System'
  }, [locale, isAr])

  useEffect(() => {
    try {
      localStorage.setItem('school-sidebar-collapsed', String(sidebarCollapsed))
    } catch {
      // Keep the sidebar toggle usable for the current session.
    }
  }, [sidebarCollapsed])

  useEffect(() => {
    document.documentElement.dataset.theme = themeMode
    document.documentElement.dataset.accent = themePalette
    try {
      localStorage.setItem('school-theme-mode', themeMode)
      localStorage.setItem('school-theme-palette', themePalette)
    } catch {
      // Preferences remain active for this session when storage is unavailable.
    }
  }, [themeMode, themePalette])

  useEffect(() => {
    const serialized = JSON.stringify({ themeMode, themePalette })
    if (!persistedPreferences.current || persistedPreferences.current === serialized) return
    updatePreferences({ themeMode, themePalette }, locale)
      .then(() => {
        persistedPreferences.current = serialized
        setSettingsLoadError('')
      })
      .catch((error) => setSettingsLoadError(error.message))
  }, [themeMode, themePalette, locale])

  const toggleLocale = () => setLocale((current) => current === 'ar' ? 'fr' : 'ar')

  const handleLogout = async () => {
    await logoutCurrentUser()
    setCurrentUser(null)
    setActiveNav('overview')
  }

  if (!authChecked) {
    return null
  }

  if (!currentUser) {
    return (
      <Login
        locale={locale}
        toggleLocale={toggleLocale}
        schoolName={institutionNames[locale] || t.school}
        institutionLogo={institutionLogo}
        onLogin={(user) => setCurrentUser(user)}
      />
    )
  }

  return (
    <div className={sidebarCollapsed ? 'app-shell sidebar-collapsed' : 'app-shell'}>
      <Sidebar
        isAr={isAr}
        schoolName={institutionNames[locale] || t.school}
        institutionLogo={institutionLogo}
        sidebarCollapsed={sidebarCollapsed}
        setSidebarCollapsed={setSidebarCollapsed}
        activeNav={activeNav}
        setActiveNav={setActiveNav}
        onSearch={setTopSearch}
        menuOpen={menuOpen}
        setMenuOpen={setMenuOpen}
        userRole={currentUser.role}
        t={t}
      />
      <main className="main-content">
        <Topbar
          isAr={isAr}
          schoolName={institutionNames[locale] || t.school}
          activeNav={activeNav}
          setActiveNav={setActiveNav}
          onSearch={setTopSearch}
          menuOpen={menuOpen}
          setMenuOpen={setMenuOpen}
          toggleLocale={toggleLocale}
          currentUser={currentUser}
          onLogout={handleLogout}
          t={t}
        />
        {activeNav === 'settings'
          ? <Settings
              key={locale}
              locale={locale}
              isAr={isAr}
              userRole={currentUser.role}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
              themePalette={themePalette}
              setThemePalette={setThemePalette}
              institutionLogo={institutionLogo}
              setInstitutionLogo={setInstitutionLogo}
              setInstitutionNames={setInstitutionNames}
              settingsLoadError={settingsLoadError}
            />
          : activeNav === 'students'
            ? <Students locale={locale} isAr={isAr} userRole={currentUser.role} initialSearch={topSearch} />
            : activeNav === 'staff'
              ? <Staff locale={locale} userRole={currentUser.role} initialSearch={topSearch} />
              : activeNav === 'timetables'
                ? <Timetables locale={locale} />
                : activeNav === 'attendance' || activeNav === 'attendance-students' || activeNav === 'attendance-teachers' || activeNav === 'attendance-staff'
                  ? <Attendance
                      key={activeNav}
                      locale={locale}
                      initialSearch={topSearch}
                      initialTab={
                        activeNav === 'attendance-teachers'
                          ? 'teachers'
                          : activeNav === 'attendance-staff'
                            ? 'staff'
                            : 'students'
                      }
                    />
                  : activeNav === 'finance' && currentUser.role !== 'secretary'
                    ? <Finance locale={locale} />
                    : <Dashboard locale={locale} isAr={isAr} setActiveNav={setActiveNav} />}
      </main>
    </div>
  )
}
