import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { db } from '../../../infrastructure/database/client';
import { signingKeys } from '../../../infrastructure/database/schema';
import { encrypt, decrypt } from '../../../infrastructure/crypto/encryption';
import { randomToken } from '../../../infrastructure/crypto/random';

export async function getOrCreateActiveSigningKey() {
  const existing = await db
    .select()
    .from(signingKeys)
    .where(eq(signingKeys.isActive, true))
    .limit(1);

  if (existing.length > 0) {
    return existing[0];
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const kid = randomToken(8);
  const [created] = await db
    .insert(signingKeys)
    .values({
      kid,
      algorithm: 'RS256',
      publicKey,
      privateKeyEncrypted: encrypt(privateKey),
      isActive: true,
    })
    .returning();

  return created;
}

export async function signJwt(
  payload: Record<string, unknown>,
  expiresInSeconds = 3600
): Promise<string> {
  const key = await getOrCreateActiveSigningKey();
  const privateKey = decrypt(key.privateKeyEncrypted);
  return jwt.sign(payload, privateKey, {
    algorithm: 'RS256',
    keyid: key.kid,
    expiresIn: expiresInSeconds,
  });
}

export async function getJwks() {
  const keys = await db
    .select()
    .from(signingKeys)
    .where(eq(signingKeys.isActive, true));

  if (keys.length === 0) {
    const created = await getOrCreateActiveSigningKey();
    keys.push(created);
  }

  return {
    keys: keys.map((k) => {
      const pubObj = crypto.createPublicKey(k.publicKey);
      const jwk = pubObj.export({ format: 'jwk' }) as Record<string, unknown>;
      return {
        ...jwk,
        kid: k.kid,
        use: 'sig',
        alg: k.algorithm,
      };
    }),
  };
}
