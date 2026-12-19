import { useTranslation } from 'react-i18next'
import { primeEmergencyAudio } from '../services/emergencySound'

const languageOptions = [
  ['en', 'English'],
  ['te', 'తెలుగు'],
  ['hi', 'हिन्दी'],
]

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  return <label className="language-switcher">
    <span>{t('Language')}</span>
    <select aria-label={t('Language')} value={i18n.resolvedLanguage || 'en'} onChange={event => { primeEmergencyAudio(); i18n.changeLanguage(event.target.value) }}>
      {languageOptions.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
    </select>
  </label>
}
