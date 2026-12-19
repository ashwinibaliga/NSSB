import { useTranslation } from 'react-i18next'
export default function Loading({ label = 'Loading your workspace?' }) { const { t } = useTranslation(); return <div className="loading" role="status" aria-live="polite"><span className="spinner" aria-hidden="true"/><span>{t(label)}</span></div> }
