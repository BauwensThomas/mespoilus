// Appareil et navigateur déduits du user-agent, pour les statistiques de clics.
export function deviceOf(ua: string): string {
  if (/iPad|Tablet|(Android(?!.*Mobile))/i.test(ua)) return 'tablette';
  if (/Mobi|iPhone|Android/i.test(ua)) return 'mobile';
  return 'ordinateur';
}

export function browserOf(ua: string): string {
  if (/FBAN|FBAV|FB_IAB/.test(ua)) return 'Facebook (appli)';
  if (/Instagram/.test(ua)) return 'Instagram (appli)';
  if (/Edg\//.test(ua)) return 'Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/Firefox|FxiOS/.test(ua)) return 'Firefox';
  if (/Chrome|CriOS/.test(ua)) return 'Chrome';
  if (/Safari/.test(ua)) return 'Safari';
  return 'Autre';
}
