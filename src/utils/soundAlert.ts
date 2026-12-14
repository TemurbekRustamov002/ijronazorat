import { TaskPriority } from '../types';

const SOUND_PREF_KEY = 'ijronazorat_sound_enabled';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isSoundEnabled(): boolean {
  try {
    const val = localStorage.getItem(SOUND_PREF_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_PREF_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

export function unlockAudioOnGesture(): void {
  getAudioContext();
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  volume: number,
  type: OscillatorType = 'sine'
) {
  const start = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export function playTaskNotificationSound(
  priority: TaskPriority = 'medium',
  force = false
): void {
  if (!force && !isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (priority === 'high') {
      // Shoshilinch (Yuqori muhimlik): aniq 2 siklli tezkor ogohlantirish signali
      playTone(ctx, 880, 0.0, 0.14, 0.24, 'triangle');
      playTone(ctx, 1174.66, 0.14, 0.14, 0.26, 'triangle');
      playTone(ctx, 1396.91, 0.28, 0.22, 0.28, 'triangle');
      playTone(ctx, 880, 0.56, 0.14, 0.24, 'triangle');
      playTone(ctx, 1174.66, 0.70, 0.14, 0.26, 'triangle');
      playTone(ctx, 1396.91, 0.84, 0.26, 0.28, 'triangle');
    } else if (priority === 'medium') {
      // O'rta muhimlik: ikki bosqichli ravon signal
      playTone(ctx, 659.25, 0.0, 0.16, 0.2, 'sine');
      playTone(ctx, 987.77, 0.16, 0.28, 0.22, 'sine');
    } else {
      // Oddiy muhimlik: yengil qo'ng'iroqcha
      playTone(ctx, 587.33, 0.0, 0.26, 0.16, 'sine');
    }
  } catch {
    // Audio playback blocked before user gesture
  }
}

export function playInProgressReminderSound(isUrgent = false, force = false): void {
  if (!force && !isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (isUrgent) {
      // Muddati yaqin yoki kechikkan jarayondagi topshiriqni topshirish eslatmasi
      playTone(ctx, 523.25, 0.0, 0.16, 0.2, 'triangle');
      playTone(ctx, 659.25, 0.16, 0.16, 0.22, 'triangle');
      playTone(ctx, 783.99, 0.34, 0.26, 0.24, 'triangle');
    } else {
      // Muntazam topshirish eslatmasi
      playTone(ctx, 523.25, 0.0, 0.18, 0.16, 'sine');
      playTone(ctx, 659.25, 0.18, 0.24, 0.18, 'sine');
    }
  } catch {
    // Audio playback blocked before user gesture
  }
}
