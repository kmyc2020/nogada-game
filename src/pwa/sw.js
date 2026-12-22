/**
 * 서비스 워커(M7-05): 게임 파일을 통째로 담아 두어 인터넷이 없어도 열린다.
 * `__VERSION__`과 `__FILES__`는 빌드 때 vite.config.ts가 채운다.
 * 새 판은 다 받은 뒤에도 기다렸다가, 화면이 '바꾸기'를 보내면 그때 바뀐다(놀던 중에 갑자기 바뀌지 않게).
 * 플레이 기록(저장)은 localStorage에 있고 여기서는 건드리지 않는다.
 */
const PREFIX = 'nogada-game-';
const CACHE = PREFIX + '__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'update') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const wanted = request.mode === 'navigate' ? './index.html' : request;
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(wanted, { ignoreSearch: true, ignoreVary: true }))
      .then((hit) => hit ?? fetch(request)),
  );
});
