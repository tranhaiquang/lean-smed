export const pushKey = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_VAPID_KEY
  : document.querySelector('meta[name="smed-vapid"]')?.content;
const binding = '/push-device';

export async function requestPushPermission() {
  if (!pushKey || !('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) return false;
  try {
    return (Notification.permission === 'default'
      ? await Notification.requestPermission()
      : Notification.permission) === 'granted';
  } catch {
    return false;
  }
}

/** @param {string} userId @param {string} pin */
export async function enablePush(userId, pin) {
  if (!pushKey || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    throw new Error('Push unavailable');
  }
  await navigator.serviceWorker.register('/smed-sw.js');
  const registration = await navigator.serviceWorker.ready;
  const previous = await registration.pushManager.getSubscription();
  if (previous) await previous.unsubscribe();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: pushKey,
  });
  try {
    const res = await fetch('/api/push', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, pin, subscription }), signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error('Registration failed');
    const { id } = await res.json();
    const cache = await caches.open('smed-device');
    await cache.put(binding, new Response(id));
  } catch (e) {
    await subscription.unsubscribe();
    throw e;
  }
}

export async function pushEnabled() {
  if (!pushKey || !('caches' in window) || !('Notification' in window) || Notification.permission !== 'granted') return false;
  const cache = await caches.open('smed-device');
  return !!(await cache.match(binding)) && !!(await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription());
}

export async function disablePush() {
  if (!('caches' in window) || !('serviceWorker' in navigator)) return;
  const cache = await caches.open('smed-device');
  const id = await (await cache.match(binding))?.text();
  if (!id) return;
  await cache.delete(binding);
  const registration = await navigator.serviceWorker.getRegistration();
  await Promise.allSettled([
    fetch('/api/push', { method: 'DELETE', body: JSON.stringify({ id }), keepalive: true }),
    registration?.pushManager.getSubscription().then((sub) => sub?.unsubscribe()),
    registration?.getNotifications().then((items) => items.forEach((n) => n.close())),
  ]);
}
