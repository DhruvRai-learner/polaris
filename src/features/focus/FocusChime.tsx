import { useEffect, useRef, useState } from 'react';

function ring(ctx: AudioContext) {
  [523.25, 783.99].forEach((hz,index) => {
    const at = ctx.currentTime + index * .17;
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0,at);
    gain.gain.linearRampToValueAtTime(.085,at+.03);
    gain.gain.exponentialRampToValueAtTime(.0001,at+1.3);
    tone.connect(gain).connect(ctx.destination);
    tone.start(at);
    tone.stop(at+1.35);
  });
}

export function FocusChime({ended}:{ended:boolean}) {
  const audio = useRef<AudioContext | null>(null);
  const [enabled,setEnabled] = useState(false);
  const [error,setError] = useState(false);
  useEffect(() => () => { void audio.current?.close(); audio.current = null; },[]);
  useEffect(() => {
    if (ended && enabled && audio.current) {
      ring(audio.current);
      setEnabled(false);
    }
  },[ended,enabled]);
  async function toggle() {
    if (enabled) { setEnabled(false); return; }
    try {
      const ctx = audio.current ??= new AudioContext();
      await ctx.resume();
      if (audio.current === ctx) { ring(ctx); setEnabled(true); setError(false); }
    } catch { setError(true); }
  }
  if (ended) return null;
  return <div className="focus-sound"><button className="hy-button" type="button" aria-pressed={enabled} onClick={toggle}>
    ♫ &nbsp; End chime · {enabled ? 'On' : 'Off'}</button>
    {enabled && <small>Keep Focus open to hear the chime.</small>}
    {error && <small role="status">Sound unavailable in this browser.</small>}
  </div>;
}
