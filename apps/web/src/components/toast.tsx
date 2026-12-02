import { useEffect, useState } from 'react';

let push: (msg: string) => void = () => {};

export function toast(msg: string): void {
  push(msg);
}

export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    push = (m) => {
      setMsg(m);
      clearTimeout(t);
      t = setTimeout(() => setMsg(null), 2600);
    };
    return () => clearTimeout(t);
  }, []);
  return msg ? (
    <div className="toast a-up" role="status" aria-live="polite">
      {msg}
    </div>
  ) : null;
}
