export type MackSound = 'theme' | 'transition' | 'countdown' | 'correct' | 'incorrect' | 'smack' | 'slap-room' | 'slap-studio' | 'slap-soft' | 'rewind' | 'commercial' | 'jingle-drawer' | 'jingle-pickle' | 'jingle-socks' | 'jingle-crumbs' | 'jingle-seltzer' | 'jingle-drops' | 'jingle-remote' | 'jingle-lid' | 'jingle-cables' | 'jingle-excuse' | 'jingle-crunch' | 'jingle-coupon' | 'jingle-alibi' | 'jingle-queue' | 'jingle-receipt' | 'jingle-pardon' | 'jingle-meeting' | 'jingle-museum' | 'jingle-pantry' | 'finale' | 'winner'

/** Small original synth cues, created locally with Web Audio and played on the host only. */
export function createMackAudio() {
  let context: AudioContext | null = null
  let muted = false
  const volumes = { music: 0.42, narration: 1, effects: 0.7 }
  let musicTimer: ReturnType<typeof setInterval> | null = null
  let musicStep = 0
  function wake() {
    if (typeof window === 'undefined' || !window.AudioContext) return
    context ??= new window.AudioContext()
    if (context.state === 'suspended') void context.resume()
  }
  function note(frequency: number, at: number, duration: number, type: OscillatorType = 'triangle', gain = 0.055) {
    if (!context || muted) return
    const osc = context.createOscillator()
    const amp = context.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(frequency, at)
    amp.gain.setValueAtTime(0.0001, at)
    amp.gain.exponentialRampToValueAtTime(gain, at + 0.015)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    osc.connect(amp).connect(context.destination)
    osc.start(at)
    osc.stop(at + duration + 0.02)
  }
  function slap(event: MackSound, at: number, volume: number) {
    if (!context || muted) return
    const style = event === 'slap-soft' ? { duration: .12, cutoff: 900, gain: .17 } : event === 'slap-studio' ? { duration: .42, cutoff: 420, gain: .34 } : { duration: .31, cutoff: 620, gain: .26 }
    const length = Math.floor(context.sampleRate * style.duration)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const amp = context.createGain()
    source.buffer = buffer
    filter.type = 'lowpass'
    filter.frequency.value = style.cutoff
    amp.gain.setValueAtTime(style.gain * volume, at)
    amp.gain.exponentialRampToValueAtTime(.0001, at + style.duration)
    source.connect(filter).connect(amp).connect(context.destination)
    source.start(at)
    // A dry transient gives the slap its sharp edge; the low note supplies the
    // oversized cartoon impact. The filtered tail keeps it punchy on TV speakers.
    note(event === 'slap-studio' ? 58 : 74, at, style.duration * .8, 'sine', .17 * volume)
    note(1450, at, .035, 'square', .018 * volume)
  }
  function play(event: MackSound) {
    wake()
    if (!context || muted) return
    const channel = event === 'theme' || event === 'finale' ? 'music' : 'effects'
    const volume = volumes[channel]
    if (volume <= 0) return
    const now = context.currentTime
    if (event === 'slap-room' || event === 'slap-studio' || event === 'slap-soft') { slap(event, now, volume); return }
    const cues: Record<MackSound, number[]> = {
      theme: [392, 523, 659, 784], transition: [330, 440, 554], countdown: [880],
      correct: [659, 784, 988], incorrect: [220, 185], smack: [120, 65],
      'slap-room': [], 'slap-studio': [], 'slap-soft': [],
      rewind: [740, 540, 360, 230], commercial: [523, 659, 784, 659, 523],
      'jingle-drawer': [392, 494, 587, 784, 587], 'jingle-pickle': [330, 392, 494, 392, 330],
      'jingle-socks': [523, 392, 440, 330, 392], 'jingle-crumbs': [262, 330, 392, 330, 262],
      'jingle-seltzer': [587, 740, 880, 740, 587], 'jingle-drops': [440, 330, 440, 554, 440],
      'jingle-remote': [294, 392, 587, 494, 294], 'jingle-lid': [349, 440, 523, 659, 523],
      'jingle-cables': [262, 330, 392, 330, 494, 392], 'jingle-excuse': [440, 392, 330, 392, 523, 440],
      'jingle-crunch': [330, 330, 494, 392, 330, 262],
      'jingle-coupon': [392, 392, 523, 440, 392, 330],
      'jingle-alibi': [392, 523, 440, 392, 330, 392, 523],
      'jingle-queue': [330, 392, 330, 494, 440, 392, 294],
      'jingle-receipt': [392, 494, 587, 659, 587, 494, 392],
      'jingle-pardon': [392, 440, 523, 392, 330, 440, 523],
      'jingle-meeting': [220, 220, 330, 247, 196, 165],
      'jingle-museum': [392, 349, 330, 294, 262, 294],
      'jingle-pantry': [262, 392, 523, 392, 330, 262],
      finale: [196, 392, 587, 784], winner: [523, 659, 784, 1046],
    }
    const notes = cues[event]
    const isJingle = event.startsWith('jingle-')
    notes.forEach((freq, i) => note(freq, now + i * (event === 'smack' ? 0.045 : event === 'commercial' || isJingle ? .12 : 0.11), event === 'smack' ? 0.16 : event === 'commercial' || isJingle ? .18 : 0.22, event === 'smack' ? 'sawtooth' : 'triangle', (event === 'smack' ? 0.09 : event === 'commercial' || isJingle ? .038 : 0.045) * volume))
    if (event === 'rewind') {
      notes.forEach((freq, i) => note(freq * 2, now + 0.05 + i * 0.04, 0.09, 'square', 0.025 * volume))
    }
  }
  function stopMusic() {
    if (musicTimer) clearInterval(musicTimer)
    musicTimer = null
    musicStep = 0
  }
  function startMusic(theme: 'theme' | 'finale' = 'theme') {
    stopMusic()
    wake()
    if (!context || muted || volumes.music <= 0) return
    const pattern = theme === 'finale' ? [196, 247, 294, 392, 440, 392, 294, 247] : [261, 329, 392, 523, 392, 329, 294, 392]
    const beat = () => {
      if (!context || muted || volumes.music <= 0) return
      const noteIndex = musicStep++ % pattern.length
      const bass = noteIndex % 2 === 0
      note(bass ? pattern[noteIndex]! / 2 : pattern[noteIndex]!, context.currentTime, bass ? 0.29 : 0.2, bass ? 'triangle' : 'sine', volumes.music * (bass ? 0.065 : 0.04))
    }
    beat()
    musicTimer = setInterval(beat, 270)
  }
  async function playVoiceAsset(path: string): Promise<boolean> {
    if (!path || typeof fetch === 'undefined' || muted || volumes.narration <= 0) return false
    wake()
    try {
      const response = await fetch(path)
      if (!response.ok || !context) return false
      const buffer = await context.decodeAudioData(await response.arrayBuffer())
      const source = context.createBufferSource()
      const gain = context.createGain()
      gain.gain.value = volumes.narration
      source.buffer = buffer
      source.connect(gain).connect(context.destination)
      await new Promise<void>((resolve) => { source.onended = () => resolve(); source.start() })
      return true
    } catch {
      return false
    }
  }
  function stop() {
    stopMusic()
    if (context) void context.close()
    context = null
  }
  return { wake, play, startMusic, stopMusic, playVoiceAsset, setMuted(value: boolean) { muted = value }, setVolumes(next: Partial<typeof volumes>) { Object.assign(volumes, next); if (volumes.music <= 0) stopMusic() }, stop }
}
