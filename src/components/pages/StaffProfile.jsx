import { useState } from 'react'

export default function StaffProfile({
  profile,
  isAr,
  isSecretary,
  t,
  formatMoney,
  periodLabel,
  onBack,
  onEdit,
  onDeleteStaff,
  onToggleDoc,
  onUploadDocFile,
  onAddCustomDoc,
  onDeleteDoc,
  onAddAbsence,
  onDeleteAbsence,
  onPrintPayrollReceipt,
  onDeletePayrollEntry,
}) {
  const [profileTab, setProfileTab] = useState('info')
  const [customDocLabel, setCustomDocLabel] = useState('')
  const [absenceDraft, setAbsenceDraft] = useState(() => ({
    absenceDate: new Date().toISOString().slice(0, 10),
    absenceType: 'unjustified',
    hoursMissed: '',
    notes: '',
  }))

  const { member, documents, absences, payrollEntries } = profile
  const details = member.details || {}
  const receivedDocsCount = documents.filter((d) => d.status === 'received').length
  const totalWeeklyHours = (details.assignments || []).reduce((sum, a) => sum + Number(a.hours || 0), 0)
  const initials = String(member.fullName || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase()

  const submitCustomDoc = async (e) => {
    e.preventDefault()
    if (!customDocLabel.trim()) return
    await onAddCustomDoc(customDocLabel.trim())
    setCustomDocLabel('')
  }

  const submitAbsence = async (e) => {
    e.preventDefault()
    await onAddAbsence(absenceDraft)
    setAbsenceDraft((prev) => ({ ...prev, hoursMissed: '', notes: '' }))
  }

  return (
    <div className="staff-page no-print">
      <div className="staff-profile-topbar">
        <button type="button" className="staff-btn-secondary" onClick={onBack}>
          ‹ {t.backToStaff}
        </button>
      </div>

      <section className="staff-profile-hero">
        <div className="staff-profile-hero-main">
          <div className="staff-profile-avatar-lg" aria-hidden="true">{initials}</div>
          <div className="staff-profile-title">
            <small>{t.categories[member.category]}</small>
            <h1>{member.fullName}</h1>
            <div className="staff-profile-badges">
              {member.roleTitle && <span className="staff-hero-pill">{member.roleTitle}</span>}
              {member.cin && <span className="staff-hero-pill" dir="ltr">{member.cin}</span>}
              <span className={`staff-hero-pill ${member.status === 'active' ? 'is-active' : 'is-inactive'}`}>
                {t.statuses[member.status]}
              </span>
            </div>
          </div>
        </div>
        <div className="staff-profile-hero-actions">
          <button type="button" className="staff-hero-btn is-solid" onClick={() => onEdit(member)}>
            {t.edit}
          </button>
          {!isSecretary && (
            <button type="button" className="staff-hero-btn" onClick={() => onDeleteStaff(member.id)}>
              {t.delete}
            </button>
          )}
        </div>
      </section>

      <div className="staff-profile-kpis">
        <div className="staff-summary-tile tone-indigo">
          <div className="staff-summary-meta">
            <span>{t.profileTabs.documents}</span>
            <strong dir="ltr">{receivedDocsCount} / {documents.length}</strong>
          </div>
          <div className="staff-summary-icon" aria-hidden="true">📄</div>
        </div>
        <div className="staff-summary-tile tone-amber">
          <div className="staff-summary-meta">
            <span>{t.profileTabs.absences}</span>
            <strong dir="ltr">{absences.length}</strong>
          </div>
          <div className="staff-summary-icon" aria-hidden="true">📅</div>
        </div>
        {!isSecretary && (
          <div className="staff-summary-tile tone-emerald">
            <div className="staff-summary-meta">
              <span>{member.salaryType === 'hourly' ? t.form.baseSalaryHourly : t.form.baseSalaryMonthly}</span>
              <strong><bdi dir="ltr">{formatMoney(member.baseSalary)}</bdi> {t.currency}</strong>
            </div>
            <div className="staff-summary-icon" aria-hidden="true">💳</div>
          </div>
        )}
        <div className="staff-summary-tile tone-purple">
          <div className="staff-summary-meta">
            <span>{details.assignments?.length ? (isAr ? 'الأقسام / الساعات' : 'Classes / Heures') : t.form.hireDate}</span>
            <strong>
              {details.assignments?.length
                ? `${details.assignments.length} (${totalWeeklyHours} ${isAr ? 'س' : 'h'})`
                : (member.hireDate || '—')}
            </strong>
          </div>
          <div className="staff-summary-icon" aria-hidden="true">{details.assignments?.length ? '🏫' : '📆'}</div>
        </div>
      </div>

      <div className="profile-tabs" role="tablist">
        {['info', 'documents', 'absences', ...(!isSecretary ? ['payroll'] : [])].map((tabKey) => (
          <button
            key={tabKey}
            type="button"
            role="tab"
            aria-selected={profileTab === tabKey}
            className={`profile-tab${profileTab === tabKey ? ' is-active' : ''}`}
            onClick={() => setProfileTab(tabKey)}
          >
            {t.profileTabs[tabKey]}
          </button>
        ))}
      </div>

      {profileTab === 'info' && (
        <section className="staff-card">
          <div className="staff-profile-details">
            <div className="staff-detail-tile"><span>{t.cols.category}</span><strong>{t.categories[member.category]}</strong></div>
            <div className="staff-detail-tile"><span>{t.cols.roleTitle}</span><strong>{member.roleTitle || '—'}</strong></div>
            <div className="staff-detail-tile"><span>{t.cols.cin}</span><strong dir="ltr">{member.cin || '—'}</strong></div>
            <div className="staff-detail-tile"><span>{t.cols.phone}</span><strong dir="ltr">{member.phone || '—'}</strong></div>
            <div className="staff-detail-tile"><span>{t.form.hireDate}</span><strong dir="ltr">{member.hireDate || '—'}</strong></div>
            {(details.degree || details.address || details.email) && (
              <>
                {details.degree && <div className="staff-detail-tile"><span>{isAr ? 'الشهادة المحصل عليها' : 'Diplôme'}</span><strong>{details.degree}</strong></div>}
                {details.address && <div className="staff-detail-tile"><span>{isAr ? 'العنوان' : 'Adresse'}</span><strong>{details.address}</strong></div>}
                {details.email && <div className="staff-detail-tile"><span>{isAr ? 'الإيميل' : 'E-mail'}</span><strong dir="ltr">{details.email}</strong></div>}
              </>
            )}

            {member.category === 'driver' && (
              <>
                <div className="staff-detail-tile"><span>{isAr ? 'رقم الحافلة / الخط' : 'N° Bus / Ligne'}</span><strong>{details.busNumber || '—'}</strong></div>
                <div className="staff-detail-tile"><span>{isAr ? 'رقم رخصة السياقة' : 'N° Permis'}</span><strong dir="ltr">{details.licenseNumber || '—'}</strong></div>
                <div className="staff-detail-tile"><span>{isAr ? 'انتهاء الرخصة' : 'Expiration permis'}</span><strong dir="ltr">{details.licenseExpiry || '—'}</strong></div>
              </>
            )}

            {member.category === 'bus_assistant' && (
              <>
                <div className="staff-detail-tile"><span>{isAr ? 'رقم الحافلة / الخط' : 'N° Bus / Ligne'}</span><strong>{details.busNumber || '—'}</strong></div>
                <div className="staff-detail-tile"><span>{isAr ? 'فترة المرافقة' : 'Créneau'}</span><strong>{details.shift || '—'}</strong></div>
              </>
            )}

            {member.category === 'agent' && (
              <>
                <div className="staff-detail-tile"><span>{isAr ? 'المهمة' : 'Fonction'}</span><strong>{details.taskArea || '—'}</strong></div>
                <div className="staff-detail-tile"><span>{isAr ? 'فترة العمل' : 'Horaire'}</span><strong>{details.shift || '—'}</strong></div>
              </>
            )}

            {member.category === 'administrator' && (
              <>
                <div className="staff-detail-tile"><span>{isAr ? 'المنصب' : 'Poste'}</span><strong>{details.position || '—'}</strong></div>
                <div className="staff-detail-tile"><span>{isAr ? 'المصلحة' : 'Service'}</span><strong>{details.department || '—'}</strong></div>
              </>
            )}

            {!isSecretary && (
              <>
                <div className="staff-detail-tile">
                  <span>{member.salaryType === 'hourly' ? t.form.baseSalaryHourly : t.form.baseSalaryMonthly}</span>
                  <strong><bdi dir="ltr">{formatMoney(member.baseSalary)}</bdi> {t.currency}</strong>
                </div>
                <div className="staff-detail-tile"><span>{t.form.paymentMethod}</span><strong>{t.methods[member.paymentMethod] || '—'}</strong></div>
                {member.bankRib && (
                  <div className="staff-detail-tile"><span>{t.form.bankRib}</span><strong dir="ltr">{member.bankRib}</strong></div>
                )}
                {member.cnssNumber && (
                  <div className="staff-detail-tile"><span>{t.form.cnssNumber}</span><strong dir="ltr">{member.cnssNumber}</strong></div>
                )}
              </>
            )}
          </div>

          {details.assignments?.length > 0 && (
            <div className="staff-assignments-box">
              <div className="staff-assignments-head">
                <strong>{isAr ? 'الأقسام المسندة وعدد الساعات الأسبوعية' : 'Classes assignées et volume horaire'}</strong>
                <span className="staff-assignments-total">
                  {isAr ? 'المجموع:' : 'Total :'} {details.assignments.reduce((s, a) => s + Number(a.hours || 0), 0)} {isAr ? 'ساعة' : 'h'}
                </span>
              </div>
              <div className="staff-assignments-grid">
                {details.assignments.map((a) => (
                  <div key={a.classId} className="staff-assignment-item is-selected">
                    <strong>{a.className}</strong>
                    <span className="staff-badge is-blue">{a.hours} {isAr ? 'ساعة/أسبوع' : 'h/sem'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {member.notes && (
            <div className="staff-detail-tile"><span>{t.form.notes}</span><strong>{member.notes}</strong></div>
          )}
        </section>
      )}

      {profileTab === 'documents' && (
        <section className="staff-card">
          <div className="student-documents-list">
            {documents.map((doc) => (
              <div key={doc.id} className="student-document-row">
                <div>
                  <strong>{doc.label}</strong>
                  {doc.fileName && <small> ({doc.fileName})</small>}
                </div>
                <div className="staff-row-actions">
                  <button
                    type="button"
                    className={doc.status === 'received' ? 'is-primary' : ''}
                    onClick={() => onToggleDoc(doc)}
                  >
                    {doc.status === 'received' ? `${t.docs.received} ✓` : t.docs.missing}
                  </button>
                  <label className="staff-btn-secondary" style={{ height: 32, padding: '0 10px', fontSize: '0.8rem', cursor: 'pointer' }}>
                    {t.docs.upload}
                    <input
                      type="file"
                      hidden
                      onChange={(e) => onUploadDocFile(doc, e.target.files?.[0])}
                    />
                  </label>
                  {doc.fileData && (
                    <a href={doc.fileData} download={doc.fileName || doc.label}>
                      {t.docs.view}
                    </a>
                  )}
                  {doc.documentType === 'other' && (
                    <button type="button" className="is-delete" onClick={() => onDeleteDoc(doc.id)}>{t.delete}</button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <form className="staff-toolbar" onSubmit={submitCustomDoc}>
            <input
              className="staff-search-input"
              placeholder={t.docs.addCustomPlaceholder}
              value={customDocLabel}
              onChange={(e) => setCustomDocLabel(e.target.value)}
            />
            <button type="submit" className="staff-btn-primary">{t.docs.addCustomBtn}</button>
          </form>
        </section>
      )}

      {profileTab === 'absences' && (
        <section className="staff-card">
          <form className="staff-absence-form" onSubmit={submitAbsence}>
            <label>
              <span>{t.absences.date}</span>
              <input
                type="date"
                value={absenceDraft.absenceDate}
                onChange={(e) => setAbsenceDraft((d) => ({ ...d, absenceDate: e.target.value }))}
                required
              />
            </label>
            <label>
              <span>{t.absences.type}</span>
              <select
                value={absenceDraft.absenceType}
                onChange={(e) => setAbsenceDraft((d) => ({ ...d, absenceType: e.target.value }))}
              >
                <option value="unjustified">{t.absenceTypes.unjustified}</option>
                <option value="justified">{t.absenceTypes.justified}</option>
                <option value="late">{t.absenceTypes.late}</option>
              </select>
            </label>
            <label>
              <span>{t.absences.hours}</span>
              <input
                type="number"
                min="0"
                step="0.5"
                dir="ltr"
                value={absenceDraft.hoursMissed}
                onChange={(e) => setAbsenceDraft((d) => ({ ...d, hoursMissed: e.target.value }))}
              />
            </label>
            <label>
              <span>{t.absences.notes}</span>
              <input
                value={absenceDraft.notes}
                onChange={(e) => setAbsenceDraft((d) => ({ ...d, notes: e.target.value }))}
              />
            </label>
            <button type="submit" className="staff-btn-primary">{t.absences.add}</button>
          </form>

          {absences.length === 0 ? (
            <p className="student-document-empty">{t.empty}</p>
          ) : (
            <div className="staff-table-wrap">
              <table className="staff-table">
                <thead>
                  <tr>
                    <th>{t.absences.date}</th>
                    <th>{t.absences.type}</th>
                    <th>{t.absences.hours}</th>
                    <th>{t.absences.notes}</th>
                    <th>{t.cols.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {absences.map((ab) => (
                    <tr key={ab.id}>
                      <td dir="ltr">{ab.absenceDate}</td>
                      <td>
                        <span className={`staff-badge ${ab.absenceType === 'justified' ? 'is-green' : ab.absenceType === 'late' ? 'is-amber' : 'is-red'}`}>
                          {t.absenceTypes[ab.absenceType]}
                        </span>
                      </td>
                      <td dir="ltr">{ab.hoursMissed || '—'}</td>
                      <td>{ab.notes || '—'}</td>
                      <td>
                        <div className="staff-row-actions">
                          <button type="button" className="is-delete" onClick={() => onDeleteAbsence(ab.id)}>{t.delete}</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {profileTab === 'payroll' && !isSecretary && (
        <section className="staff-card">
          {payrollEntries.length === 0 ? (
            <p className="student-document-empty">{t.empty}</p>
          ) : (
            <div className="staff-table-wrap">
              <table className="staff-table">
                <thead>
                  <tr>
                    <th>{t.payroll.paidAt}</th>
                    <th>{t.cols.category}</th>
                    <th>{t.payroll.amount}</th>
                    <th>{t.payroll.method}</th>
                    <th>{t.payroll.reference}</th>
                    <th>{t.cols.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {payrollEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td dir="ltr">{entry.paidAt}</td>
                      <td>{periodLabel(entry.periodKey)} · {entry.entryType === 'advance' ? t.payroll.advanceTypeLabel : t.payroll.salaryTypeLabel}</td>
                      <td><strong><bdi dir="ltr">{formatMoney(entry.amountPaid)}</bdi> {t.currency}</strong></td>
                      <td>{t.methods[entry.paymentMethod]}</td>
                      <td dir="ltr">{entry.reference || '—'}</td>
                      <td>
                        <div className="staff-row-actions">
                          <button type="button" onClick={() => onPrintPayrollReceipt(entry)}>{t.payroll.print}</button>
                          <button type="button" className="is-delete" onClick={() => onDeletePayrollEntry(entry.id)}>{t.delete}</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
