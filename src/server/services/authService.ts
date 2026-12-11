import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import type { PublicUser, UserRole } from '../models/types.ts';

const BCRYPT_ROUNDS = 10;
const JWT_EXPIRATION = '24h';

// Read JWT_SECRET from environment or generate an ephemeral CSPRNG secret in memory
const runtimeSecretString =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const JWT_KEY = new TextEncoder().encode(runtimeSecretString);

export interface AuthTokenPayload {
  userId: number;
  email: string;
  role: UserRole;
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  plainPassword: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plainPassword, hash);
}

export async function signAuthToken(user: PublicUser): Promise<string> {
  return new SignJWT({
    email: user.email,
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(JWT_EXPIRATION)
    .sign(JWT_KEY);
}

export async function verifyAuthToken(token: string): Promise<AuthTokenPayload> {
  const { payload } = await jwtVerify(token, JWT_KEY);
  const userId = Number(payload.sub);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new Error('Invalid token subject');
  }
  return {
    userId,
    email: String(payload.email ?? ''),
    role: (payload.role as UserRole) ?? 'USER',
  };
}
