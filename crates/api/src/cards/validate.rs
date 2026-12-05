//! Last gate before anything reaches a card: every field is length-limited and limited to a
//! character set, and free text with a secret-like string, a URL or an email is refused.
//! A rejection names the field and the reason, never the text.

use crate::error::{ApiError, FieldError, ProblemKind};
use crate::questions::filter::{grapheme_len, screen_content};

use super::CardCreate;
use super::content;

/// Verdict: at most 40 graphemes (PLAN: 每句不超過 40 字) and the contract's 200 code points.
pub const VERDICT_MAX_GRAPHEMES: usize = 40;
pub const VERDICT_MAX_CHARS: usize = 200;
/// GitHub logins: 1-39 ASCII letters, digits and hyphens.
pub const DISPLAY_NAME_MAX: usize = 39;

/// A card that passed every check, with surrounding whitespace trimmed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ValidCard {
    pub display_name: Option<String>,
    pub persona: String,
    pub celebrity_id: Option<String>,
    pub verdict: Option<String>,
    pub verdict_agent: Option<u32>,
}

fn field(pointer: &str, detail: &str) -> FieldError {
    FieldError {
        pointer: pointer.to_owned(),
        detail: detail.to_owned(),
    }
}

/// Control and format characters (newlines included: card text is laid out by the server),
/// bidi overrides, zero-width characters and private-use code points.
pub fn is_forbidden_char(c: char) -> bool {
    c.is_control()
        || matches!(c,
            '\u{00AD}'
            | '\u{061C}'
            | '\u{180E}'
            | '\u{200B}'..='\u{200F}'
            | '\u{2028}'..='\u{202E}'
            | '\u{2060}'..='\u{206F}'
            | '\u{FEFF}'
            | '\u{FFF0}'..='\u{FFFF}'
            | '\u{E000}'..='\u{F8FF}'
            | '\u{F0000}'..='\u{10FFFF}')
}

pub fn is_persona_code(code: &str) -> bool {
    let b = code.as_bytes();
    b.len() == 4
        && matches!(b[0], b'H' | b'L')
        && matches!(b[1], b'D' | b'A')
        && matches!(b[2], b'M' | b'F')
        && matches!(b[3], b'I' | b'J')
}

fn is_github_login(name: &str) -> bool {
    (1..=DISPLAY_NAME_MAX).contains(&name.len())
        && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
        && !name.starts_with('-')
}

/// Why a verdict was refused, or `None` when it may be drawn.
pub fn verdict_problem(text: &str) -> Option<&'static str> {
    if text.is_empty() {
        return Some("must not be empty; omit it instead");
    }
    if text.chars().count() > VERDICT_MAX_CHARS || grapheme_len(text) > VERDICT_MAX_GRAPHEMES {
        return Some("must be at most 40 characters");
    }
    if text.chars().any(is_forbidden_char) {
        return Some("must be a single line without control characters");
    }
    // The question-wall filters on the normalized text: full-width links, look-alike dots
    // and bad words are refused on public cards too (D3-5).
    screen_content(text).err().map(|r| r.detail())
}

pub fn validate(req: &CardCreate) -> Result<ValidCard, ApiError> {
    let mut errors = Vec::new();

    if !is_persona_code(&req.persona) {
        errors.push(field("/persona", "must be a four-letter type code"));
    }

    let display_name = req.display_name.as_deref().map(str::trim);
    if let Some(name) = display_name
        && !is_github_login(name)
    {
        errors.push(field(
            "/display_name",
            "must be a GitHub login (letters, digits, hyphens, at most 39)",
        ));
    }

    if let Some(id) = req.celebrity_id.as_deref()
        && content::celebrity_name(id).is_none()
    {
        errors.push(field(
            "/celebrity_id",
            "must be an id from the celebrity list",
        ));
    }

    let verdict = req.verdict.as_deref().map(str::trim);
    if let Some(text) = verdict
        && let Some(detail) = verdict_problem(text)
    {
        errors.push(field("/verdict", detail));
    }

    let verdict_agent = match req.verdict_agent {
        None => None,
        Some(id) => match u32::try_from(id)
            .ok()
            .filter(|id| content::agent_name(*id).is_some())
        {
            Some(id) => Some(id),
            None => {
                errors.push(field("/verdict_agent", "must be an id from the agent list"));
                None
            }
        },
    };
    if verdict_agent.is_some() && verdict.is_none() {
        errors.push(field(
            "/verdict_agent",
            "only applies together with a verdict",
        ));
    }

    if !errors.is_empty() {
        return Err(ApiError::new(ProblemKind::Validation)
            .with_detail("One or more fields are invalid.")
            .with_errors(errors));
    }
    Ok(ValidCard {
        display_name: display_name.map(str::to_owned),
        persona: req.persona.clone(),
        celebrity_id: req.celebrity_id.clone(),
        verdict: verdict.map(str::to_owned),
        verdict_agent,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn persona_codes() {
        assert!(is_persona_code("HDMI"));
        assert!(is_persona_code("LAFJ"));
        assert!(!is_persona_code("hdmi"));
        assert!(!is_persona_code("HDM"));
        assert!(!is_persona_code("XDMI"));
        assert!(!is_persona_code("HDMIJ"));
    }

    #[test]
    fn verdicts() {
        assert_eq!(verdict_problem("你總是在凌晨三點把需求講得很清楚"), None);
        assert_eq!(verdict_problem("Ship it, then ask why. 先上線再說"), None);
        assert!(verdict_problem(&"字".repeat(41)).is_some(), "too long");
        assert_eq!(verdict_problem(&"字".repeat(40)), None);
        assert!(verdict_problem("line\nbreak").is_some(), "newline");
        assert!(verdict_problem("tab\there").is_some(), "control");
        assert!(verdict_problem("rtl \u{202E}override").is_some(), "bidi");
        assert!(verdict_problem("zero\u{200B}width").is_some(), "zero width");
        assert!(
            verdict_problem("key ghp_abcdefghijklmnop1234").is_some(),
            "github token"
        );
        assert!(
            verdict_problem("AKIAIOSFODNN7EXAMPLE1").is_some(),
            "aws key"
        );
        assert!(
            verdict_problem("sk-proj1234567890abcdef").is_some(),
            "openai key"
        );
        assert!(verdict_problem("mail me@example.com").is_some(), "email");
        assert!(verdict_problem("see https://x.y").is_some(), "url");
        assert!(verdict_problem("go to evil.com now").is_some(), "bare host");
        assert!(verdict_problem("").is_some(), "empty");
        // D3-5 (evidence/D3/cards.txt C1): both were 201 before.
        assert_eq!(
            verdict_problem("快來 ｅｖｉｌ．ｃｏｍ 領獎"),
            Some("must not contain links")
        );
        assert_eq!(
            verdict_problem("what the fuck 這 agent"),
            Some("contains a word that is not allowed")
        );
    }

    #[test]
    fn display_names() {
        assert!(is_github_login("octo-cat"));
        assert!(is_github_login("a"));
        assert!(!is_github_login("-lead"));
        assert!(!is_github_login(&"a".repeat(40)));
        assert!(!is_github_login("名字"));
        assert!(!is_github_login("a b"));
    }
}
