import { jwtVerify, SignJWT } from "jose";

export const sessionLifetime = 12 * 60 * 60;
const audience = "inferwise-library";
const issuer = "inferwise";
const key = (secret: string) => new TextEncoder().encode(secret);

// The JWT carries only a random session ID. The database decides who owns it.
export async function signSession(id: string, secret: string) {
  if (secret.length < 32) throw Error("Missing signing key");
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setJti(id)
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(key(secret));
}

export async function sessionId(token: string | undefined, secret: string) {
  if (!token || token.length > 1024 || secret.length < 32) return undefined;
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      algorithms: ["HS256"],
      issuer,
      audience,
      typ: "JWT",
      maxTokenAge: "12h",
      requiredClaims: ["exp", "iat", "jti"],
    });
    return payload.jti && /^[a-zA-Z0-9_-]{43}$/.test(payload.jti) ? payload.jti : undefined;
  } catch {
    return undefined;
  }
}
