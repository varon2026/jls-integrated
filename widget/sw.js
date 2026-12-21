/* 레벨테스트 위젯을 '앱으로 설치'할 수 있게 하려고 둔 서비스워커.
   저장(캐시)은 일부러 안 한다 — 예약 숫자가 옛 값으로 남으면 안 되기 때문. 요청은 그대로 인터넷으로 간다.
   이 파일이 widget/ 폴더 안에 있어서 홈페이지 다른 화면(통합관리 등)에는 영향이 없다. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { e.respondWith(fetch(e.request)); });
