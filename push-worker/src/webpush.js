// Web Push：VAPID（RFC 8292）與內容加密（RFC 8291／8188 aes128gcm）。只用 WebCrypto，Cloudflare Workers 與 Node 都能跑。
const enc = new TextEncoder();

export const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromB64u = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

function concat(...parts) {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let offset = 0;
    for (const p of parts) { out.set(p, offset); offset += p.length; }
    return out;
}

async function hkdf(salt, ikm, info, length) {
    const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

const ECDH = { name: 'ECDH', namedCurve: 'P-256' };

/** 用收件瀏覽器的公鑰與 auth 加密。第三個參數只給測試指定固定金鑰用。 */
export async function encryptPayload({ p256dh, auth }, plaintext, { asPrivateJwk, asPublic, salt } = {}) {
    const uaPublic = fromB64u(p256dh);
    let privateKey, publicRaw;
    if (asPrivateJwk) {
        privateKey = await crypto.subtle.importKey('jwk', asPrivateJwk, ECDH, false, ['deriveBits']);
        publicRaw = fromB64u(asPublic);
    } else {
        const pair = await crypto.subtle.generateKey(ECDH, false, ['deriveBits']);
        privateKey = pair.privateKey;
        publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
    }
    const uaKey = await crypto.subtle.importKey('raw', uaPublic, ECDH, false, []);
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, privateKey, 256));
    const ikm = await hkdf(fromB64u(auth), shared, concat(enc.encode('WebPush: info\0'), uaPublic, publicRaw), 32);
    const useSalt = salt || crypto.getRandomValues(new Uint8Array(16));
    const cek = await hkdf(useSalt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
    const nonce = await hkdf(useSalt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
    const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
    const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(plaintext, new Uint8Array([2]))));
    // 標頭：salt、record size 4096、公鑰長度、公鑰
    return concat(useSalt, new Uint8Array([0, 0, 16, 0, publicRaw.length]), publicRaw, cipher);
}

export async function vapidHeaders(endpoint, vapid, now = Date.now()) {
    const part = obj => b64u(enc.encode(JSON.stringify(obj)));
    const data = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: 'https://github.com/Siixii00/siios' })}`;
    const key = await crypto.subtle.importKey('jwk', vapid.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(data));
    return { Authorization: `vapid t=${data}.${b64u(signature)}, k=${vapid.publicKey}` };
}

export async function sendPush(subscription, message, vapid) {
    const body = await encryptPayload(subscription.keys, enc.encode(JSON.stringify(message)));
    return fetch(subscription.endpoint, {
        method: 'POST',
        headers: { ...(await vapidHeaders(subscription.endpoint, vapid)), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
        body
    });
}
