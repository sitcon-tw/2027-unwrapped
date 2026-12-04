// Second look at the only free text in the string, the agent's verdicts, after decoding.
// finalize already refuses secrets; this guards against a hand-edited or foreign string
// (PLAN: 「含疑似密鑰就拒收」). High-confidence prefixes only, so ordinary prose never trips it.

import { type Payload, PayloadKey, SemanticKey } from '@unwrapped/codec'

/** High-confidence secret shapes. Each needs a body long enough to be a real key. */
const SECRET_PATTERNS: readonly RegExp[] = [
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, // AWS access key id
  /\bgh[pousr]_[A-Za-z0-9]{20,}/, // GitHub tokens
  /\bgithub_pat_[A-Za-z0-9_]{20,}/, // GitHub fine-grained PAT
  /\bsk-ant-[A-Za-z0-9_-]{16,}/, // Anthropic
  /\bsk-(?:proj-|live_|test_)?[A-Za-z0-9_-]{16,}/, // OpenAI, Stripe
  /\bxox[abposr]-[A-Za-z0-9-]{10,}/, // Slack
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/, // PEM private keys
  /-----BEGIN/, // any PEM block
  /\bAIza[0-9A-Za-z_-]{35}\b/, // Google API key
  /\bglpat-[A-Za-z0-9_-]{20,}/, // GitLab PAT
  /\bnpm_[A-Za-z0-9]{36}\b/, // npm
  /\bhf_[A-Za-z0-9]{30,}/, // Hugging Face
]

/** True when the text contains something that looks like a credential. */
export function looksLikeSecret(text: string): boolean {
  // Zero-width characters must not split a key past the patterns.
  const flat = text.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
  return SECRET_PATTERNS.some((re) => re.test(flat))
}

/** True when any verdict in the payload looks like it carries a secret. */
export function payloadHasSecret(payload: Payload): boolean {
  const verdicts = payload[PayloadKey.semantic]?.[SemanticKey.verdicts] ?? []
  return verdicts.some(looksLikeSecret)
}
