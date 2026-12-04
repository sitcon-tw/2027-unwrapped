//! Data embedded at compile time: the server copy exported from the copy deck, the celebrity
//! list and the agent dictionary. Names on cards are always looked up here by id; a name sent
//! by the client is never rendered.

use std::collections::HashMap;
use std::sync::LazyLock;

use serde::Deserialize;

const SERVER_COPY_JSON: &str = include_str!("../../../../packages/content/data/server-copy.json");
const CELEBRITIES_JSON: &str = include_str!("../../../../packages/content/data/celebrities.json");
const AGENTS_JSON: &str = include_str!("../../../../packages/codec/dict/agents.json");

#[derive(Debug, Deserialize)]
pub struct CardCopy {
    pub brand: String,
    #[serde(rename = "readmeEvent")]
    pub readme_event: String,
    #[serde(rename = "footerDateFull")]
    pub footer_date_full: String,
    #[serde(rename = "footerVenue")]
    pub footer_venue: String,
    pub url: String,
    pub hashtag: String,
    #[serde(rename = "quizEdition")]
    pub quiz_edition: String,
    #[serde(rename = "aKicker")]
    pub a_kicker: String,
    /// `來自 {agent} 的評價`.
    #[serde(rename = "cFrom")]
    pub c_from: String,
    #[serde(rename = "cOwnQuestion")]
    pub c_own_question: String,
    #[serde(rename = "cInvite")]
    pub c_invite: String,
}

#[derive(Debug, Deserialize)]
pub struct Persona {
    pub name: String,
    pub line: String,
}

#[derive(Debug, Deserialize)]
pub struct ServerCopy {
    pub cards: CardCopy,
    /// `「{verdict}」`.
    #[serde(rename = "verdictQuote")]
    pub verdict_quote: String,
    pub personas: HashMap<String, Persona>,
}

pub static COPY: LazyLock<ServerCopy> = LazyLock::new(|| {
    serde_json::from_str(SERVER_COPY_JSON).expect("packages/content/data/server-copy.json parses")
});

#[derive(Deserialize)]
struct CelebrityFile {
    celebrities: Vec<Celebrity>,
}

#[derive(Deserialize)]
struct Celebrity {
    id: String,
    name_zh: String,
}

/// Celebrity id to the name printed on cards.
static CELEBRITIES: LazyLock<HashMap<String, String>> = LazyLock::new(|| {
    let file: CelebrityFile =
        serde_json::from_str(CELEBRITIES_JSON).expect("packages/content/data/celebrities.json");
    file.celebrities
        .into_iter()
        .map(|c| (c.id, c.name_zh))
        .collect()
});

#[derive(Deserialize)]
struct AgentFile {
    entries: Vec<Agent>,
}

#[derive(Deserialize)]
struct Agent {
    id: u32,
    name: String,
}

/// Agent id to display name. Id 0 is "no agent" and has no name on cards.
static AGENTS: LazyLock<HashMap<u32, String>> = LazyLock::new(|| {
    let file: AgentFile =
        serde_json::from_str(AGENTS_JSON).expect("packages/codec/dict/agents.json parses");
    file.entries.into_iter().map(|a| (a.id, a.name)).collect()
});

pub fn celebrity_name(id: &str) -> Option<&'static str> {
    CELEBRITIES.get(id).map(String::as_str)
}

/// `Some(None)` for id 0 (no agent), `None` for an unknown id.
pub fn agent_name(id: u32) -> Option<Option<&'static str>> {
    match id {
        0 => AGENTS.contains_key(&0).then_some(None),
        _ => AGENTS.get(&id).map(|n| Some(n.as_str())),
    }
}

pub fn persona(code: &str) -> Option<&'static Persona> {
    COPY.personas.get(code)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_data_parses() {
        assert_eq!(COPY.personas.len(), 16);
        assert!(COPY.cards.c_from.contains("{agent}"));
        assert!(COPY.verdict_quote.contains("{verdict}"));
        assert_eq!(CELEBRITIES.len(), 42);
        assert!(celebrity_name("ada-lovelace").is_some_and(|n| !n.is_empty()));
        assert_eq!(agent_name(0), Some(None));
        assert_eq!(agent_name(2), Some(Some("Codex")));
        assert_eq!(agent_name(9999), None);
    }
}
