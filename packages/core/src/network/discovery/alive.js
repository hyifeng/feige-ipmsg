'use strict';

const { Buffer } = require('buffer');
const { getCryptoProvider, base64UrlEncode, base64UrlDecode } = require('@feige/protocol');

const RAW_KEY_BYTES = 32;
const ID_BYTES = 8;
const SEQ_BYTES = 4;
const SIG_BYTES = 64;
const TOKEN_BYTES = ID_BYTES + SEQ_BYTES + SIG_BYTES;

/**
 * 轻量在线证明。
 *
 * BR_ENTRY 里携带一个会话公钥；之后每 10 秒只广播一个紧凑的 BR_ALIVE：
 *   id(8) + seq(4) + Ed25519 签名(64)
 *
 * id 由会话公钥哈希派生，不包含昵称、主机、地址或完整身份。
 * 只有已经通过签名 BR_ENTRY/ANSENTRY 拿到会话公钥的 peer 才能验证。
 */
class AliveSession {
  constructor() {
    const { publicKey, privateKey } = getCryptoProvider().ed25519GenerateKeypair();
    this.privateKey = privateKey;
    const raw = Buffer.from(publicKey);
    this.id = base64UrlEncode(Buffer.from(getCryptoProvider().sha256(raw)).subarray(0, ID_BYTES));
    this.publicKeyToken = base64UrlEncode(raw);
    this.seq = 0;
    this.idBuffer = base64UrlDecode(this.id);
  }

  profileFields() {
    return {
      aliveId: this.id,
      aliveKey: this.publicKeyToken,
    };
  }

  nextToken() {
    this.seq = (this.seq + 1) >>> 0;
    if (this.seq === 0) this.seq = 1;
    const seq = Buffer.alloc(SEQ_BYTES);
    seq.writeUInt32BE(this.seq, 0);
    const data = Buffer.concat([this.idBuffer, seq]);
    const signature = Buffer.from(getCryptoProvider().ed25519Sign(this.privateKey, data));
    return base64UrlEncode(Buffer.concat([data, signature]));
  }

  static parse(token) {
    let buffer;
    try {
      buffer = base64UrlDecode(String(token || ''));
    } catch {
      return null;
    }
    if (buffer.length !== TOKEN_BYTES) return null;
    return {
      id: base64UrlEncode(Buffer.from(buffer.subarray(0, ID_BYTES))),
      seq: buffer.readUInt32BE(ID_BYTES),
      data: Buffer.from(buffer.subarray(0, ID_BYTES + SEQ_BYTES)),
      signature: Buffer.from(buffer.subarray(ID_BYTES + SEQ_BYTES)),
    };
  }

  static verify(parsed, publicKeyToken) {
    if (!parsed || !parsed.signature || !parsed.data) return false;
    try {
      const raw = base64UrlDecode(String(publicKeyToken || ''));
      if (raw.length !== RAW_KEY_BYTES) return false;
      return getCryptoProvider().ed25519Verify(raw, parsed.data, parsed.signature);
    } catch {
      return false;
    }
  }
}

module.exports = { AliveSession };
