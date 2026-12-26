// '차원 균열 수비대'를 지웠어요. 이 파일은 기기에 남아 있던 게임 저장 파일을 지우고 스스로 물러나요.
// 다른 게임의 캐시와 서비스워커는 건드리지 않아요.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('rift-')).map(k => caches.delete(k)));
    await self.registration.unregister();
    // 게임이 열려 있던 창은 게임 목록으로 보내요.
    const scope = self.registration.scope;
    const wins = await self.clients.matchAll({ type: 'window' });
    wins.filter(c => c.url.startsWith(scope)).forEach(c => c.navigate(new URL('../', scope).href).catch(() => {}));
  })());
});
