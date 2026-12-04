// Fake secrets for tests. None of them is a real key.

/** Deterministic fake key material of length n (mixed case and digits, high entropy). */
export const fake = (n: number, seed = 7): string =>
  Array.from({ length: n }, (_, i) => 'aB3dE5gH7jK9mN1pQrS2tU4vW6xY8z0C'[(i * seed + 3) % 32]).join(
    '',
  )

export const SAMPLE_KEYS = {
  aws: 'AKIAZ3MSJV4WWEQ7RPNE',
  github: `ghp_${fake(36)}`,
  openai: `sk-proj-${fake(74)}T3BlbkFJ${fake(74, 11)}`,
  anthropic: `sk-ant-api03-${fake(93)}AA`,
  slack: `xoxb-1234567890123-1234567890123-${fake(24)}`,
  privateKey: `-----BEGIN RSA PRIVATE KEY-----\n${fake(64)}\n${fake(64, 11)}\n-----END RSA PRIVATE KEY-----`,
}
