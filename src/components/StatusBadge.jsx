import { Check, CircleAlert, Circle, Wifi, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
export function StatusBadge({ tone = 'neutral', children }) { const { t } = useTranslation(); const Icon = tone === 'safe' ? Check : tone === 'danger' || tone === 'warning' ? CircleAlert : Circle; return <span className={`badge ${tone}`}><Icon size={14}/>{typeof children === 'string' ? t(children) : children}</span> }
export function ConnectionBadge({ connected }) { const { t } = useTranslation(); const Icon = connected ? Wifi : WifiOff; return <span className={`badge ${connected ? 'safe' : 'neutral'}`}><Icon size={14}/>{t(connected ? 'Connected' : 'No signal')}</span> }
