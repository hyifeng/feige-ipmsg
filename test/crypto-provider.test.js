'use strict';

const assert = require('node:assert');
const { Buffer } = require('node:buffer');
const {
  createJsCryptoProvider,
  setCryptoProvider,
  getCryptoProvider,
  createIdentity,
  exportPrivateKey,
  importPrivateKey,
  signPayload,
  verifyPayload,
} = require('@feige/protocol');
const { createNodeCryptoProvider } = require('../apps/desktop/src/main/platform/crypto-node');

const js = createJsCryptoProvider();
const node = createNodeCryptoProvider();

const bytes = (hex) => Buffer.from(hex, 'hex');

function compareBytes(label, left, right) {
  assert.deepStrictEqual(Buffer.from(left), Buffer.from(right), label);
}

function main() {
  const message = Buffer.from('飞鸽 crypto provider 互操作', 'utf8');

  compareBytes('sha256', js.sha256(Buffer.from('a'), Buffer.from('b')), node.sha256(Buffer.from('a'), Buffer.from('b')));
  compareBytes('hmac', js.hmac(Buffer.from('key'), Buffer.from('a'), Buffer.from('b')), node.hmac(Buffer.from('key'), Buffer.from('a'), Buffer.from('b')));
  compareBytes('hkdf', js.hkdf(Buffer.from('ikm'), Buffer.from('salt'), Buffer.from('info'), 72), node.hkdf(Buffer.from('ikm'), Buffer.from('salt'), Buffer.from('info'), 72));
  compareBytes(
    'scrypt',
    js.scrypt(Buffer.from('password'), Buffer.from('1234567890abcdef'), { N: 1 << 14, r: 8, p: 1 }, 32),
    node.scrypt(Buffer.from('password'), Buffer.from('1234567890abcdef'), { N: 1 << 14, r: 8, p: 1 }, 32),
  );

  const edSeed = Buffer.alloc(32, 7);
  compareBytes('ed25519 pub', js.ed25519PublicKey(edSeed), node.ed25519PublicKey(edSeed));
  const jsSig = js.ed25519Sign(edSeed, message);
  const nodeSig = node.ed25519Sign(edSeed, message);
  compareBytes('ed25519 sig', jsSig, nodeSig);
  assert.equal(js.ed25519Verify(node.ed25519PublicKey(edSeed), message, nodeSig), true);
  assert.equal(node.ed25519Verify(js.ed25519PublicKey(edSeed), message, jsSig), true);
  assert.equal(node.ed25519Verify(js.ed25519PublicKey(edSeed), message, Buffer.from('00'.repeat(64), 'hex')), false);

  const xPrivA = Buffer.alloc(32, 3);
  const xPrivB = Buffer.alloc(32, 9);
  const pubA = js.x25519PublicKey(xPrivA);
  const pubB = node.x25519PublicKey(xPrivB);
  compareBytes('x25519 pub', pubA, node.x25519PublicKey(xPrivA));
  compareBytes('x25519 shared js', js.x25519SharedSecret(xPrivA, pubB), node.x25519SharedSecret(xPrivB, pubA));
  compareBytes('x25519 shared node', node.x25519SharedSecret(xPrivA, pubB), js.x25519SharedSecret(xPrivB, pubA));

  const key = Buffer.alloc(32, 5);
  const iv = Buffer.alloc(12, 6);
  const aad = Buffer.from('feige-aad');
  const sealedJs = js.aes256GcmEncrypt(key, iv, message, aad);
  const sealedNode = node.aes256GcmEncrypt(key, iv, message, aad);
  compareBytes('aes ciphertext', sealedJs.ciphertext, sealedNode.ciphertext);
  compareBytes('aes tag', sealedJs.tag, sealedNode.tag);
  compareBytes('aes decrypt cross', js.aes256GcmDecrypt(key, iv, sealedNode.ciphertext, sealedNode.tag, aad), message);

  const generated = js.ed25519GenerateKeypair();
  assert.equal(generated.privateKey.length, 32);
  assert.equal(generated.publicKey.length, 32);
  const generatedX = js.x25519GenerateKeypair();
  assert.equal(generatedX.privateKey.length, 32);
  assert.equal(generatedX.publicKey.length, 32);

  const original = getCryptoProvider();
  try {
    setCryptoProvider(node);
    const identity = createIdentity();
    const exported = exportPrivateKey(identity.privateKey);
    const imported = importPrivateKey(exported);
    assert.deepStrictEqual(imported, identity.privateKey);
    const signature = signPayload(identity.privateKey, { hello: 'node' });
    assert.equal(verifyPayload(identity.id, { hello: 'node' }, signature), true);
    setCryptoProvider(js);
    assert.equal(verifyPayload(identity.id, { hello: 'node' }, signature), true, 'JS provider 必须验证 Node provider 的签名');
  } finally {
    setCryptoProvider(original);
  }

  console.log('crypto provider 互操作测试通过 ✅');
}

main();
