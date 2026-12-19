import { auth } from '../firebase/config'
import { playEmergencyAudio } from './emergencySound'

const voiceCache = new Map()
const pendingRequests = new Map()
const CACHE_NAME = 'nssb-emergency-voice-v1'
const emergencyTypes = ['sos', 'fall', 'no_movement']
const languages = {
  'en-IN': {
    sos: 'Emergency alert. A worker has requested SOS assistance. Please respond immediately.',
    fall: 'Emergency alert. A worker fall has been detected. Please respond immediately.',
    no_movement: 'Emergency alert. No worker movement has been detected for thirty seconds. Please respond immediately.',
  },
  'te-IN': {
    sos: 'అత్యవసర హెచ్చరిక. కార్మికుడు SOS సహాయం కోరారు. వెంటనే స్పందించండి.',
    fall: 'అత్యవసర హెచ్చరిక. కార్మికుడు పడిపోవడం గుర్తించబడింది. వెంటనే స్పందించండి.',
    no_movement: 'అత్యవసర హెచ్చరిక. కార్మికుడు ముప్పై సెకన్లుగా కదలలేదు. వెంటనే స్పందించండి.',
  },
  'hi-IN': {
    sos: 'आपातकालीन चेतावनी। कर्मचारी ने SOS सहायता माँगी है। तुरंत प्रतिक्रिया दें।',
    fall: 'आपातकालीन चेतावनी। कर्मचारी के गिरने का पता चला है। तुरंत प्रतिक्रिया दें।',
    no_movement: 'आपातकालीन चेतावनी। कर्मचारी में तीस सेकंड से कोई हलचल नहीं है। तुरंत प्रतिक्रिया दें।',
  },
}

export function sarvamLanguageCode(language) {
  const shortCode = String(language || 'en').toLowerCase().split('-')[0]
  return shortCode === 'te' ? 'te-IN' : shortCode === 'hi' ? 'hi-IN' : 'en-IN'
}

export function selectedSarvamLanguage() {
  try { return sarvamLanguageCode(localStorage.getItem('nssb-language') || 'en') }
  catch { return 'en-IN' }
}

function cacheRequest(languageCode, type) {
  return new Request(`${window.location.origin}/__nssb_emergency_voice/v1/${languageCode}/${type}`)
}

async function loadCachedAudio(languageCode, type) {
  const key = `${languageCode}:${type}`
  if (voiceCache.has(key)) return voiceCache.get(key)
  if (!globalThis.caches) return null
  try {
    const cache = await caches.open(CACHE_NAME)
    const response = await cache.match(cacheRequest(languageCode, type))
    if (!response) return null
    const bytes = await response.arrayBuffer()
    if (bytes.byteLength) voiceCache.set(key, bytes)
    return bytes.byteLength ? bytes : null
  } catch {
    return null
  }
}

async function generateEmergencyAudio(languageCode, type, token) {
  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ text: languages[languageCode][type], languageCode }),
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    throw new Error(payload.error || `Speech service returned HTTP ${response.status}.`)
  }
  const bytes = await response.arrayBuffer()
  if (!bytes.byteLength) throw new Error('Speech service returned empty audio.')
  voiceCache.set(`${languageCode}:${type}`, bytes)
  if (globalThis.caches) {
    try {
      const cache = await caches.open(CACHE_NAME)
      await cache.put(cacheRequest(languageCode, type), new Response(bytes.slice(0), { headers: { 'Content-Type': 'audio/mpeg' } }))
    } catch (error) {
      console.info('Emergency audio is cached for this session only:', error?.name || 'CacheUnavailable')
    }
  }
  return bytes
}

export async function preloadEmergencyVoices(languageCode, currentUser = auth?.currentUser) {
  const selectedLanguage = languages[languageCode] ? languageCode : 'en-IN'
  const cacheResults = await Promise.all(emergencyTypes.map(async type => {
    const key = `${selectedLanguage}:${type}`
    if (await loadCachedAudio(selectedLanguage, type)) return true
    if (pendingRequests.has(key)) return pendingRequests.get(key)
    if (!currentUser) return false

    const request = (async () => {
      try {
        const token = await currentUser.getIdToken()
        await generateEmergencyAudio(selectedLanguage, type, token)
        return true
      } catch (error) {
        // Do not log the text, request URL, ID token, or Sarvam API key.
        console.warn(`Could not prepare ${selectedLanguage} ${type} emergency voice:`, error?.name || 'request failed')
        return false
      } finally {
        pendingRequests.delete(key)
      }
    })()
    pendingRequests.set(key, request)
    return request
  }))
  return { ready: cacheResults.filter(Boolean).length, total: emergencyTypes.length }
}

export function playEmergencyAnnouncement(type, languageCode, eventId) {
  const selectedLanguage = languages[languageCode] ? languageCode : 'en-IN'
  const normalizedType = type === 'manual_sos' || type === 'sos' ? 'sos'
    : type === 'fall' || type === 'fall_detected' ? 'fall'
      : type === 'no_movement' || type === 'noMovement' ? 'no_movement' : null
  if (!normalizedType) return false
  const bytes = voiceCache.get(`${selectedLanguage}:${normalizedType}`)
  if (!bytes) return false
  const key = `emergency-voice:${eventId || `${normalizedType}:${selectedLanguage}`}`
  void playEmergencyAudio(bytes, key)
  return true
}
