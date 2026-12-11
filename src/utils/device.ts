export function getDeviceIdentity(): { deviceId: string; deviceName: string; platform: string } {
  const storageKey = 'gs_oms_device_id';
  let deviceId = '';
  try {
    deviceId = localStorage.getItem(storageKey) || '';
    if (!deviceId) {
      const rand = Math.random().toString(36).substring(2, 10).toUpperCase();
      deviceId = `DEV-${Date.now().toString(36).toUpperCase()}-${rand}`;
      localStorage.setItem(storageKey, deviceId);
    }
  } catch {
    deviceId = `DEV-SESSION-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Web';
  let platform = 'Web Workstation';
  if (/Windows/i.test(ua)) platform = 'Windows PC';
  else if (/Mac/i.test(ua)) platform = 'macOS';
  else if (/Linux/i.test(ua)) platform = 'Linux';
  else if (/Android/i.test(ua)) platform = 'Android';
  else if (/iPhone|iPad/i.test(ua)) platform = 'iOS';

  let browser = 'Browser';
  if (/Edg/i.test(ua)) browser = 'Edge';
  else if (/Chrome/i.test(ua)) browser = 'Chrome';
  else if (/Firefox/i.test(ua)) browser = 'Firefox';
  else if (/Safari/i.test(ua)) browser = 'Safari';

  return {
    deviceId,
    deviceName: `${platform} (${browser})`,
    platform,
  };
}
