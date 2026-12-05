// '방랑 궁수'를 지웠어요. 이 파일은 아이폰에 남아 있던 궁수 저장 파일을 지우고 스스로 물러나요.
// 하위 폴더 게임(escape/, janggi/, defense/)의 캐시와 서비스워커는 건드리지 않아요.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('archer-')).map(k => caches.delete(k)));
    await self.registration.unregister();
    const wins = await self.clients.matchAll({ type: 'window' });
    const scope = new URL(self.registration.scope).pathname;
    // 궁수 화면이 열려 있던 창만 새로 고쳐서 새 목록 페이지가 보이게 해요.
    wins.filter(c => new URL(c.url).pathname === scope || new URL(c.url).pathname === scope + 'index.html')
        .forEach(c => c.navigate(c.url).catch(() => {}));
  })());
});
