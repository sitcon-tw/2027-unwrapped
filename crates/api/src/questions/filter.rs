//! Screening of question-wall text: length, control characters, secret-like strings, URLs,
//! emails and the profanity list in `profanity.txt`.
//!
//! Text is untrusted. A rejection names only the reason, never the matched text.
//!
//! Every check runs on [`normalize_for_screening`] (NFKC, invisible characters removed,
//! look-alike dots folded, whitespace collapsed), so full-width letters, soft hyphens, ZWNJ,
//! word joiners or bidi marks cannot slip a link or a word past the filter (D3-5, D3-6). The
//! text that is stored and shown is the submission itself, minus control and bidi characters
//! ([`clean_for_storage`]).

use std::sync::LazyLock;

use unicode_normalization::UnicodeNormalization;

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

/// Checks `text` and returns the version to store: as submitted, minus control and bidi
/// characters, trimmed.
pub fn screen(text: &str) -> Result<String, Rejection> {
    let stored = clean_for_storage(text);
    if stored.is_empty() {
        return Err(Rejection::Empty);
    }
    if stored.chars().count() > MAX_CHARS || grapheme_len(&stored) > MAX_GRAPHEMES {
        return Err(Rejection::TooLong);
    }
    let check = normalize_for_screening(&stored);
    if check.is_empty() {
        return Err(Rejection::Empty);
    }
    screen_normalized(&check)?;
    Ok(stored)
}

/// The content checks (secret, email, URL, profanity) on any user text shown in public:
/// questions, card verdicts, group names.
pub fn screen_content(text: &str) -> Result<(), Rejection> {
    screen_normalized(&normalize_for_screening(text))
}

fn screen_normalized(check: &str) -> Result<(), Rejection> {
    if looks_like_secret(check) {
        return Err(Rejection::SecretLike);
    }
    if has_email(check) {
        return Err(Rejection::Email);
    }
    if has_url(check) {
        return Err(Rejection::Url);
    }
    if has_profanity(check) {
        return Err(Rejection::Profanity);
    }
    Ok(())
}

/// Bidi controls: they reorder what a moderator or a viewer sees.
pub fn is_bidi_control(c: char) -> bool {
    matches!(c, '\u{061C}' | '\u{200E}' | '\u{200F}' | '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}')
}

/// The text to store: control characters (a question is one line) become spaces, bidi
/// controls are dropped, the ends are trimmed. Everything else stays as submitted.
pub fn clean_for_storage(text: &str) -> String {
    text.chars()
        .filter(|c| !is_bidi_control(*c))
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect::<String>()
        .trim()
        .to_owned()
}

/// Unicode default-ignorable code points (DerivedCoreProperties), which render as nothing:
/// soft hyphen, ZWSP, ZWNJ, ZWJ, LRM/RLM, word joiner, bidi controls, variation selectors, tags.
pub fn is_default_ignorable(c: char) -> bool {
    matches!(c,
        '\u{00AD}'
        | '\u{034F}'
        | '\u{061C}'
        | '\u{115F}'..='\u{1160}'
        | '\u{17B4}'..='\u{17B5}'
        | '\u{180B}'..='\u{180F}'
        | '\u{200B}'..='\u{200F}'
        | '\u{202A}'..='\u{202E}'
        | '\u{2060}'..='\u{206F}'
        | '\u{3164}'
        | '\u{FE00}'..='\u{FE0F}'
        | '\u{FEFF}'
        | '\u{FFA0}'
        | '\u{FFF0}'..='\u{FFF8}'
        | '\u{1BCA0}'..='\u{1BCA3}'
        | '\u{1D173}'..='\u{1D17A}'
        | '\u{E0000}'..='\u{E0FFF}')
}

/// What the filters look at: NFKC (full-width and compatibility forms to plain ones),
/// default-ignorable code points removed, ideographic and bracketed dots read as `.`,
/// whitespace collapsed to single spaces.
pub fn normalize_for_screening(text: &str) -> String {
    let nfkc: String = text
        .nfkc()
        .filter(|c| !is_default_ignorable(*c))
        .map(|c| match c {
            '\u{3002}' | '\u{FF61}' | '\u{2024}' | '\u{FE52}' => '.',
            c if c.is_control() => ' ',
            c => c,
        })
        .collect();
    let dotted = nfkc
        .replace("[.]", ".")
        .replace("(.)", ".")
        .replace("{.}", ".")
        .replace("[dot]", ".")
        .replace("(dot)", ".");
    dotted.split_whitespace().collect::<Vec<_>>().join(" ")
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
    squeeze(&normalize_for_screening(text))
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
    fn stored_text_drops_control_and_bidi_characters_only() {
        assert_eq!(screen("a\nb"), Ok("a b".to_owned()));
        assert_eq!(screen("a\tb"), Ok("a b".to_owned()));
        assert_eq!(screen("a\u{0}b"), Ok("a b".to_owned()));
        assert_eq!(screen("a\u{202E}b\u{200F}c\u{2066}"), Ok("abc".to_owned()));
        // Emoji ZWJ sequences and full-width letters are kept as submitted.
        assert_eq!(screen("🧑‍💻 寫程式？"), Ok("🧑‍💻 寫程式？".to_owned()));
        assert_eq!(screen("ＡＢＣ 是什麼？"), Ok("ＡＢＣ 是什麼？".to_owned()));
        assert_eq!(
            screen("\u{200B}\u{2060}"),
            Err(Rejection::Empty),
            "only invisible"
        );
    }

    #[test]
    fn d3_6_bypasses_from_the_report_are_refused() {
        // evidence/D3/questions-filter.txt: each of these was 201 before.
        for (q, why) in [
            ("看 ｅｖｉｌ．ｃｏｍ 這網站", Rejection::Url),
            ("加我 evil。com", Rejection::Url),
            ("上 evil[.]com 看", Rejection::Url),
            ("what the ｆｕｃｋ", Rejection::Profanity),
            ("what the f\u{00AD}ck", Rejection::Profanity),
            ("what the f\u{200C}uck", Rejection::Profanity),
            ("fu\u{2060}ck this", Rejection::Profanity),
            ("寫信 me＠evil．com", Rejection::Email),
        ] {
            assert_eq!(screen(q), Err(why), "{q:?}");
        }
        // The LRM case is not a bad word: it is stored without the mark, so moderators see
        // exactly what the wall shows.
        assert_eq!(screen("rtl \u{200F}mark"), Ok("rtl mark".to_owned()));
        // Controls from the report still pass or fail as before.
        assert_eq!(screen("evil.com"), Err(Rejection::Url));
        assert_eq!(screen("what the fuck"), Err(Rejection::Profanity));
        assert_eq!(screen("me@evil.com"), Err(Rejection::Email));
    }

    #[test]
    fn screening_normalization() {
        assert_eq!(normalize_for_screening("ｅｖｉｌ．ｃｏｍ"), "evil.com");
        assert_eq!(normalize_for_screening(" a \u{3000}  b\u{00AD}c "), "a bc");
        assert_eq!(normalize_for_screening("x｡y"), "x.y");
        // Duplicate keys see through the same tricks.
        assert_eq!(
            normalize("What  the ｒａｃｅ？"),
            normalize("what the race")
        );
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
