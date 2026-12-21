import * as Crypto from 'expo-crypto';

export function createCspNonce(): string {
  const bytes = Crypto.getRandomBytes(16);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function injectCspNonce(htmlTemplate: string, nonce: string): string {
  return htmlTemplate.replaceAll('__CSP_NONCE__', nonce);
}
