import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const steps = [
  ['Welcome to NSSB', 'NSSB helps night-shift workers and administrators review the connected safety band data. Sign in or register as a Worker to begin.'],
  ['Connect your safety band', 'The ESP32 band sends its real sensor readings to the existing Firebase safety band feed. This app does not create sample sensor readings.'],
  ['Understand the dashboard', 'Review heart rate, movement, band wear and connection status. Readings appear only when the connected band sends them.'],
  ['SOS and emergency alerts', 'The dashboard displays SOS, fall and heart-rate alerts received from the band. Follow your workplace emergency process when an alert appears.'],
  ['Language and voice settings', 'Choose English, Telugu or Hindi from the language menu. Use Read aloud on an important safety result; voice support depends on your browser and device.'],
]

export default function Onboarding() {
  const { t } = useTranslation()
  const [step, setStep] = useState(0)
  const [open, setOpen] = useState(() => localStorage.getItem('nssb-onboarding-complete') !== 'true')

  useEffect(() => {
    const replay = () => { setStep(0); setOpen(true) }
    window.addEventListener('nssb:replay-onboarding', replay)
    return () => window.removeEventListener('nssb:replay-onboarding', replay)
  }, [])

  function finish() {
    localStorage.setItem('nssb-onboarding-complete', 'true')
    setOpen(false)
    setStep(0)
  }

  if (!open) return null
  const [title, description] = steps[step]
  return <div className="modal-backdrop onboarding-backdrop" role="presentation">
    <section className="onboarding-dialog" role="dialog" aria-modal="true" aria-labelledby="onboarding-title" aria-describedby="onboarding-description">
      <p className="eyebrow">{t('Step {{current}} of {{total}}', { current: step + 1, total: steps.length })}</p>
      <h2 id="onboarding-title">{t(title)}</h2>
      <p id="onboarding-description">{t(description)}</p>
      <div className="onboarding-progress" aria-hidden="true">{steps.map((_, index) => <span key={index} className={index === step ? 'is-current' : index < step ? 'is-complete' : ''}/>)}</div>
      <div className="onboarding-actions">
        <button type="button" className="button secondary" onClick={finish}>{t('Skip')}</button>
        <div>
          {step > 0 && <button type="button" className="button secondary" onClick={() => setStep(current => current - 1)}>{t('Back')}</button>}
          {step < steps.length - 1
            ? <button type="button" className="button primary" onClick={() => setStep(current => current + 1)}>{t('Next')}</button>
            : <button type="button" className="button primary" onClick={finish}>{t('Finish')}</button>}
        </div>
      </div>
    </section>
  </div>
}
