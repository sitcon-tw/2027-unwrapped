//! Screening of question-wall text: length, control characters, secret-like strings, URLs,
//! emails and the profanity list in `profanity.txt`.
//!
//! Text is untrusted. A rejection names only the reason, never the matched text.

use std::sync::LazyLock;

/// Most user-perceived characters in a question.
pub const MAX_GRAPHEMES: usize = 80;
/// Hard cap in code points (the contract's `maxLength`).
pub const MAX_CHARS: usize = 320;

/// Why a question was refused.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Rejection {
    Empty,
    TooLong,
    ControlCharacter,
    SecretLike,
    Url,
    Email,
    Profanity,
}

impl Rejection {
    /// Client-facing detail; never includes the text.
    pub fn detail(self) -> &'static str {
        match self {
            Self::Empty => "must not be empty",
            Self::TooLong => "must be at most 80 characters",
            Self::ControlCharacter => "must be a single line without control characters",
            Self::SecretLike => "looks like it contains a key or token",
            Self::Url => "must not contain links",
            Self::Email => "must not contain email addresses",
            Self::Profanity => "contains a word that is not allowed",
        }
    }
}

/// Checks `text` and returns the version to store (surrounding whitespace trimmed).
pub fn screen(text: &str) -> Result<String, Rejection> {
    let text = text.trim();
    if text.is_empty() {
        return Err(Rejection::Empty);
    }
    if text.chars().count() > MAX_CHARS || grapheme_len(text) > MAX_GRAPHEMES {
        return Err(Rejection::TooLong);
    }
    if text.chars().any(is_forbidden_char) {
        return Err(Rejection::ControlCharacter);
    }
    if looks_like_secret(text) {
        return Err(Rejection::SecretLike);
    }
    if has_email(text) {
        return Err(Rejection::Email);
    }
    if has_url(text) {
        return Err(Rejection::Url);
    }
    if has_profanity(text) {
        return Err(Rejection::Profanity);
    }
    Ok(text.to_owned())
}

/// Control characters (newlines included: a question is one line) and invisible direction
/// overrides that could reorder what moderators see.
fn is_forbidden_char(c: char) -> bool {
    c.is_control()
        || matches!(c, '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}' | '\u{200B}' | '\u{FEFF}')
}

/// Approximate grapheme count without a segmentation table: combining marks, variation
/// selectors, skin tones and tag characters attach to the previous character, a ZWJ joins two,
/// and a pair of regional indicators is one flag.
pub fn grapheme_len(text: &str) -> usize {
    let mut count = 0;
    let mut join_next = false;
    let mut pending_flag = false;
    for c in text.chars() {
        let attaches = matches!(c,
            '\u{0300}'..='\u{036F}'
            | '\u{1AB0}'..='\u{1AFF}'
            | '\u{1DC0}'..='\u{1DFF}'
            | '\u{20D0}'..='\u{20FF}'
            | '\u{FE00}'..='\u{FE0F}'
            | '\u{FE20}'..='\u{FE2F}'
            | '\u{1F3FB}'..='\u{1F3FF}'
            | '\u{E0020}'..='\u{E007F}'
            | '\u{E0100}'..='\u{E01EF}');
        if c == '\u{200D}' {
            join_next = true;
            continue;
        }
        if attaches {
            continue;
        }
        if join_next {
            join_next = false;
            continue;
        }
        if matches!(c, '\u{1F1E6}'..='\u{1F1FF}') {
            if pending_flag {
                pending_flag = false;
                continue;
            }
            pending_flag = true;
        } else {
            pending_flag = false;
        }
        count += 1;
    }
    count
}

/// Characters that can appear inside a token, key or address.
fn is_token_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '+' | '/' | '=' | '.' | '@' | '%' | ':')
}

fn tokens(text: &str) -> impl Iterator<Item = &str> {
    text.split(|c: char| !is_token_char(c))
        .filter(|t| !t.is_empty())
}

const SECRET_PREFIXES: &[&str] = &[
    "ghp_",
    "gho_",
    "ghu_",
    "ghs_",
    "ghr_",
    "github_pat_",
    "glpat-",
    "sk-",
    "sk_live_",
    "sk_test_",
    "rk_live_",
    "xoxb-",
    "xoxp-",
    "xoxa-",
    "xoxs-",
    "AKIA",
    "ASIA",
    "AIza",
    "eyJ",
    "npm_",
    "pypi-",
];

/// Known key prefixes followed by key material, private key headers, and long random-looking
/// runs (24+ token characters mixing letters and digits).
pub fn looks_like_secret(text: &str) -> bool {
    if text.contains("-----BEGIN") || text.contains("PRIVATE KEY") {
        return true;
    }
    for token in tokens(text) {
        for prefix in SECRET_PREFIXES {
            if let Some(rest) = token.strip_prefix(prefix)
                && rest.chars().filter(char::is_ascii_alphanumeric).count() >= 12
            {
                return true;
            }
        }
        for run in token.split(|c: char| !(c.is_ascii_alphanumeric() || "_-+/=".contains(c))) {
            let has_digit = run.chars().any(|c| c.is_ascii_digit());
            let has_letter = run.chars().any(|c| c.is_ascii_alphabetic());
            if run.len() >= 24 && has_digit && has_letter {
                return true;
            }
        }
    }
    false
}

/// `local@domain.tld`.
pub fn has_email(text: &str) -> bool {
    tokens(text).any(|t| {
        let Some((local, domain)) = t.split_once('@') else {
            return false;
        };
        let domain = domain.trim_end_matches('.');
        !local.is_empty()
            && domain
                .rsplit_once('.')
                .is_some_and(|(host, tld)| !host.is_empty() && tld.len() >= 2)
    })
}

