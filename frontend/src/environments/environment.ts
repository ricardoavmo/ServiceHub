const devHost =
  typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';

export const environment = {
  production: false,
  apiUrl: `http://${devHost}:8080/api`,
  wsUrl: `ws://${devHost}:8080/ws`,
  geocodingProvider: 'nominatim' as 'nominatim' | 'google',
  googleMapsApiKey: '',
  mapTilesUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  culqiPublicKey: '',
};
