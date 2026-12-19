const { SarvamAIClient } = require('sarvamai')

const MODEL = 'bulbul:v4-flash'
const LANGUAGES = new Set(['te-IN', 'hi-IN', 'en-IN'])
const MAX_TEXT_LENGTH = 2500

async function synthesizeSpeech({ text, languageCode, apiKey }) {
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT_LENGTH) {
    const error = new Error(`Text must contain 1 to ${MAX_TEXT_LENGTH} characters.`)
    error.statusCode = 400
    throw error
  }
  if (!LANGUAGES.has(languageCode)) {
    const error = new Error('Supported language codes are te-IN, hi-IN, and en-IN.')
    error.statusCode = 400
    throw error
  }
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    const error = new Error('Speech service is not configured. Set SARVAM_API_KEY in the server environment.')
    error.statusCode = 503
    throw error
  }

  const client = new SarvamAIClient({ apiSubscriptionKey: apiKey })
  const response = await client.textToSpeech.convert({
    text: text.trim(),
    language_code: languageCode,
    model: MODEL,
    output_audio_codec: 'mp3',
  })
  const audio = response.audios?.[0]
  if (typeof audio !== 'string' || !audio) throw new Error('Sarvam returned no audio data.')
  return Buffer.from(audio, 'base64')
}

function createTtsHandler({ apiKey, verifyAuthorizedUser }) {
  return async function ttsHandler(req, res) {
    res.set('Cache-Control', 'no-store')
    if (req.method !== 'POST') {
      res.set('Allow', 'POST')
      return res.status(405).json({ error: 'Use POST to generate speech.' })
    }

    try {
      await verifyAuthorizedUser(req)
      const body = req.body || {}
      const audio = await synthesizeSpeech({ text: body.text, languageCode: body.languageCode, apiKey: apiKey() })
      res.set('Content-Type', 'audio/mpeg')
      res.set('Content-Length', String(audio.length))
      return res.status(200).send(audio)
    } catch (error) {
      const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 502
      if (statusCode >= 500) console.error('Sarvam TTS request failed:', error.name || 'Error', statusCode)
      return res.status(statusCode).json({
        error: statusCode === 401 || statusCode === 403
          ? error.message
          : statusCode === 400 || statusCode === 503
            ? error.message
            : 'Speech generation failed. Check the Sarvam service setup and try again.',
      })
    }
  }
}

module.exports = { createTtsHandler, synthesizeSpeech }
