import { useEffect, useState } from 'react'
import { fetchAuthUsers, loginWithPin } from '../../data/authApi'
import Icon from '../ui/Icon'
import './Login.css'

const copy = {
  ar: {
    eyebrow: 'بوابة الولوج الآمن',
    title: 'تسجيل الدخول إلى النظام',
    subtitle: 'اختر حسابك وأدخل الرمز السري للمتابعة.',
    selectRole: 'اختر الحساب',
    pinLabel: 'الرمز السري (PIN)',
    pinPlaceholder: 'أدخل الرمز السري',
    pinHint: 'الرمز الافتراضي الأولي: 1234',
    submit: 'دخول',
    submitting: 'جاري التحقق...',
    loadError: 'تعذر تحميل قائمة الحسابات.',
    invalidPin: 'الرمز السري غير صحيح.',
    roles: {
      director: 'صلاحيات كاملة لإدارة المدرسة والإعدادات والمالية.',
      accountant: 'تدبير الأداءات، التوصيلات، الرسوم والخدمات.',
      secretary: 'تدبير التلاميذ، التسجيل الأولي والوثائق (بدون بيانات مالية).',
    },
  },
  fr: {
    eyebrow: 'Accès sécurisé',
    title: 'Connexion au système',
    subtitle: 'Sélectionnez votre compte et saisissez votre code PIN.',
    selectRole: 'Choisir un compte',
    pinLabel: 'Code PIN',
    pinPlaceholder: 'Saisissez votre code PIN',
    pinHint: 'Code initial par défaut : 1234',
    submit: 'Se connecter',
    submitting: 'Vérification...',
    loadError: 'Impossible de charger les comptes.',
    invalidPin: 'Code PIN invalide.',
    roles: {
      director: 'Accès complet à l’établissement, aux paramètres et aux finances.',
      accountant: 'Gestion des paiements, reçus, tarifs et services.',
      secretary: 'Gestion des élèves, pré-inscriptions et documents (sans données financières).',
    },
  },
}

export default function Login({ locale, toggleLocale, schoolName, institutionLogo, onLogin }) {
  const t = copy[locale] || copy.ar
  const [users, setUsers] = useState([])
  const [selectedUsername, setSelectedUsername] = useState('')
  const [pin, setPin] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetchAuthUsers()
      .then((list) => {
        if (!active) return
        setUsers(list)
        if (list.length) setSelectedUsername(list[0].username)
      })
      .catch(() => {
        if (active) setError(t.loadError)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [t.loadError])

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!selectedUsername || !pin.trim()) return
    setSubmitting(true)
    setError('')
    try {
      const user = await loginWithPin(selectedUsername, pin.trim())
      onLogin(user)
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : t.invalidPin)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-top">
          <div className="login-brand">
            <div className={`login-logo${institutionLogo ? ' has-logo' : ''}`}>
              {institutionLogo ? <img src={institutionLogo} alt="" /> : <Icon name="users" size={22} />}
            </div>
            <div>
              <strong>{schoolName}</strong>
              <small>LM EDU · School Management System</small>
            </div>
          </div>
          <button className="locale-toggle" type="button" onClick={toggleLocale}>
            <span className={locale === 'ar' ? 'selected' : ''}>AR</span>
            <span className={locale === 'fr' ? 'selected' : ''}>FR</span>
          </button>
        </div>

        <div className="login-header">
          <p className="login-eyebrow">{t.eyebrow}</p>
          <h1>{t.title}</h1>
          <p className="login-subtitle">{t.subtitle}</p>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-roles-label">{t.selectRole}</div>
          {loading ? (
            <div className="login-loading">...</div>
          ) : (
            <div className="login-roles">
              {users.map((user) => {
                const selected = user.username === selectedUsername
                return (
                  <button
                    key={user.id}
                    type="button"
                    className={`login-role-card${selected ? ' is-selected' : ''}`}
                    onClick={() => { setSelectedUsername(user.username); setError('') }}
                  >
                    <div className="login-role-head">
                      <strong>{locale === 'fr' ? user.displayNameFr : user.displayNameAr}</strong>
                      <span className="login-role-check">{selected ? '✓' : ''}</span>
                    </div>
                    <small>{t.roles[user.role] || ''}</small>
                  </button>
                )
              })}
            </div>
          )}

          <label className="login-pin-field">
            <span>{t.pinLabel}</span>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              dir="ltr"
              required
              placeholder={t.pinPlaceholder}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
            <small className="login-pin-hint">{t.pinHint}</small>
          </label>

          {error && <p className="login-error" role="alert">{error}</p>}

          <button className="login-submit" type="submit" disabled={submitting || loading || !selectedUsername}>
            {submitting ? t.submitting : t.submit}
          </button>
        </form>
      </div>
    </div>
  )
}
