import { randomUUID } from 'expo-crypto';

/** React Native kennt `crypto.randomUUID` nicht, das Studio braucht es für neue Clips und Texte. */
const target = globalThis as unknown as { crypto?: { randomUUID?: () => string } };
target.crypto ??= {};
target.crypto.randomUUID ??= randomUUID;
