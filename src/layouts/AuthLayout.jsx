import { ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import LanguageSwitcher from '../components/LanguageSwitcher'

export default function AuthLayout({ children }) {
  const { t } = useTranslation()
  return <main className="auth-layout">
    <section className="auth-aside">
      <div className="brand"><span className="brand-icon"><ShieldCheck/></span><span>Night Shift<span className="brand-light">Safety Band</span></span></div>
      <div className="aside-copy"><p className="eyebrow">{t('WORKER SAFETY PLATFORM')}</p><h1>{t('Every shift.')}<br/>{t('Every worker.')}<br/><span>{t('Looked after.')}</span></h1><p>{t('Real-time visibility for the people working when the world sleeps.')}</p></div>
      <p className="aside-foot">NIGHT SHIFT SAFETY BAND <span>·</span> {t('WORKPLACE PROTECTION')}</p>
    </section>
    <section className="auth-main"><div className="auth-content"><div className="auth-toolbar"><LanguageSwitcher/></div>{children}</div></section>
  </main>
}
