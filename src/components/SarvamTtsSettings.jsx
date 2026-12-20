import { useEffect, useRef, useState } from 'react'
import { Volume2, RotateCcw, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { auth } from '../firebase/config'
import { connectSpeechOutput } from '../services/speechAudio'

const samples = [
  { code: 'te-IN', label: 'Telugu', lang: 'te', text: 'నమస్కారం. ఇది నైట్ షిఫ్ట్ సేఫ్టీ బ్యాండ్ వాయిస్ పరీక్ష.' },
  { code: 'hi-IN', label: 'Hindi', lang: 'hi', text: 'नमस्ते। यह नाइट शिफ्ट सेफ्टी बैंड की आवाज़ का परीक्षण है।' },
  { code: 'en-IN', label: 'English', lang: 'en', text: 'Hello. This is a Night Shift Safety Band voice test.' },
]

export default function SarvamTtsSettings() {
  const { t } = useTranslation()
  const audioRef = useRef(null)
  const audioContextRef = useRef(null)
  const urlsRef = useRef(new Map())
  const controllerRef = useRef(null)
  const [busy, setBusy] = useState('')
  const [playing, setPlaying] = useState('')
  const [lastLanguage, setLastLanguage] = useState('')
  const [error, setError] = useState('')

  function stopAudio() {
    controllerRef.current?.abort()
    controllerRef.current = null
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      audioRef.current = null
    }
    setBusy('')
    setPlaying('')
  }

  async function playAudio(url, language) {
    stopAudio()
    const audio = new Audio(url)
    audio.volume = 1.0
    audioRef.current = audio
    audio.onended = () => { if (audioRef.current === audio) { audioRef.current = null; setPlaying('') } }
    audio.onerror = () => { if (audioRef.current === audio) { audioRef.current = null; setPlaying(''); setError(t('Audio playback failed. Please replay the sample.')) } }
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (AudioContextClass) {
        let mediaSource = null
        try {
          audioContextRef.current ||= new AudioContextClass()
          const context = audioContextRef.current
          if (context.state !== 'running') await context.resume()
          if (context.state === 'running') {
            mediaSource = context.createMediaElementSource(audio)
            connectSpeechOutput(context, mediaSource)
          }
        } catch (error) {
          if (mediaSource) mediaSource.connect(audioContextRef.current.destination)
          console.warn('Enhanced speech playback is unavailable:', error?.name || 'AudioProcessingError')
        }
      }
      await audio.play()
      setPlaying(language)
      setLastLanguage(language)
    } catch {
      setError(t('Audio playback failed. Please replay the sample.'))
    }
  }

  async function speak(sample) {
    setError('')
    const cachedUrl = urlsRef.current.get(sample.code)
    if (cachedUrl) { await playAudio(cachedUrl, sample.code); return }

    stopAudio()
    setBusy(sample.code)
    const controller = new AbortController()
    controllerRef.current = controller
    try {
      if (!auth?.currentUser) throw new Error(t('Sign in with an approved account to test speech.'))
      const token = await auth.currentUser.getIdToken()
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: sample.text, languageCode: sample.code }),
        signal: controller.signal,
      })
      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        throw new Error(result.error || t('Speech generation failed. Please try again.'))
      }
      const audioBlob = await response.blob()
      if (!audioBlob.size) throw new Error(t('Sarvam returned empty audio. Please try again.'))
      const url = URL.createObjectURL(audioBlob)
      urlsRef.current.set(sample.code, url)
      setLastLanguage(sample.code)
      await playAudio(url, sample.code)
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message || t('Speech generation failed. Please try again.'))
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
      setBusy('')
    }
  }

  function replay() {
    const sample = samples.find(item => item.code === lastLanguage)
    const url = urlsRef.current.get(lastLanguage)
    if (sample && url) { setError(''); playAudio(url, sample.code) }
  }

  useEffect(() => () => {
    controllerRef.current?.abort()
    audioRef.current?.pause()
    urlsRef.current.forEach(url => URL.revokeObjectURL(url))
    audioContextRef.current?.close()
  }, [])

  return <section className="sarvam-tts-settings" aria-labelledby="sarvam-tts-title">
    <h3 id="sarvam-tts-title">{t('Sarvam AI speech tests')}</h3>
    <p>{t('Generate and play sample speech in each language.')}</p>
    <div className="sarvam-tts-buttons">{samples.map(sample => <button
      key={sample.code}
      type="button"
      className="button secondary"
      lang={sample.lang}
      disabled={!!busy}
      onClick={() => speak(sample)}
      aria-label={`${t('Play')} ${t(sample.label)} ${t('voice test')}`}
    >
      <Volume2 size={16}/>{busy === sample.code ? t('Generating {{language}} speech…', { language: t(sample.label) }) : `${t('Play')} ${t(sample.label)}`}
    </button>)}</div>
    <div className="sarvam-tts-controls">
      <button type="button" className="button secondary" onClick={replay} disabled={!urlsRef.current.has(lastLanguage) || !!busy}><RotateCcw size={15}/>{t('Replay audio')}</button>
      <button type="button" className="button secondary" onClick={stopAudio} disabled={!playing && !busy}><Square size={14}/>{t('Stop audio')}</button>
    </div>
    {busy && <p className="muted small" role="status" aria-live="polite">{t('Generating speech. This does not block emergency notifications.')}</p>}
    {error && <p className="sarvam-tts-error" role="alert">{error}</p>}
  </section>
}
