const TARGET_SAMPLE_RATE = 16000;
const PRE_ROLL_CHUNKS = 5;
const RAW_CHUNK_FRAMES = 4; // ~340ms @ 48kHz / 4096 samples
const SILENCE_HOLD_MS = 1050;
const MIN_SPEECH_MS = 500;
const MIN_ACTIVE_FRAMES = 3;
const MAX_UTTERANCE_MS = 12000;

function downsampleToInt16(input: Float32Array, inputRate: number): Int16Array {
  if (inputRate <= TARGET_SAMPLE_RATE) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const clamped = Math.max(-1, Math.min(1, input[i]));
      out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }
    return out;
  }

  const ratio = inputRate / TARGET_SAMPLE_RATE;
  const newLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;

  while (offsetResult < newLength) {
    const nextOffsetBuffer = Math.min(
      input.length,
      Math.round((offsetResult + 1) * ratio)
    );
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      accum += input[i];
      count++;
    }
    const avg = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, avg));
    out[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }

  return out;
}

function encodeWavBufferFromInt16(
  chunks: Int16Array[],
  sampleRate: number
): ArrayBuffer {
  let totalSamples = 0;
  for (const c of chunks) {
    totalSamples += c.length;
  }

  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM header size
  view.setUint16(20, 1, true); // PCM linear
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, totalSamples * 2, true);

  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      view.setInt16(offset, chunk[i], true);
      offset += 2;
    }
  }

  return buffer;
}

