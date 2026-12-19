export const voiceLocales = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' }

export function findCompatibleVoice(voices, language, locale) {
  const normalizedLocale = locale.toLowerCase()
  const matchingLanguage = voices.filter(voice => {
    const voiceLanguage = voice.lang.toLowerCase()
    return voiceLanguage === language || voiceLanguage.startsWith(`${language}-`)
  })
  return matchingLanguage.find(voice => voice.lang.toLowerCase() === normalizedLocale)
    || matchingLanguage[0]
    || null
}
