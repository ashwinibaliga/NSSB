import { connectSpeechOutput, speechNormalizationGain } from './speechAudio'

const MODEL_BASE = 'https://huggingface.co/Oomni/mithi-tiny/resolve/b56ed156bbcbd059bc70985542c01c16ed1d06ef/'
const SAMPLE_RATE = 24000

let worker = null
let readyPromise = null
let activeProgress = null
let activeSource = null
let audioContext = null
let requestId = 0
const pending = new Map()

function stopAudio() {
  if (!activeSource) return
  try { activeSource.stop() } catch { /* source may already have ended */ }
  activeSource = null
}

function stopActiveSynthesis() {
  requestId += 1
  stopAudio()
  worker?.postMessage({ type: 'stop' })
  for (const item of pending.values()) item.reject(new Error('Speech stopped.'))
  pending.clear()
}

function createWorker() {
  const workerUrl = `${import.meta.env.BASE_URL}mithi/worker.mjs`
  const nextWorker = new Worker(workerUrl, { type: 'module' })
  worker = nextWorker
  readyPromise = new Promise((resolve, reject) => {
    const fail = error => {
      if (worker !== nextWorker) return
      worker = null
      readyPromise = null
      nextWorker.terminate()
      reject(error instanceof Error ? error : new Error(String(error)))
    }

    nextWorker.onmessage = event => {
      const message = event.data
      if (message.type === 'progress') {
        activeProgress?.(message)
      } else if (message.type === 'ready') {
        resolve()
      } else if (message.type === 'chunk') {
        const request = pending.get(message.id)
        if (request && message.audio) request.chunks.push(message.audio instanceof Float32Array ? message.audio : new Float32Array(message.audio))
      } else if (message.type === 'done') {
        const request = pending.get(message.id)
        if (!request) return
        pending.delete(message.id)
        const length = request.chunks.reduce((total, chunk) => total + chunk.length, 0)
        const samples = new Float32Array(length)
        let offset = 0
        for (const chunk of request.chunks) { samples.set(chunk, offset); offset += chunk.length }
        request.resolve(samples)
      } else if (message.type === 'error') {
        const request = pending.get(message.id)
        if (request) { pending.delete(message.id); request.reject(new Error(message.message || 'Mithi Tiny inference failed.')) }
        else fail(new Error(message.message || 'Mithi Tiny failed to initialize.'))
      }
    }
    nextWorker.onerror = event => fail(new Error(event.message || 'The Mithi Tiny worker could not start.'))
    nextWorker.onmessageerror = () => fail(new Error('The browser could not read the Mithi Tiny worker response.'))
    nextWorker.postMessage({ type: 'init', base: MODEL_BASE, threads: 2, frontend: true })
  })
  return readyPromise
}

async function getWorker(onProgress) {
  activeProgress = onProgress
  if (!worker) createWorker()
  await readyPromise
  return worker
}

async function playSamples(samples) {
  if (!window.AudioContext && !window.webkitAudioContext) throw new Error('Audio playback is not supported in this browser.')
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  audioContext ||= new AudioContextClass()
  let resumeTimeout
  try {
    await Promise.race([
      audioContext.resume(),
      new Promise((_, reject) => { resumeTimeout = setTimeout(() => reject(new Error('The browser blocked audio playback. Press the speaker button to allow audio, then try again.')), 2500) }),
    ])
  } finally {
    clearTimeout(resumeTimeout)
  }
  if (audioContext.state !== 'running') throw new Error('The browser blocked audio playback. Press the speaker button to allow audio, then try again.')

  const buffer = audioContext.createBuffer(1, samples.length, SAMPLE_RATE)
  buffer.copyToChannel(samples, 0)
  const source = audioContext.createBufferSource()
  source.buffer = buffer
  connectSpeechOutput(audioContext, source, speechNormalizationGain(buffer))
  activeSource = source
  return new Promise((resolve, reject) => {
    source.onended = () => { if (activeSource === source) activeSource = null; resolve() }
    try { source.start() } catch (error) { activeSource = null; reject(error) }
  })
}

export async function speakWithMithi(text, language, onProgress) {
  if (!['en', 'te', 'hi'].includes(language)) throw new Error(`Unsupported Mithi Tiny language: ${language}`)
  if (!text?.trim()) throw new Error('There is no text to speak.')
  stopActiveSynthesis()
  const request = ++requestId
  try {
    const modelWorker = await getWorker(onProgress)
    if (request !== requestId) throw new Error('Speech stopped.')
    onProgress?.({ stage: 'Generating speech' })
    const id = request
    const samples = await new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject, chunks: [] })
      modelWorker.postMessage({ type: 'synth', id, text, lang: language, voice: 'charvi', opts: {} })
    })
    if (request !== requestId) throw new Error('Speech stopped.')
    if (!samples.length) throw new Error('Mithi Tiny did not generate any audio.')
    onProgress?.({ stage: 'Playing audio' })
    await playSamples(samples)
  } finally {
    if (request === requestId) activeProgress = null
  }
}

export function stopMithiSpeech() {
  stopActiveSynthesis()
  activeProgress = null
}
