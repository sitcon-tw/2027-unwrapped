//! Delete tokens: 32 random bytes, base64url without padding (43 chars), returned once.
//! The database stores only the SHA-256 of the token (`delete_token_hash bytea`).
//!
//! Typical use in a feature module:
//! ```ignore
//! let token = DeleteToken::generate();
//! sqlx::query("insert into cards (id, delete_token_hash, ...) values ($1, $2, ...)")
//!     .bind(&id).bind(token.hash().as_slice()) ...;
//! // respond with token.as_str() once
//!
//! // DELETE handler, with `BearerToken` extracted from `Authorization: Bearer <token>`:
//! let hash = hash_presented(&bearer.0).ok_or_else(ApiError::unauthorized)?;
//! // select ... where id = $1, then `ct_eq(&hash, &stored)`
//! ```

use std::fmt;

use axum::extract::FromRequestParts;
use axum::http::header::AUTHORIZATION;
use axum::http::request::Parts;
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use sha2::{Digest, Sha256};

use crate::error::ApiError;

/// Length of an encoded delete token.
pub const TOKEN_LEN: usize = 43;

/// A freshly generated delete token. `Debug` never prints the token itself.
pub struct DeleteToken {
    token: String,
    hash: [u8; 32],
}

impl DeleteToken {
    pub fn generate() -> Self {
        let mut bytes = [0u8; 32];
        rand::fill(&mut bytes);
        let token = URL_SAFE_NO_PAD.encode(bytes);
        let hash = sha256(token.as_bytes());
        Self { token, hash }
    }

    /// The token to return to the client, once.
    pub fn as_str(&self) -> &str {
        &self.token
    }

    /// What the database stores.
    pub fn hash(&self) -> &[u8; 32] {
        &self.hash
    }
}

impl fmt::Debug for DeleteToken {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("DeleteToken").finish_non_exhaustive()
    }
}

/// Hashes a token presented by a client, or `None` if it is not shaped like a delete token.
pub fn hash_presented(token: &str) -> Option<[u8; 32]> {
    let well_formed = token.len() == TOKEN_LEN
        && token
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        && URL_SAFE_NO_PAD.decode(token).is_ok_and(|b| b.len() == 32);
    well_formed.then(|| sha256(token.as_bytes()))
}

/// Checks a presented token against a stored hash in constant time.
pub fn verify(presented: &str, stored_hash: &[u8]) -> bool {
    hash_presented(presented).is_some_and(|h| ct_eq(&h, stored_hash))
}

/// Constant-time equality for secrets and hashes.
pub fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let diff = a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y));
    std::hint::black_box(diff) == 0
}

/// A random upload id: 16 bytes, base64url (22 chars), matching `UploadId` in the contract.
pub fn new_upload_id() -> String {
    let mut bytes = [0u8; 16];
    rand::fill(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

fn sha256(data: &[u8]) -> [u8; 32] {
    Sha256::digest(data).into()
}

/// `Authorization: Bearer <token>`. Rejects with 401 problem+json when absent or malformed.
/// `Debug` hides the token.
pub struct BearerToken(pub String);

impl fmt::Debug for BearerToken {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("BearerToken([redacted])")
    }
}

impl<S: Send + Sync> FromRequestParts<S> for BearerToken {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        authorization_credentials(parts, "Bearer")
            .map(Self)
            .ok_or_else(ApiError::unauthorized)
    }
}

/// Returns the credentials of `Authorization: <scheme> <credentials>` (scheme case-insensitive).
pub fn authorization_credentials(parts: &Parts, scheme: &str) -> Option<String> {
    let value = parts.headers.get(AUTHORIZATION)?.to_str().ok()?;
    let (given, credentials) = value.split_once(' ')?;
    let credentials = credentials.trim();
    (given.eq_ignore_ascii_case(scheme) && !credentials.is_empty() && credentials.len() <= 512)
        .then(|| credentials.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens_are_43_chars_and_unique() {
        let a = DeleteToken::generate();
        let b = DeleteToken::generate();
        assert_eq!(a.as_str().len(), TOKEN_LEN);
        assert_ne!(a.as_str(), b.as_str());
        assert!(
            a.as_str()
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
        );
    }

    #[test]
    fn stored_hash_is_sha256_of_token() {
        let t = DeleteToken::generate();
        assert_eq!(t.hash(), &sha256(t.as_str().as_bytes()));
        assert_ne!(t.hash().as_slice(), t.as_str().as_bytes());
        assert!(verify(t.as_str(), t.hash()));
    }

    #[test]
    fn wrong_or_malformed_tokens_fail() {
        let t = DeleteToken::generate();
        let other = DeleteToken::generate();
        assert!(!verify(other.as_str(), t.hash()));
        assert!(!verify("short", t.hash()));
        assert!(!verify(&"!".repeat(TOKEN_LEN), t.hash()));
        assert!(!verify(t.as_str(), &t.hash()[..31]));
    }

    #[test]
    fn debug_hides_token() {
        let t = DeleteToken::generate();
        assert!(!format!("{t:?}").contains(t.as_str()));
        let b = BearerToken(t.as_str().to_owned());
        assert!(!format!("{b:?}").contains(t.as_str()));
    }

    #[test]
    fn upload_ids_match_contract_pattern() {
        let id = new_upload_id();
        assert_eq!(id.len(), 22);
        assert!(
            id.bytes()
                .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
        );
    }
}
