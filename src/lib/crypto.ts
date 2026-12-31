// SHA-256 hash helper using Web Crypto API
export const DEFAULT_ADMIN_PASSWORD = '12345678';

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Precomputed SHA-256 of "12345678" with app salt
const SALT = 'cb1_nk_party_eval_v1::';

export async function hashAdminPassword(password: string): Promise<string> {
  return sha256Hex(`${SALT}${password}`);
}

export async function verifyAdminPassword(
  inputPassword: string,
  storedHash?: string
): Promise<boolean> {
  const inputHash = await hashAdminPassword(inputPassword);
  const targetHash =
    storedHash && storedHash.length === 64
      ? storedHash
      : await hashAdminPassword(DEFAULT_ADMIN_PASSWORD);
  return inputHash === targetHash;
}
