import * as Linking from 'expo-linking';

import { publicUrl } from '@/lib/basePath';

const PAGES = { privacy: '/datenschutz.html', terms: '/nutzung.html' };

export const openLegal = (page: keyof typeof PAGES) => void Linking.openURL(publicUrl(PAGES[page]));
