/**
 * Nabd — WebAuthn (Passkeys) device module.
 * Real browser ceremonies: credentials.create() to enroll the device
 * authenticator (fingerprint / face / security key), credentials.get()
 * to sign in without a password. Registry is device-local by design —
 * passkeys never leave the device.
 */

const REG_KEY = "nabd_passkeys_v1";

export interface PasskeyReg {
  credId: string;
  userId: string;
  userName: string;
  device: string;
  createdAt: string;
}

export const passkeysSupported = (): boolean =>
  typeof navigator !== "undefined" &&
  !!navigator.credentials &&
  typeof window !== "undefined" &&
  "PublicKeyCredential" in window;

function getRegs(): PasskeyReg[] {
  try {
    return JSON.parse(localStorage.getItem(REG_KEY) ?? "[]") as PasskeyReg[];
  } catch {
    return [];
  }
}
function saveRegs(r: PasskeyReg[]) {
  localStorage.setItem(REG_KEY, JSON.stringify(r));
}

const b64 = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function regsForUser(userId: string): PasskeyReg[] {
  return getRegs().filter((r) => r.userId === userId);
}

export function anyRegs(): PasskeyReg[] {
  return getRegs();
}

function rpId(): string {
  const h = window.location.hostname;
  return h && h !== "" ? h : "localhost";
}

/** Enroll this device for a user — triggers the real OS biometric prompt */
export async function registerPasskey(user: { id: string; name: string; username: string }): Promise<PasskeyReg> {
  if (!passkeysSupported()) throw new Error("المتصفح لا يدعم مفاتيح المرور");
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userIdBytes = new TextEncoder().encode(user.id);
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: "نَبض — المنصة الطبية الآمنة", id: rpId() },
      user: { id: userIdBytes, name: user.username, displayName: user.name },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: { userVerification: "preferred", residentKey: "preferred" },
      timeout: 60_000,
      attestation: "none",
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("أُلغي تسجيل المفتاح");
  const reg: PasskeyReg = {
    credId: b64(cred.rawId),
    userId: user.id,
    userName: user.name,
    device: deviceLabel(),
    createdAt: new Date().toISOString(),
  };
  saveRegs([...getRegs().filter((r) => r.credId !== reg.credId), reg]);
  return reg;
}

/** Passwordless sign-in — returns the authenticated user id */
export async function assertPasskey(): Promise<string> {
  if (!passkeysSupported()) throw new Error("المتصفح لا يدعم مفاتيح المرور");
  const regs = getRegs();
  if (regs.length === 0) throw new Error("لا مفاتيح مسجلة على هذا الجهاز");
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: rpId(),
      userVerification: "required",
      timeout: 60_000,
      allowCredentials: regs.map((r) => ({
        type: "public-key" as const,
        id: Uint8Array.from(atob(r.credId.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
      })),
    },
  })) as PublicKeyCredential | null;
  if (!assertion) throw new Error("أُلغيت المصادقة");
  const credId = b64(assertion.rawId);
  const reg = regs.find((r) => r.credId === credId);
  if (!reg) throw new Error("مفتاح غير معروف");
  return reg.userId;
}

export function removePasskey(credId: string) {
  saveRegs(getRegs().filter((r) => r.credId !== credId));
}

function deviceLabel(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua)) return "Apple — Face ID / Touch ID";
  if (/Android/.test(ua)) return "Android — بصمة الجهاز";
  if (/Windows/.test(ua)) return "Windows — Windows Hello";
  if (/Mac/.test(ua)) return "macOS — Touch ID";
  return "مفتاح أمان خارجي";
}
