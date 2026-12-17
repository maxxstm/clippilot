// Ergänzt app.json: Basis-Pfad für das Web-Hosting unter einem Unterordner (GitHub Pages, D-051).
// EXPO_PUBLIC_BASE_PATH="/clippilot" → https://<name>.github.io/clippilot/
module.exports = ({ config }) => {
  const raw = (process.env.EXPO_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');
  const baseUrl = raw ? (raw.startsWith('/') ? raw : `/${raw}`) : undefined;
  return baseUrl ? { ...config, experiments: { ...config.experiments, baseUrl } } : config;
};
