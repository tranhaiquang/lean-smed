// Không lưu trang hay dữ liệu CO vào bộ nhớ đệm.
async function currentDevice() {
  const cache = await caches.open('smed-device');
  return (await cache.match('/push-device'))?.text();
}

self.addEventListener('push', (event) => {
  event.waitUntil(displayReminder(event.data.json()));
});

async function displayReminder({ device, job, expires }) {
  if (!device || Date.now() >= expires || await currentDevice() !== device) return;
  const res = await fetch('/api/push/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ job, device }),
  });
  if (!res.ok) return;
  const co = await res.json();
  if (Date.now() >= co.planned_start || await currentDevice() !== device) return;
  const time = new Date(co.planned_start).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  await self.registration.showNotification(`Sắp chuyển đổi lúc ${time}`, {
    body: `Chuyền ${co.line_id} · ${co.co_id}`,
    icon: '/smed-192.png',
    tag: `smed-${co.co_id}`,
    data: { device, id: co.co_id },
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { device, id } = event.notification.data;
  event.waitUntil(currentDevice().then((active) =>
    self.clients.openWindow(active === device ? `/co/${encodeURIComponent(id)}` : '/')
  ));
});