function encodeWavFromInt16(chunks: Int16Array[], sampleRate: number): Blob {
  return new Blob([encodeWavBufferFromInt16(chunks, sampleRate)], {
    type: "audio/wav",
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export interface RealtimeVoiceOptions {
  stream: MediaStream;
  onUtterance: (wavBlob: Blob) => void;
  onRawChunk?: (wavBase64: string) => void;
  onLevel?: (normalizedLevel: number) => void;
  onSpeakingChange?: (speaking: boolean) => void;
}

/**
 * Continuously monitors a live microphone MediaStream, detects spoken utterances
 * with pre-roll and silence hang-time, and emits 16kHz PCM WAV blobs in real time.
 */
export class RealtimeVoiceCapturer {
  private ctx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private zeroGain: GainNode | null = null;

  private muted = false;
  private paused = false;
  private stopped = false;

  private noiseFloor = 0.008;
  private consecutiveVoiceFrames = 0;
  private activeVoiceFrames = 0;
  private speaking = false;
  private speechStartAt = 0;
  private lastVoiceAt = 0;
  private preRoll: Int16Array[] = [];
  private utteranceChunks: Int16Array[] = [];
  private rawChunks: Int16Array[] = [];
  private rawStreaming = true;
  private vadEnabled = true;
  private echoGuardUntil = 0;

  private readonly options: RealtimeVoiceOptions;

  constructor(options: RealtimeVoiceOptions) {
    this.options = options;
  }

  start(): void {
    if (this.stopped || typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(this.options.stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const zeroGain = ctx.createGain();
    zeroGain.gain.value = 0;

    processor.onaudioprocess = (ev) => {
      if (this.stopped) return;
      const input = ev.inputBuffer.getChannelData(0);
      this.processFrame(input, ctx.sampleRate);
    };

    source.connect(processor);
    processor.connect(zeroGain);
    zeroGain.connect(ctx.destination);

    this.ctx = ctx;
    this.source = source;
    this.processor = processor;
    this.zeroGain = zeroGain;

    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  }

  resume(): void {
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted: boolean): void {
    if (this.muted === muted) return;
    this.muted = muted;
    if (muted) {
      this.flushCurrentUtterance();
      this.rawChunks = [];
      this.options.onLevel?.(0);
    }
  }

  setRawStreaming(enabled: boolean): void {
    this.rawStreaming = enabled;
    if (!enabled) {
      this.rawChunks = [];
    }
  }

  setVadEnabled(enabled: boolean): void {
    if (this.vadEnabled === enabled) return;
    this.vadEnabled = enabled;
    if (!enabled) {
      // Drop any unemitted speech when partner switches out of Translated Voice
      this.resetBuffers();
    }
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      // Discard partial capture to prevent speaker TTS bleed
      this.resetBuffers();
      this.options.onLevel?.(0);
    }
  }

  setEchoGuard(durationMs: number): void {
    this.echoGuardUntil = Math.max(
      this.echoGuardUntil,
      performance.now() + durationMs
    );
    if (!this.speaking) {
      this.preRoll = [];
      this.consecutiveVoiceFrames = 0;
    }
  }

  stop(): void {
    this.stopped = true;
    this.resetBuffers();
    this.options.onLevel?.(0);
    try {
      this.processor?.disconnect();
      this.source?.disconnect();
      this.zeroGain?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    if (this.ctx && this.ctx.state !== "closed") {
      this.ctx.close().catch(() => {});
    }
    this.processor = null;
    this.source = null;
    this.zeroGain = null;
    this.ctx = null;
  }

  private resetBuffers(): void {
    const wasSpeaking = this.speaking;
    this.speaking = false;
    this.consecutiveVoiceFrames = 0;
    this.activeVoiceFrames = 0;
    this.preRoll = [];
    this.utteranceChunks = [];
    if (wasSpeaking) {
      this.options.onSpeakingChange?.(false);
    }
  }

  private flushCurrentUtterance(): void {
    if (!this.speaking) {
      this.resetBuffers();
      return;
    }
    const voicedMs = this.lastVoiceAt - this.speechStartAt;
    const activeFrames = this.activeVoiceFrames;
    const chunks = this.utteranceChunks;
    this.resetBuffers();
    if (
      voicedMs >= MIN_SPEECH_MS &&
      activeFrames >= MIN_ACTIVE_FRAMES &&
      chunks.length > 0
    ) {
      const wav = encodeWavFromInt16(chunks, TARGET_SAMPLE_RATE);
      this.options.onUtterance(wav);
    }
  }

  private processFrame(input: Float32Array, sampleRate: number): void {
    if (this.muted || this.paused) {
      return;
    }

    let sumSq = 0;
    for (let i = 0; i < input.length; i++) {
      sumSq += input[i] * input[i];
    }
    const rms = Math.sqrt(sumSq / Math.max(1, input.length));
    const normalized = Math.min(1, rms / 0.14);
    this.options.onLevel?.(normalized);

    const pcm = downsampleToInt16(input, sampleRate);
    if (this.rawStreaming && this.options.onRawChunk) {
      this.rawChunks.push(pcm);
      if (this.rawChunks.length >= RAW_CHUNK_FRAMES) {
        const batch = this.rawChunks;
        this.rawChunks = [];
        const wavBuf = encodeWavBufferFromInt16(batch, TARGET_SAMPLE_RATE);
        this.options.onRawChunk(arrayBufferToBase64(wavBuf));
      }
    }

    if (!this.vadEnabled) {
      return;
    }

    const now = performance.now();
    const baseThreshold = Math.max(0.015, this.noiseFloor * 2.5);
    const threshold =
      now < this.echoGuardUntil
        ? Math.max(0.055, this.noiseFloor * 4.5)
        : baseThreshold;

    if (!this.speaking) {
      this.preRoll.push(pcm);
      if (this.preRoll.length > PRE_ROLL_CHUNKS) {
        this.preRoll.shift();
      }

      if (rms >= threshold) {
        this.consecutiveVoiceFrames++;
        if (this.consecutiveVoiceFrames >= 2 || rms >= threshold * 1.45) {
          this.speaking = true;
          this.speechStartAt = now;
          this.lastVoiceAt = now;
          this.activeVoiceFrames = 2;
          this.utteranceChunks = [...this.preRoll];
          this.preRoll = [];
          this.consecutiveVoiceFrames = 0;
          this.options.onSpeakingChange?.(true);
        }
      } else {
        this.consecutiveVoiceFrames = 0;
        this.noiseFloor = Math.min(
          0.03,
          Math.max(0.004, this.noiseFloor * 0.92 + rms * 0.08)
        );
      }
      return;
    }

    this.utteranceChunks.push(pcm);
    if (rms >= threshold * 0.72) {
      this.lastVoiceAt = now;
      this.activeVoiceFrames++;
    }

    if (
      now - this.lastVoiceAt >= SILENCE_HOLD_MS ||
      now - this.speechStartAt >= MAX_UTTERANCE_MS
    ) {
      this.flushCurrentUtterance();
    }
  }
}

/**
 * Plays continuous incoming 16kHz PCM WAV chunks seamlessly through Web Audio
 * when direct WebRTC peer audio is unavailable.
 */
export class ContinuousAudioPlayer {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private nextPlayTime = 0;
  private muted = true;
  private stopped = false;

  private ensureContext(): AudioContext | null {
    if (this.stopped || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.muted ? 0 : 1;
      this.gain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  async resume(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    return ctx.state === "running";
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.gain) {
      this.gain.gain.value = muted ? 0 : 1;
    }
    if (muted && this.ctx) {
      this.nextPlayTime = this.ctx.currentTime;
    }
  }

  async enqueueBase64Wav(audioBase64: string): Promise<void> {
    if (this.stopped || this.muted || !audioBase64) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.gain) return;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }
    try {
      const ab = base64ToArrayBuffer(audioBase64);
      const audioBuffer = await ctx.decodeAudioData(ab);
      if (this.stopped || this.muted) return;

      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(this.gain);

      const now = ctx.currentTime;
      if (this.nextPlayTime < now || this.nextPlayTime - now > 0.85) {
        this.nextPlayTime = now + 0.03;
      }
      src.start(this.nextPlayTime);
      this.nextPlayTime += audioBuffer.duration;
    } catch {
      // ignore malformed chunk
    }
  }

  stop(): void {
    this.stopped = true;
    this.gain = null;
    if (this.ctx && this.ctx.state !== "closed") {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}
