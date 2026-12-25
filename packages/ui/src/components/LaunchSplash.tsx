import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  resolveSplashRenderUrls,
  setGlobalSplashActive,
  useBrandSplashState,
} from '../brandLogo.ts';

interface LaunchSplashProps {
  ready: boolean;
  imageSrc?: string;
  minDurationMs?: number;
}

/** Pantalla de carga inicial con imagen pre-renderizada Móvil/PC desde KV y respaldo local instantáneo. */
export function LaunchSplash({
  ready,
  imageSrc = '/splash.png',
  minDurationMs = 900,
}: LaunchSplashProps) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [phase, setPhase] = useState<'enter' | 'exit' | 'done'>('enter');
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : false,
  );
  const [renderFailed, setRenderFailed] = useState(false);
  const startedAtRef = useRef<number>(Date.now());
  const { apiBase, config } = useBrandSplashState();

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setRenderFailed(false);
  }, [config.mobileRenderUpdatedAt, config.desktopRenderUpdatedAt]);

  useEffect(() => {
    setGlobalSplashActive(true);
    const remaining = Math.max(0, minDurationMs - (Date.now() - startedAtRef.current));
    const timer = window.setTimeout(() => setMinElapsed(true), remaining);
    return () => {
      window.clearTimeout(timer);
      setGlobalSplashActive(false);
    };
  }, [minDurationMs]);

  useEffect(() => {
    if (phase !== 'enter' || !minElapsed || !ready) return;
    setPhase('exit');
  }, [phase, minElapsed, ready]);

  useEffect(() => {
    if (phase !== 'exit') return;
    // Temporizador separado para evitar que el cambio de phase cancele la salida y deje activeSplash bloqueado
    const doneTimer = window.setTimeout(() => {
      setPhase('done');
      setGlobalSplashActive(false);
    }, 380);
    return () => window.clearTimeout(doneTimer);
  }, [phase]);

  if (phase === 'done' || typeof document === 'undefined') return null;

  const { mobileRenderUrl, desktopRenderUrl } = resolveSplashRenderUrls(apiBase, config);
  const activeCustomUrl = !renderFailed ? (isDesktop ? desktopRenderUrl : mobileRenderUrl) : '';
  const activeBgColor = isDesktop ? config.desktop.bgColor : config.mobile.bgColor;

  return createPortal(
    <div
      aria-hidden="true"
      style={{ backgroundColor: activeCustomUrl ? activeBgColor : '#040d3a' }}
      className={`fixed inset-0 z-[150] flex items-center justify-center overflow-hidden ${
        phase === 'exit' ? 'wc-splash-exit pointer-events-none' : 'wc-splash-enter'
      }`}
    >
      <div className="wc-splash-glow pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.16)_0%,transparent_65%)]" />

      {activeCustomUrl ? (
        <img
          src={activeCustomUrl}
          alt="WCAMBIOS"
          onError={() => setRenderFailed(true)}
          className="relative h-full w-full object-cover object-center select-none"
        />
      ) : (
        <img
          src={imageSrc}
          alt="WCAMBIOS"
          className="relative h-full w-full object-cover object-center select-none sm:max-w-md sm:object-contain"
        />
      )}
    </div>,
    document.body,
  );
}
