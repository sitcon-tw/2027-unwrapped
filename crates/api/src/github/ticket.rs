//! Identity tickets: a short-lived, signed proof of a GitHub identity.
//!
//! `POST /v1/github/token` mints one after a successful exchange, so the web can join or create a
//! community group with `Authorization: Ticket <ticket>` instead of a second GitHub login.
//!
//! Format: `base64url(payload) "." base64url(signature)`, both without padding (99 characters).
//! - payload, 41 bytes: version `1`, the 32-byte identity HMAC (the value groups and cards store
//!   as `creator_hmac`, `member_hmac` and `owner_hmac`), expiry as big-endian u64 Unix seconds.
//! - signature: HMAC-SHA256 over the payload bytes, keyed with
//!   HMAC-SHA256(`HMAC_SECRET`, [`KEY_LABEL`]). The label keeps ticket signatures apart from
//!   identity HMACs, which use `HMAC_SECRET` directly.
//!
//! A ticket is signed, not encrypted: its holder can read the identity HMAC, which reveals
//! nothing without `HMAC_SECRET`. Tickets are never stored or logged.

use std::fmt;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use hmac::{Hmac, KeyInit, Mac};
use sha2::Sha256;

use super::IdentityHmac;

/// How long a ticket is accepted after it was minted.
pub const TICKET_TTL: Duration = Duration::from_secs(2 * 60 * 60);
/// The `Authorization` scheme that carries a ticket.
pub const SCHEME: &str = "Ticket";
/// Domain-separation label for the signing key.
pub const KEY_LABEL: &[u8] = b"unwrapped/identity-ticket/v1";
/// Length of an encoded ticket.
pub const TICKET_LEN: usize = 99;

const VERSION: u8 = 1;
const PAYLOAD_LEN: usize = 1 + 32 + 8;
const SIG_LEN: usize = 32;

/// The ticket signing key, derived from `HMAC_SECRET`. `Debug` never prints it.
pub struct TicketKey([u8; 32]);

impl TicketKey {
    pub fn derive(hmac_secret: &str) -> Self {
        let mut mac = Hmac::<Sha256>::new_from_slice(hmac_secret.as_bytes())
            .expect("HMAC accepts any key length");
        mac.update(KEY_LABEL);
        Self(mac.finalize().into_bytes().into())
    }

    fn mac(&self) -> Hmac<Sha256> {
        Hmac::<Sha256>::new_from_slice(&self.0).expect("HMAC accepts any key length")
    }
}

impl fmt::Debug for TicketKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("TicketKey([redacted])")
    }
}

/// A freshly minted ticket. `Debug` never prints the ticket itself.
pub struct IdentityTicket {
    pub ticket: String,
    /// Unix seconds.
    pub expires_at: u64,
}

impl fmt::Debug for IdentityTicket {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("IdentityTicket")
            .field("expires_at", &self.expires_at)
            .finish_non_exhaustive()
    }
}

