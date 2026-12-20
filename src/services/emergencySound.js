import { connectSpeechOutput, speechNormalizationGain } from './speechAudio'

let audioContext = null
const beepEvents = new Map()
const voiceEvents = new Map()
const DEDUPE_WINDOW_MS = 15_000

function getAudioContext() {
  if (audioContext) return audioContext
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return null
  try { audioContext = new AudioContextClass() } catch { return null }
  return audioContext
}

function rememberOnce(events, eventKey) {
  const now = Date.now()
  for (const [key, timestamp] of events) if (now - timestamp > DEDUPE_WINDOW_MS) events.delete(key)
  if (events.has(eventKey)) return false
  events.set(eventKey, now)
  return true
}

// Call this synchronously from a user gesture so browsers permit later alerts.
export function primeEmergencyAudio() {
  const context = getAudioContext()
  if (!context) return false
  if (context.state === 'suspended') context.resume().catch(() => {})
  return true
}

// Fire-and-forget: a beep never waits for Firebase writes, AI models, or geocoding.
export function playEmergencyTone(eventKey = `emergency:${Date.now()}`, type = 'emergency') {
  const key = String(eventKey)
  const context = getAudioContext()
  if (!context) return false
  if (!rememberOnce(beepEvents, key)) return false
  const start = () => {
    const origin = context.currentTime + 0.01
    ;[0, 0.22, 0.44].forEach(offset => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = type === 'fall' ? 740 : type === 'no_movement' ? 660 : 880
      gain.gain.setValueAtTime(0.0001, origin + offset)
      gain.gain.exponentialRampToValueAtTime(0.2, origin + offset + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, origin + offset + 0.17)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(origin + offset)
      oscillator.stop(origin + offset + 0.18)
    })
  }
  if (context.state === 'running') start()
  else context.resume().then(start).catch(() => { beepEvents.delete(key) })
  return true
}

export async function playEmergencyAudio(audioBytes, eventKey) {
  if (!audioBytes?.byteLength) return false
  const context = getAudioContext()
  if (!context) return false
  const key = String(eventKey)
  if (!rememberOnce(voiceEvents, key)) return false
  try {
    if (context.state !== 'running') await context.resume()
    if (context.state !== 'running') { voiceEvents.delete(key); return false }
    const copy = audioBytes.slice(0)
    const buffer = await context.decodeAudioData(copy)
    const source = context.createBufferSource()
    source.buffer = buffer
    connectSpeechOutput(context, source, speechNormalizationGain(buffer))
    // Follow the immediate three-tone alert, without waiting for speech synthesis.
    source.start(context.currentTime + 0.64)
    return true
  } catch (error) {
    voiceEvents.delete(key)
    console.warn('Cached emergency audio could not be played:', error?.name || 'PlaybackError')
    return false
  }
}