/// Top-level domains that make `word.tld` a link. Kept short on purpose: `asp.net`, `node.js`
/// and `next.js` are things people ask about.
const LINK_TLDS: &[&str] = &[
    "com", "org", "io", "dev", "ai", "tw", "co", "me", "xyz", "info", "gov", "edu", "cc", "ly",
    "gg", "sh", "to", "us", "uk", "jp", "cn", "hk", "link", "site", "online", "top", "page",
    "club", "shop", "live",
];

/// A scheme (`x://`), `www.`, or a bare `host.tld` with a common TLD.
pub fn has_url(text: &str) -> bool {
    let lower = text.to_lowercase();
    if lower.contains("://") || lower.contains("www.") {
        return true;
    }
    tokens(&lower).any(|t| {
        let t = t.trim_end_matches(['.', '/', ':']);
        let host = t.split(['/', ':']).next().unwrap_or("");
        host.rsplit_once('.').is_some_and(|(name, tld)| {
            !name.is_empty()
                && name
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.')
                && LINK_TLDS.contains(&tld)
        })
    })
}

struct WordList {
    /// Whole-word, lowercase ASCII entries.
    words: Vec<String>,
    /// Substring entries (CJK), separators removed.
    phrases: Vec<String>,
}

static PROFANITY: LazyLock<WordList> =
    LazyLock::new(|| parse_word_list(include_str!("profanity.txt")));

fn parse_word_list(source: &str) -> WordList {
    let mut list = WordList {
        words: Vec::new(),
        phrases: Vec::new(),
    };
    for line in source.lines().map(str::trim) {
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if line.is_ascii() {
            list.words.push(line.to_ascii_lowercase());
        } else {
            list.phrases.push(squeeze(line));
        }
    }
    list
}

/// The duplicate-check key of a question: [`squeeze`], so case, spacing, punctuation and emoji
/// do not make a repeat look new.
pub fn normalize(text: &str) -> String {
    squeeze(text)
}

/// Lowercase with whitespace, punctuation and symbols removed, so "靠 北" and "靠.北" match.
fn squeeze(text: &str) -> String {
    text.chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}

pub fn has_profanity(text: &str) -> bool {
    let list = &*PROFANITY;
    let lower = text.to_lowercase();
    let words_hit = lower
        .split(|c: char| !c.is_ascii_alphanumeric())
        .any(|w| !w.is_empty() && list.words.iter().any(|x| x == w));
    if words_hit {
        return true;
    }
    let squeezed = squeeze(text);
    list.phrases.iter().any(|p| squeezed.contains(p.as_str()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ordinary_questions_pass() {
        for q in [
            "為什麼這裡會 race？",
            "如果 AI 會寫 code，我還要學演算法嗎？",
            "我該不該讀研究所？",
            "ASP.NET 跟 Node.js 哪個適合新手？",
            "How do I learn Rust in 2027?",
            "幹嘛要寫測試？",
            "What is the class of P vs NP?",
            "🧑‍💻 寫程式真的快樂嗎？🇹🇼",
        ] {
            assert_eq!(screen(q), Ok(q.to_owned()), "{q}");
        }
    }

    #[test]
    fn length_counts_graphemes() {
        assert_eq!(grapheme_len("abc"), 3);
        assert_eq!(grapheme_len("é"), 1);
        assert_eq!(grapheme_len("🧑‍💻"), 1);
        assert_eq!(grapheme_len("👍🏽"), 1);
        assert_eq!(grapheme_len("🇹🇼🇯🇵"), 2);
        assert!(screen(&"問".repeat(80)).is_ok());
        assert_eq!(screen(&"問".repeat(81)), Err(Rejection::TooLong));
        assert_eq!(screen("   "), Err(Rejection::Empty));
        assert_eq!(screen("  hi  "), Ok("hi".to_owned()));
    }

    #[test]
    fn control_and_invisible_characters_are_refused() {
        for q in ["a\nb", "a\tb", "a\u{202E}b", "a\u{0}b"] {
            assert_eq!(screen(q), Err(Rejection::ControlCharacter), "{q:?}");
        }
    }

    #[test]
    fn secrets_are_refused() {
        for q in [
            "我的 token 是 ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
            "key sk-proj-abcdefghijklmnop1234",
            "AKIAIOSFODNN7EXAMPLE 外洩了怎麼辦",
            "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc",
            "-----BEGIN OPENSSH PRIVATE KEY-----",
            "這串是什麼 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b",
        ] {
            assert_eq!(screen(q), Err(Rejection::SecretLike), "{q}");
        }
    }

    #[test]
    fn urls_and_emails_are_refused() {
        for q in [
            "看 https://evil.example/x",
            "www.example.com 好用嗎",
            "請上 sitcon.org 看",
            "加我 discord.gg/abc",
        ] {
            assert_eq!(screen(q), Err(Rejection::Url), "{q}");
        }
        for q in ["寫信給 me@example.com", "a.b+c@mail.co.tw 問"] {
            assert_eq!(screen(q), Err(Rejection::Email), "{q}");
        }
    }

    #[test]
    fn profanity_is_refused() {
        for q in [
            "靠北 這 bug",
            "靠 北",
            "這什麼 SHIT",
            "what the fuck is a monad",
            "你是 白.癡 嗎",
        ] {
            assert_eq!(screen(q), Err(Rejection::Profanity), "{q}");
        }
    }

    #[test]
    fn word_list_parses() {
        let list = parse_word_list("# c\n\nFuck\n靠 北\n");
        assert_eq!(list.words, vec!["fuck"]);
        assert_eq!(list.phrases, vec!["靠北"]);
        assert!(PROFANITY.words.len() > 10 && PROFANITY.phrases.len() > 10);
    }
}