fn unix_seconds(t: SystemTime) -> u64 {
    t.duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

/// A ticket for `who`, valid for [`TICKET_TTL`] from `now`.
pub fn mint(key: &TicketKey, who: &IdentityHmac, now: SystemTime) -> IdentityTicket {
    let expires_at = unix_seconds(now) + TICKET_TTL.as_secs();
    let mut payload = [0u8; PAYLOAD_LEN];
    payload[0] = VERSION;
    payload[1..33].copy_from_slice(who.as_bytes());
    payload[33..].copy_from_slice(&expires_at.to_be_bytes());
    let mut mac = key.mac();
    mac.update(&payload);
    let sig = mac.finalize().into_bytes();
    IdentityTicket {
        ticket: format!(
            "{}.{}",
            URL_SAFE_NO_PAD.encode(payload),
            URL_SAFE_NO_PAD.encode(sig)
        ),
        expires_at,
    }
}

/// The identity in `ticket` when its signature is valid (checked in constant time) and it has
/// not expired at `now`; `None` otherwise.
pub fn verify(key: &TicketKey, ticket: &str, now: SystemTime) -> Option<IdentityHmac> {
    if ticket.len() != TICKET_LEN {
        return None;
    }
    let (payload, sig) = ticket.split_once('.')?;
    let payload: [u8; PAYLOAD_LEN] = URL_SAFE_NO_PAD.decode(payload).ok()?.try_into().ok()?;
    let sig: [u8; SIG_LEN] = URL_SAFE_NO_PAD.decode(sig).ok()?.try_into().ok()?;
    let mut mac = key.mac();
    mac.update(&payload);
    mac.verify_slice(&sig).ok()?;
    if payload[0] != VERSION {
        return None;
    }
    let expires_at = u64::from_be_bytes(payload[33..].try_into().ok()?);
    if unix_seconds(now) >= expires_at {
        return None;
    }
    Some(IdentityHmac(payload[1..33].try_into().ok()?))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::github::identity_hmac;

    const SECRET: &str = "test-only-hmac-secret-0123456789abcdef";

    fn at(secs: u64) -> SystemTime {
        UNIX_EPOCH + Duration::from_secs(secs)
    }

    const NOW: u64 = 1_800_000_000;

    #[test]
    fn round_trip_yields_the_identity_hmac() {
        let key = TicketKey::derive(SECRET);
        let who = identity_hmac(SECRET, 583231);
        let t = mint(&key, &who, at(NOW));
        assert_eq!(t.ticket.len(), TICKET_LEN);
        assert_eq!(t.expires_at, NOW + 7200);
        assert!(
            t.ticket
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
        );
        assert_eq!(verify(&key, &t.ticket, at(NOW)), Some(who));
        assert_eq!(verify(&key, &t.ticket, at(NOW + 7199)), Some(who));
    }

    #[test]
    fn expires_after_two_hours() {
        let key = TicketKey::derive(SECRET);
        let t = mint(&key, &identity_hmac(SECRET, 1), at(NOW));
        assert_eq!(verify(&key, &t.ticket, at(NOW + 7200)), None);
        assert_eq!(verify(&key, &t.ticket, at(NOW + 86_400)), None);
    }

    #[test]
    fn another_secret_does_not_verify() {
        let t = mint(
            &TicketKey::derive(SECRET),
            &identity_hmac(SECRET, 1),
            at(NOW),
        );
        let other = TicketKey::derive("another-hmac-secret-0123456789abcdef");
        assert_eq!(verify(&other, &t.ticket, at(NOW)), None);
    }

    #[test]
    fn the_key_is_not_the_identity_secret() {
        // A ticket signed with HMAC_SECRET itself (no label) must not verify.
        let who = identity_hmac(SECRET, 1);
        let mut payload = [0u8; PAYLOAD_LEN];
        payload[0] = VERSION;
        payload[1..33].copy_from_slice(who.as_bytes());
        payload[33..].copy_from_slice(&(NOW + 60).to_be_bytes());
        let mut mac = Hmac::<Sha256>::new_from_slice(SECRET.as_bytes()).unwrap();
        mac.update(&payload);
        let forged = format!(
            "{}.{}",
            URL_SAFE_NO_PAD.encode(payload),
            URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes())
        );
        assert_eq!(verify(&TicketKey::derive(SECRET), &forged, at(NOW)), None);
    }

    #[test]
    fn tampering_anywhere_is_refused() {
        let key = TicketKey::derive(SECRET);
        let who = identity_hmac(SECRET, 1);
        let t = mint(&key, &who, at(NOW));
        let (payload, sig) = t.ticket.split_once('.').unwrap();
        let mut bytes = URL_SAFE_NO_PAD.decode(payload).unwrap();

        // Another identity, a later expiry, another version: each with the original signature.
        for (i, v) in [(1usize, 0xff_u8), (40, 0xff), (0, 2)] {
            let mut b = bytes.clone();
            b[i] ^= v;
            let forged = format!("{}.{sig}", URL_SAFE_NO_PAD.encode(&b));
            assert_eq!(verify(&key, &forged, at(NOW)), None, "byte {i}");
        }
        // A flipped signature bit.
        let mut s = URL_SAFE_NO_PAD.decode(sig).unwrap();
        s[0] ^= 1;
        let forged = format!("{payload}.{}", URL_SAFE_NO_PAD.encode(&s));
        assert_eq!(verify(&key, &forged, at(NOW)), None);

        // A validly signed ticket of an unknown version is refused too.
        bytes[0] = 2;
        let mut mac = key.mac();
        mac.update(&bytes);
        let v2 = format!(
            "{}.{}",
            URL_SAFE_NO_PAD.encode(&bytes),
            URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes())
        );
        assert_eq!(verify(&key, &v2, at(NOW)), None);
    }

    #[test]
    fn malformed_tickets_are_refused() {
        let key = TicketKey::derive(SECRET);
        let t = mint(&key, &identity_hmac(SECRET, 1), at(NOW)).ticket;
        let (payload, sig) = t.split_once('.').unwrap();
        for bad in [
            String::new(),
            "x".repeat(TICKET_LEN),
            t.replace('.', "_"),
            format!("{payload}{sig}."),
            format!("{}.{sig}", &payload[..54]),
            format!("{payload}={}", &sig[1..]),
            format!("{}+.{sig}", &payload[1..]),
            format!("{t}."),
            format!(" {}", &t[1..]),
            t.to_uppercase(),
        ] {
            assert_eq!(verify(&key, &bad, at(NOW)), None, "{bad:?}");
        }
    }

    #[test]
    fn debug_hides_secrets() {
        let key = TicketKey::derive(SECRET);
        assert!(!format!("{key:?}").contains(&format!("{:?}", key.0)));
        let t = mint(&key, &identity_hmac(SECRET, 1), at(NOW));
        assert!(!format!("{t:?}").contains(&t.ticket));
    }
}
