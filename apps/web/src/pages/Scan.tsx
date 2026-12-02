import { useEffect, useRef, useState } from 'react';
import { parseVerifyLink } from '@sealed/core';
import { Icon } from '../components/icons.tsx';
import { AppShell, MobileHead } from '../components/shell.tsx';
import { navigate } from '../lib/router.ts';

interface Detector { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> }
declare global {
  interface Window { BarcodeDetector?: new (opts: { formats: string[] }) => Detector }
}

function openLink(raw: string): string | null {
  try {
    const link = raw.trim();
    parseVerifyLink(link);
    const frag = link.includes('#') ? link.slice(link.indexOf('#') + 1) : `/v/${link.replace(/^\/?v\//, '')}`;
    navigate(frag.startsWith('/') ? frag : `/${frag}`);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

export function ScanPage() {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState<'off' | 'on' | 'unsupported'>('off');
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const supported = typeof window !== 'undefined' && !!window.BarcodeDetector;

  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  const startCamera = async () => {
    if (!window.BarcodeDetector) { setCamera('unsupported'); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      stream.current = s;
      setCamera('on');
      const det = new window.BarcodeDetector({ formats: ['qr_code'] });
      requestAnimationFrame(async function loop() {
        const v = video.current;
        if (!v || !stream.current) return;
        if (v.srcObject !== s) { v.srcObject = s; await v.play().catch(() => {}); }
        try {
          const codes = await det.detect(v);
          if (codes[0]) {
            const err = openLink(codes[0].rawValue);
            if (!err) { s.getTracks().forEach((t) => t.stop()); return; }
            setError("That QR isn't a Sealed receipt.");
          }
        } catch { /* frame not ready */ }
        requestAnimationFrame(loop);
      });
    } catch {
      setError('Camera permission was refused. Paste the link instead, or use your phone camera app.');
    }
  };

  const fromImage = async (file: File) => {
    if (!window.BarcodeDetector) { setError('This browser cannot read QR images. Paste the link instead.'); return; }
    const bmp = await createImageBitmap(file);
    const codes = await new window.BarcodeDetector({ formats: ['qr_code'] }).detect(bmp);
    if (!codes[0]) { setError('No QR code found in that picture.'); return; }
    setError(openLink(codes[0].rawValue));
  };

  return (
    <AppShell active="verify">
      <MobileHead />
      <div className="col" style={{ maxWidth: 560, gap: 18, margin: '0 auto', width: '100%' }}>
        <div className="col a-up" style={{ gap: 6 }}>
          <h1 className="h1">Verify a receipt</h1>
          <p className="ink2" style={{ margin: 0 }}>The quickest way: point your normal phone camera at the receipt's QR. No app needed. You can also scan here or paste the link.</p>
        </div>
        <div className="card a-up d1" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ aspectRatio: '1 / 1', borderRadius: 20, background: '#0A0E0C', overflow: 'hidden', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {camera === 'on' ? (
              <video ref={video} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div className="col" style={{ alignItems: 'center', gap: 12, color: '#B7C9BE', textAlign: 'center', padding: 24 }}>
                <Icon name="qr" size={48} color="#DDF36A" width={1.5} />
                <span style={{ fontSize: 14 }}>{camera === 'unsupported' || !supported ? 'In-app scanning needs Chrome on Android. Use your camera app or paste the link below.' : 'Allow the camera to scan a receipt QR.'}</span>
              </div>
            )}
            <div aria-hidden="true" style={{ position: 'absolute', inset: '14%', border: `3px solid ${error ? '#FB7185' : '#DDF36A'}`, borderRadius: 24, pointerEvents: 'none' }} />
          </div>
          {error && <p className="notice notice-bad" style={{ margin: 0 }} role="alert"><Icon name="x" size={16} color="var(--red-ink-2)" />{error}</p>}
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary grow a-press" onClick={startCamera} disabled={camera === 'on' || !supported}><Icon name="camera" size={18} color="#FFFFFF" />Scan with camera</button>
            <label className="btn btn-ghost grow a-press" style={{ cursor: 'pointer' }}>
              <Icon name="download" size={18} />Upload a photo
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && fromImage(e.target.files[0])} />
            </label>
          </div>
        </div>
        <form className="card a-up d2" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={(e) => { e.preventDefault(); setError(openLink(text)); }}>
          <label className="label" htmlFor="link">Or paste the receipt link</label>
          <input id="link" className="input" placeholder="https://…/#/v/…" value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn btn-ink a-press" disabled={!text.trim()}>Check receipt</button>
        </form>
      </div>
    </AppShell>
  );
}
