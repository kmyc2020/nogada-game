/**
 * 홈 화면 설치·오프라인·새 버전 알림(M7-05)의 화면 쪽.
 * 새 버전을 다 받으면 `updateReady`가 켜진다. 게임을 막 열었을 때면 묻지 않고 바로 바꾼다.
 */
import { isShell } from './shell';

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaState {
  /** 새 버전을 받아 두어 바꿀 수 있음 */
  updateReady: boolean;
  /** 브라우저가 '홈 화면에 추가' 창을 띄울 수 있음 */
  canInstall: boolean;
  /** 이미 앱처럼 열려 있음 */
  installed: boolean;
}

/** 연 지 이만큼 안에 새 버전을 찾으면 바로 바꾼다 */
const FRESH_MS = 4000;
const CHECK_MS = 30 * 60 * 1000;

let state: PwaState = { updateReady: false, canInstall: false, installed: false };
let waiting: ServiceWorker | null = null;
let prompt: InstallPrompt | null = null;
let reloading = false;
const listeners = new Set<() => void>();

const set = (patch: Partial<PwaState>) => {
  state = { ...state, ...patch };
  for (const l of listeners) l();
};

export const pwaState = (): PwaState => state;
export function subscribePwa(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** 새 버전으로 바꾼다. 바뀌면 화면이 저절로 새로고침된다(진행은 화면을 떠날 때 저장된다) */
export function applyUpdate(): void {
  if (!waiting) return location.reload();
  reloading = true;
  waiting.postMessage('update');
}

export async function askInstall(): Promise<void> {
  const p = prompt;
  if (!p) return;
  prompt = null;
  set({ canInstall: false });
  await p.prompt();
}

export function startPwa(): void {
  set({
    installed:
      isShell() ||
      matchMedia('(display-mode: standalone)').matches ||
      (navigator as { standalone?: boolean }).standalone === true,
  });
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e as InstallPrompt;
    set({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => set({ canInstall: false, installed: true }));

  const params = new URLSearchParams(location.search);
  // 개발 서버와 E2E에서는 끈다(`?sw=1`이면 켠다)
  const on = import.meta.env.PROD && !isShell() && (!params.has('test') || params.has('sw'));
  if (!on || !('serviceWorker' in navigator)) return;
  const opened = performance.now();
  const found = (worker: ServiceWorker | null) => {
    // 처음 설치되는 것은 새 버전이 아니다
    if (!worker || !navigator.serviceWorker.controller) return;
    waiting = worker;
    if (performance.now() - opened < FRESH_MS) applyUpdate();
    else set({ updateReady: true });
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloading) return;
    reloading = false;
    location.reload();
  });
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      found(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') found(worker);
        });
      });
      const check = () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => undefined);
      };
      document.addEventListener('visibilitychange', check);
      setInterval(check, CHECK_MS);
    })
    // 등록하지 못해도(시크릿 모드 등) 게임은 그대로 된다
    .catch(() => undefined);
}
