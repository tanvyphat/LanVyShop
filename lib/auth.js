import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";

const COOKIE_NAME = "lanvy_admin";
const SESSION_SECONDS = 8 * 60 * 60;

function sessionSecret() {
  const secret = process.env.SESSION_SECRET || "";
  if (secret.length < 32) throw new Error("SESSION_SECRET phải có ít nhất 32 ký tự.");
  return secret;
}

export function verifyAdminCredentials(email, password) {
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const passwordHash = process.env.ADMIN_PASSWORD_HASH || "";
  if (!adminEmail || !passwordHash || !email || !password) return false;

  const [salt, expectedHex] = passwordHash.split(":");
  if (!salt || !/^[a-f0-9]{128}$/i.test(expectedHex || "")) return false;
  if (String(email).trim().toLowerCase() !== adminEmail) return false;

  try {
    const actual = scryptSync(String(password), salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    return expected.length === actual.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function createSessionToken(email) {
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    sub: String(email).trim().toLowerCase(),
    iat: now,
    exp: now + SESSION_SECONDS
  })).toString("base64url");
  const signature = createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function readSession(cookieHeader = "") {
  const cookie = String(cookieHeader).split(";").map(part => part.trim())
    .find(part => part.startsWith(`${COOKIE_NAME}=`));
  if (!cookie) return null;

  const token = cookie.slice(COOKIE_NAME.length + 1);
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;

  try {
    const expected = createHmac("sha256", sessionSecret()).update(payload).digest();
    const supplied = Buffer.from(signature, "base64url");
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;

    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    if (!adminEmail || data.sub !== adminEmail || !Number.isFinite(data.exp) || data.exp <= Date.now() / 1000) {
      return null;
    }
    return { email: data.sub, expiresAt: data.exp };
  } catch {
    return null;
  }
}

export function sessionCookie(token) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_SECONDS}`;
}

export function expiredSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}
