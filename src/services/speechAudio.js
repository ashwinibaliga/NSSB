export function speechNormalizationGain(audioBuffer) {
  let peak = 0
  let sumSquares = 0
  let sampleCount = 0

  for (let channel = 0; channel < audioBuffer.numberOfChannels; channel += 1) {
    const samples = audioBuffer.getChannelData(channel)
    for (let index = 0; index < samples.length; index += 1) {
      const sample = samples[index]
      if (!Number.isFinite(sample)) continue
      const magnitude = Math.abs(sample)
      peak = Math.max(peak, magnitude)
      sumSquares += sample * sample
      sampleCount += 1
    }
  }

  if (!peak || !sampleCount) return 1
  const rms = Math.sqrt(sumSquares / sampleCount)
  return Math.min(0.16 / rms, 0.65 / peak)
}

export function connectSpeechOutput(context, source, normalizationGain = 1) {
  const inputGain = context.createGain()
  inputGain.gain.value = normalizationGain

  const compressor = context.createDynamicsCompressor()
  compressor.threshold.value = -24
  compressor.knee.value = 12
  compressor.ratio.value = 4
  compressor.attack.value = 0.003
  compressor.release.value = 0.25

  const makeupGain = context.createGain()
  makeupGain.gain.value = 1.8

  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -1
  limiter.knee.value = 0
  limiter.ratio.value = 20
  limiter.attack.value = 0.003
  limiter.release.value = 0.1

  source.connect(inputGain)
  inputGain.connect(compressor)
  compressor.connect(makeupGain)
  makeupGain.connect(limiter)
  limiter.connect(context.destination)
}
