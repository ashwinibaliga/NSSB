import { useEffect, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { speakWithMithi, stopMithiSpeech } from '../services/mithiTts'

const languageCodes = { en: 'en', te: 'te', hi: 'hi' }

export default function VoiceButton({ text, className = 'voice-button', autoSpeakKey = '', autoSpeakText, languageOverride }) {
  const { t, i18n } = useTranslation()
  const [speaking, setSpeaking] = useState(false)
  const [message, setMessage] = useState('')
  const [progress, setProgress] = useState('')
  const selectedLanguage = languageOverride || (i18n.resolvedLanguage || 'en').split('-')[0]
  const language = languageCodes[selectedLanguage] || 'en'

  async function startSpeech(speechText) {
    setSpeaking(true)
    setMessage('')
    setProgress(t('Loading Mithi Tiny…'))
    try {
      await speakWithMithi(speechText, language, event => {
        if (event.stage === 'Downloading the model') {
          const percent = event.total ? Math.min(100, Math.round(100 * event.loaded / event.total)) : 0
          setProgress(t('Downloading Mithi Tiny: {{percent}}%', { percent }))
        } else if (event.stage === 'Starting the text front end') {
          setProgress(t('Starting on-device speech…'))
        } else if (event.stage === 'Generating speech') {
          setProgress(t('Generating Mithi speech…'))
        } else if (event.stage === 'Playing audio') {
          setProgress(t('Playing Mithi audio…'))
        } else {
          setProgress(t('Loading Mithi Tiny…'))
        }
      })
    } catch (error) {
      if (error.message !== 'Speech stopped.') {
        const messageKey = error.message.startsWith('Audio playback is not supported')
          ? 'Audio playback is not supported in this browser.'
          : error.message.startsWith('The browser blocked audio playback')
            ? 'The browser blocked audio playback. Press the speaker button to allow audio, then try again.'
            : 'Mithi Tiny could not speak. Check your connection and try again.'
        setMessage(t(messageKey))
      }
    } finally {
      setSpeaking(false)
      setProgress('')
    }
  }

  useEffect(() => () => stopMithiSpeech(), [])

  // A stable alert key means a real alert is announced once, without waiting for Firebase.
  useEffect(() => {
    if (!autoSpeakKey || autoSpeakKey === 'none') return
    startSpeech(autoSpeakText || text)
  }, [autoSpeakKey])

  function toggleSpeech() {
    if (speaking) {
      stopMithiSpeech()
      setSpeaking(false)
      setProgress('')
      return
    }
    startSpeech(text)
  }

  return <span className="voice-control">
    <button type="button" className={className} onClick={toggleSpeech} aria-pressed={speaking} aria-label={speaking ? t('Stop speaking') : t('Read aloud')} title={speaking ? t('Stop speaking') : t('Read aloud')}>
      {speaking ? <VolumeX size={17}/> : <Volume2 size={17}/>}<span>{speaking ? t('Stop speaking') : t('Read aloud')}</span>
    </button>
    {(progress || message) && <span className="voice-note" role="status" aria-live="polite">{progress || message}</span>}
  </span>
}
