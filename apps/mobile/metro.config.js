// Die Bewertung der eigenen Videos (D-096) liegt bei den Edge Functions und wird von der App mitbenutzt.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, '../../supabase/functions/_shared/ideas')];

module.exports = config;
