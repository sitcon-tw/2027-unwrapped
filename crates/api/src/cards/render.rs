//! Server-rendered cards: askama builds an SVG from `assets/templates`, usvg lays the text out
//! with the bundled Noto Sans TC and turns it into paths, resvg rasterizes the PNG.
//!
//! The README SVG therefore needs no font on GitHub's camo proxy, and contains no `<text>`, no
//! script and no external reference (enforced by tests and by [`assert_inert`]).

use std::sync::{Arc, LazyLock};

use askama::Template;
use sha2::{Digest, Sha256};
use usvg::fontdb;

use super::content::{self, COPY};

/// The bundled font (SIL OFL 1.1, see `assets/fonts/README.md`). Variable `wght` axis.
const NOTO_SANS_TC: &[u8] = include_bytes!("../../assets/fonts/NotoSansTC[wght].ttf");
const FONT_FAMILY: &str = "Noto Sans TC";

pub const README_SIZE: (u32, u32) = (495, 195);
pub const OG_SIZE: (u32, u32) = (1200, 630);

// VI palette (docs/brand/vi-spec.md).
const ORBIT_BLUE: &str = "#168BEE";
const CELESTIAL_BLUE: &str = "#A3D5FF";
const COSMIC_LAVENDER: &str = "#C5B5FF";
const SIGNAL_PINK: &str = "#FF82C0";
const STARLIGHT_CREAM: &str = "#FFF3E3";

static FONTS: LazyLock<Arc<fontdb::Database>> = LazyLock::new(|| {
    let mut db = fontdb::Database::new();
    db.load_font_data(NOTO_SANS_TC.to_vec());
    db.set_sans_serif_family(FONT_FAMILY);
    Arc::new(db)
});

/// What a card shows. Built from the stored row; every string is already validated.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CardData {
    pub id: String,
    pub persona: String,
    pub quiz: bool,
    pub celebrity_id: Option<String>,
    pub verdict: Option<String>,
    pub verdict_agent: Option<u32>,
    /// `card-a` etc.; picks the OG accent colour.
    pub utm_content: Option<String>,
}

#[derive(Debug, thiserror::Error)]
pub enum RenderError {
    #[error("template: {0}")]
    Template(#[from] askama::Error),
    #[error("svg: {0}")]
    Svg(#[from] usvg::Error),
    #[error("unknown persona")]
    UnknownPersona,
    #[error("pixmap")]
    Pixmap,
    #[error("png encode")]
    Png,
    #[error("layer split")]
    Layer,
}

// ---------------------------------------------------------------------------------------------
// Seeded randomness and the halftone field

/// SplitMix64 seeded from the card id, so a card always gets the same sky.
struct Rng(u64);

impl Rng {
    fn for_card(id: &str) -> Self {
        let digest = Sha256::digest(format!("unwrapped-card-sky:{id}").as_bytes());
        let mut seed = [0u8; 8];
        seed.copy_from_slice(&digest[..8]);
        Self(u64::from_le_bytes(seed))
    }

    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// Uniform in [0, 1).
    fn f(&mut self) -> f32 {
        (self.next_u64() >> 40) as f32 / (1u64 << 24) as f32
    }

    fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.f()
    }
}

/// Rounded to 0.1 so the SVG stays short and byte-stable.
fn r1(v: f32) -> f32 {
    (v * 10.0).round() / 10.0
}

pub struct Dot {
    /// 0 hollow ring, 1 filled dot, 2 leaf.
    pub kind: u8,
    pub x: f32,
    pub y: f32,
    pub r: f32,
    pub r2: f32,
    pub angle: f32,
    pub color: &'static str,
    pub opacity: f32,
}

/// A rectangle where text sits; the sky under it is dimmed so the text stays readable.
#[derive(Clone, Copy)]
struct Calm {
    x0: f32,
    y0: f32,
    x1: f32,
    y1: f32,
}

struct Blob {
    x: f32,
    y: f32,
    r: f32,
    w: f32,
}

/// The VI halftone: a soft nebula field sampled on a jittered grid. Dark cells are hollow
/// rings, mid cells filled dots, the brightest cells leaf shapes; a few loose stars on top.
fn halftone(
    rng: &mut Rng,
    (w, h): (u32, u32),
    step: f32,
    accent: &'static str,
    focus: (f32, f32),
    calm: &[Calm],
) -> Vec<Dot> {
    let (w, h) = (w as f32, h as f32);
    let mut blobs = vec![Blob {
        x: focus.0,
        y: focus.1,
        r: h * 0.55,
        w: 1.0,
    }];
    for _ in 0..4 {
        blobs.push(Blob {
            x: rng.range(w * 0.35, w),
            y: rng.range(0.0, h),
            r: rng.range(h * 0.2, h * 0.45),
            w: rng.range(0.35, 0.8),
        });
    }
    // An orbit: an ellipse band around the focus, as in the KV.
    let (orx, ory, tilt) = (
        rng.range(h * 0.6, h * 0.95),
        rng.range(h * 0.18, h * 0.3),
        rng.range(-0.5, 0.2),
    );
    let (sin_t, cos_t) = tilt.sin_cos();

    let mut dots = Vec::new();
    let mut y = step / 2.0;
    while y < h {
        let mut x = step / 2.0;
        while x < w {
            let jx = x + rng.range(-0.2, 0.2) * step;
            let jy = y + rng.range(-0.2, 0.2) * step;
            let mut f: f32 = blobs
                .iter()
                .map(|b| {
                    let d2 = (jx - b.x).powi(2) + (jy - b.y).powi(2);
                    b.w * (-d2 / (b.r * b.r)).exp()
                })
                .sum();
            let (dx, dy) = (jx - focus.0, jy - focus.1);
            let (u, v) = (dx * cos_t + dy * sin_t, -dx * sin_t + dy * cos_t);
            let ring = ((u / orx).powi(2) + (v / ory).powi(2)).sqrt();
            f += 0.9 * (-((ring - 1.0) * 9.0).powi(2)).exp();
            f = f * 0.7 + rng.range(-0.06, 0.06);
            let dimmed = calm
                .iter()
                .any(|c| jx >= c.x0 && jx <= c.x1 && jy >= c.y0 && jy <= c.y1);
            if dimmed {
                f *= 0.3;
            }
            x += step;
            let r = step * 0.5;
            let dot = if f < 0.12 {
                if rng.f() < 0.7 {
                    continue;
                }
                Dot {
                    kind: 0,
                    x: jx,
                    y: jy,
                    r: r * 0.22,
                    r2: 0.0,
                    angle: 0.0,
                    color: STARLIGHT_CREAM,
                    opacity: 0.22,
                }
            } else if f < 0.45 {
                Dot {
                    kind: 0,
                    x: jx,
                    y: jy,
                    r: r * (0.2 + 0.35 * f),
                    r2: 0.0,
                    angle: 0.0,
                    color: accent,
                    opacity: 0.35 + 0.6 * f,
                }
            } else if f < 1.05 {
                Dot {
                    kind: 1,
                    x: jx,
                    y: jy,
                    r: r * (0.18 + 0.4 * (f - 0.45)),
                    r2: 0.0,
                    angle: 0.0,
                    color: accent,
                    opacity: 0.55 + 0.6 * (f - 0.45),
                }
            } else {
                Dot {
                    kind: 2,
                    x: jx,
                    y: jy,
                    r: r * 0.5,
                    r2: r * 0.22,
                    angle: rng.range(0.0, 180.0).round(),
                    color: STARLIGHT_CREAM,
                    opacity: 0.85,
                }
            };
            dots.push(dot);
        }
        y += step;
    }
    // Loose stars, kept off the text.
    for _ in 0..(w * h / 9000.0) as usize {
        let (sx, sy) = (rng.range(0.0, w), rng.range(0.0, h));
        if calm
            .iter()
            .any(|c| sx >= c.x0 && sx <= c.x1 && sy >= c.y0 && sy <= c.y1)
        {
            continue;
        }
        dots.push(Dot {
            kind: 1,
            x: sx,
            y: sy,
            r: rng.range(0.6, 1.6) * step / 12.0,
            r2: 0.0,
            angle: 0.0,
            color: STARLIGHT_CREAM,
            opacity: rng.range(0.4, 0.9),
        });
    }
    for d in &mut dots {
        d.x = r1(d.x);
        d.y = r1(d.y);
        d.r = r1(d.r).max(0.1);
        d.r2 = r1(d.r2);
        d.opacity = (d.opacity.clamp(0.0, 1.0) * 100.0).round() / 100.0;
    }
    dots
}

// ---------------------------------------------------------------------------------------------
// Text layout

/// Rough advance width in em: CJK and full-width forms are 1, Latin about half.
fn advance(c: char) -> f32 {
    match c {
        ' ' => 0.28,
        'i' | 'l' | 'j' | '.' | ',' | '\'' | '!' | '|' | ':' | ';' => 0.3,
        'm' | 'w' | 'M' | 'W' => 0.85,
        c if c.is_ascii_uppercase() || c.is_ascii_digit() => 0.64,
        c if c.is_ascii() => 0.55,
        _ => 1.0,
    }
}

/// Characters that may not start a line (kinsoku).
fn no_line_start(c: char) -> bool {
    "，。、；：！？）」』》〉】,.;:!?)]}…".contains(c)
}

/// Wraps `text` to `width_em`, breaking at spaces in Latin runs and anywhere between CJK
/// characters, never starting a line with closing punctuation. At most `max_lines`; the last
/// line gets an ellipsis if text is left over.
pub fn wrap(text: &str, width_em: f32, max_lines: usize) -> Vec<String> {
    let chars: Vec<char> = text.chars().collect();
    let mut lines = Vec::new();
    let mut start = 0;
    while start < chars.len() && lines.len() < max_lines {
        let mut used = 0.0;
        let mut end = start;
        while end < chars.len() && used + advance(chars[end]) <= width_em {
            used += advance(chars[end]);
            end += 1;
        }
        if end < chars.len() {
            // Prefer the last space inside a Latin run.
            if chars[end].is_ascii_alphanumeric()
                && let Some(space) = (start + 1..end).rev().find(|&i| chars[i] == ' ')
            {
                end = space + 1;
            }
            // Pull a character down rather than start the next line with punctuation.
            while end > start + 1 && no_line_start(chars[end]) {
                end -= 1;
            }
        }
        let end = end.max(start + 1);
        lines.push(
            chars[start..end]
                .iter()
                .collect::<String>()
                .trim()
                .to_owned(),
        );
        start = end;
        while start < chars.len() && chars[start] == ' ' {
            start += 1;
        }
    }
    if start < chars.len()
        && let Some(last) = lines.last_mut()
    {
        last.pop();
        last.push('…');
    }
    lines
}

pub struct Line {
    pub y: f32,
    pub text: String,
}

fn lines_at(lines: Vec<String>, y0: f32, leading: f32) -> Vec<Line> {
    lines
        .into_iter()
        .enumerate()
        .map(|(i, text)| Line {
            y: y0 + leading * i as f32,
            text,
        })
        .collect()
}

// ---------------------------------------------------------------------------------------------
// Colours

/// README accent by type: the first two letters pick one of four VI colours.
fn persona_accent(code: &str) -> &'static str {
    match code.get(..2) {
        Some("HD") => ORBIT_BLUE,
        Some("HA") => COSMIC_LAVENDER,
        Some("LD") => CELESTIAL_BLUE,
        _ => SIGNAL_PINK,
    }
}

/// OG accent: the card the share came from (PLAN 分享卡 colours), else by type.
fn og_accent(card: &CardData) -> &'static str {
    match card.utm_content.as_deref() {
        Some("card-a") => ORBIT_BLUE,
        Some("card-b") => COSMIC_LAVENDER,
        Some("card-c") => SIGNAL_PINK,
        _ => persona_accent(&card.persona),
    }
}

fn quote(verdict: &str) -> String {
    COPY.verdict_quote.replace("{verdict}", verdict)
}

// ---------------------------------------------------------------------------------------------
// Templates

#[derive(Template)]
#[template(path = "readme.svg", config = "assets/askama.toml", escape = "html")]
struct ReadmeSvg<'a> {
    layer: u8,
    accent: &'a str,
    glow_x: f32,
    glow_y: f32,
    dots: Vec<Dot>,
    stroke: f32,
    code: &'a str,
    celebrity: Option<&'a str>,
    verdict_lines: Vec<Line>,
    event: &'a str,
}

#[derive(Template)]
#[template(path = "og.svg", config = "assets/askama.toml", escape = "html")]
struct OgSvg<'a> {
    layer: u8,
    accent: &'a str,
    glow_x: f32,
    glow_y: f32,
    dots: Vec<Dot>,
    stroke: f32,
    brand: &'a str,
    logo_x: f32,
    logo_y: f32,
    logo_size: f32,
    quiz_edition: Option<&'a str>,
    code: &'a str,
    nickname: &'a str,
    nickname_line: &'a str,
    celebrity_kicker: &'a str,
    celebrity: Option<&'a str>,
    verdict_label: Option<String>,
    verdict_lines: Vec<Line>,
    date: &'a str,
    venue: &'a str,
    url: &'a str,
    hashtag: &'a str,
}

/// The README card as template SVG (text still as `<text>`).
pub fn readme_source(card: &CardData) -> Result<String, RenderError> {
    Ok(readme_template(card).render()?)
}

/// Layered rendering for the served SVG: background as plain shapes, text as paths.
fn readme_layers(card: &CardData) -> Result<(String, String), RenderError> {
    let mut t = readme_template(card);
    t.layer = 1;
    let background = t.render()?;
    t.layer = 2;
    Ok((background, t.render()?))
}

fn readme_template(card: &CardData) -> ReadmeSvg<'_> {
    let accent = persona_accent(&card.persona);
    let mut rng = Rng::for_card(&card.id);
    let focus = (rng.range(380.0, 450.0), rng.range(60.0, 130.0));
    let celebrity = card
        .celebrity_id
        .as_deref()
        .and_then(content::celebrity_name);
    let verdict_lines = card
        .verdict
        .as_deref()
        .map(|v| lines_at(wrap(&quote(v), 31.0, 2), 148.0, 19.0))
        .unwrap_or_default();
    let mut calm = vec![Calm {
        x0: 10.0,
        y0: 20.0,
        x1: 210.0,
        y1: 92.0,
    }];
    if celebrity.is_some() {
        calm.push(Calm {
            x0: 10.0,
            y0: 92.0,
            x1: 260.0,
            y1: 124.0,
        });
    }
    if !verdict_lines.is_empty() {
        calm.push(Calm {
            x0: 10.0,
            y0: 128.0,
            x1: 485.0,
            y1: 172.0,
        });
    }
    calm.push(Calm {
        x0: 340.0,
        y0: 168.0,
        x1: 485.0,
        y1: 190.0,
    });
    let dots = halftone(&mut rng, README_SIZE, 12.0, accent, focus, &calm);
    ReadmeSvg {
        layer: 0,
        accent,
        glow_x: r1(focus.0),
        glow_y: r1(focus.1),
        dots,
        stroke: 0.8,
        code: &card.persona,
        celebrity,
        verdict_lines,
        event: &COPY.cards.readme_event,
    }
}

/// The link preview as template SVG (text still as `<text>`).
pub fn og_source(card: &CardData) -> Result<String, RenderError> {
    Ok(og_template(card)?.render()?)
}

fn og_layers(card: &CardData) -> Result<(String, String), RenderError> {
    let mut t = og_template(card)?;
    t.layer = 1;
    let background = t.render()?;
    t.layer = 2;
    Ok((background, t.render()?))
}

fn og_template(card: &CardData) -> Result<OgSvg<'_>, RenderError> {
    let persona = content::persona(&card.persona).ok_or(RenderError::UnknownPersona)?;
    let accent = og_accent(card);
    let mut rng = Rng::for_card(&card.id);
    let focus = (rng.range(860.0, 1080.0), rng.range(180.0, 420.0));
    let celebrity = card
        .celebrity_id
        .as_deref()
        .and_then(content::celebrity_name);
    let copy = &COPY.cards;
    let (verdict_label, verdict_lines) = match card.verdict.as_deref() {
        None => (None, Vec::new()),
        Some(v) => {
            let label = match card.verdict_agent.and_then(content::agent_name).flatten() {
                Some(agent) => copy.c_from.replace("{agent}", agent),
                None => copy.c_own_question.clone(),
            };
            (Some(label), lines_at(wrap(&quote(v), 13.5, 4), 274.0, 50.0))
        }
    };
    let mut calm = vec![
        Calm {
            x0: 40.0,
            y0: 40.0,
            x1: 640.0,
            y1: 540.0,
        },
        Calm {
            x0: 40.0,
            y0: 556.0,
            x1: 1160.0,
            y1: 606.0,
        },
    ];
    if verdict_label.is_some() {
        calm.push(Calm {
            x0: 640.0,
            y0: 186.0,
            x1: 1160.0,
            y1: 274.0 + 50.0 * verdict_lines.len() as f32,
        });
    }
    let dots = halftone(&mut rng, OG_SIZE, 18.0, accent, focus, &calm);
    Ok(OgSvg {
        layer: 0,
        accent,
        glow_x: r1(focus.0),
        glow_y: r1(focus.1),
        dots,
        stroke: 1.2,
        brand: &copy.brand,
        logo_x: 64.0,
        logo_y: 84.0,
        logo_size: 26.0,
        quiz_edition: card.quiz.then_some(copy.quiz_edition.as_str()),
        code: &card.persona,
        nickname: &persona.name,
        nickname_line: &persona.line,
        celebrity_kicker: &copy.a_kicker,
        celebrity,
        verdict_label,
        verdict_lines,
        date: &copy.footer_date_full,
        venue: &copy.footer_venue,
        url: &copy.url,
        hashtag: &copy.hashtag,
    })
}

fn options() -> usvg::Options<'static> {
    usvg::Options {
        font_family: FONT_FAMILY.to_owned(),
        fontdb: FONTS.clone(),
        resources_dir: None,
        // Templates never reference images; refuse any that might appear.
        image_href_resolver: usvg::ImageHrefResolver {
            resolve_data: Box::new(|_, _, _| None),
            resolve_string: Box::new(|_, _| None),
        },
        ..usvg::Options::default()
    }
}

fn tree(source: &str) -> Result<usvg::Tree, RenderError> {
    Ok(usvg::Tree::from_str(source, &options())?)
}

/// README card: text converted to paths, self-contained.
pub fn readme_svg(card: &CardData) -> Result<String, RenderError> {
    let (background, text) = readme_layers(card)?;
    flatten_text(&background, &text)
}

/// Link preview as an SVG with text as paths (tests and evidence only; the API serves the PNG).
pub fn og_svg(card: &CardData) -> Result<String, RenderError> {
    let (background, text) = og_layers(card)?;
    flatten_text(&background, &text)
}

/// Joins the template background (circles, gradients: numbers only, no text) with the text
/// layer converted to paths by usvg. Sending the background through usvg too would turn every
/// halftone dot into a long cubic path and triple the file size.
fn flatten_text(background: &str, text: &str) -> Result<String, RenderError> {
    let tree = tree(text)?;
    let flat = tree.to_string(&usvg::WriteOptions {
        preserve_text: false,
        coordinates_precision: 2,
        transforms_precision: 4,
        ..usvg::WriteOptions::default()
    });
    let inner = svg_inner(&flat).ok_or(RenderError::Layer)?;
    let open_end = background.find('>').ok_or(RenderError::Layer)? + 1;
    let close = background.rfind("</svg>").ok_or(RenderError::Layer)?;
    let mut svg = String::with_capacity(background.len() + inner.len());
    svg.push_str(&background[..open_end]);
    svg.push_str(background[open_end..close].trim());
    svg.push_str(inner.trim());
    svg.push_str("</svg>\n");
    assert_inert(&svg);
    Ok(svg)
}

/// What is between `<svg ...>` and `</svg>`.
fn svg_inner(svg: &str) -> Option<&str> {
    let start = svg.find("<svg")?;
    let open_end = start + svg[start..].find('>')? + 1;
    let close = svg.rfind("</svg>")?;
    (open_end <= close).then(|| &svg[open_end..close])
}

/// Link preview PNG.
pub fn og_png(card: &CardData) -> Result<Vec<u8>, RenderError> {
    png(&og_source(card)?, OG_SIZE)
}

/// README card as PNG (tests and evidence only; the API serves the SVG).
pub fn readme_png(card: &CardData) -> Result<Vec<u8>, RenderError> {
    png(&readme_source(card)?, README_SIZE)
}

fn png(source: &str, (w, h): (u32, u32)) -> Result<Vec<u8>, RenderError> {
    let tree = tree(source)?;
    let mut pixmap = resvg::tiny_skia::Pixmap::new(w, h).ok_or(RenderError::Pixmap)?;
    resvg::render(
        &tree,
        resvg::tiny_skia::Transform::identity(),
        &mut pixmap.as_mut(),
    );
    pixmap.encode_png().map_err(|_| RenderError::Png)
}

/// Things that must never be in a served SVG. Panics in debug builds and tests; production logs
/// and the tests catch regressions.
pub fn inert_violation(svg: &str) -> Option<&'static str> {
    let lower = svg.to_ascii_lowercase();
    [
        ("<text", "text element"),
        ("<tspan", "tspan element"),
        ("<script", "script element"),
        ("<foreignobject", "foreignObject"),
        ("<image", "image element"),
        ("<use", "use element"),
        ("<style", "style element"),
        ("href", "href attribute"),
        ("url(http", "external url()"),
        ("url(data", "data url()"),
        ("@import", "@import"),
        ("javascript:", "javascript: URL"),
        (" on", "event handler attribute"),
    ]
    .into_iter()
    .find(|(needle, _)| lower.contains(needle))
    .map(|(_, what)| what)
}

fn assert_inert(svg: &str) {
    if let Some(what) = inert_violation(svg) {
        debug_assert!(false, "rendered SVG contains {what}");
        tracing::error!(what, "rendered SVG is not inert");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wrap_breaks_cjk_and_keeps_punctuation() {
        let lines = wrap("你總是在凌晨三點把需求講得很清楚，然後說謝謝。", 10.0, 3);
        assert_eq!(lines[0].chars().count(), 10);
        assert!(
            lines
                .iter()
                .all(|l| !l.starts_with('，') && !l.starts_with('。'))
        );
        assert_eq!(
            lines.concat(),
            "你總是在凌晨三點把需求講得很清楚，然後說謝謝。"
        );
    }

    #[test]
    fn wrap_prefers_spaces_in_latin() {
        let lines = wrap("Ship it then ask why later", 10.0, 4);
        assert!(
            lines
                .iter()
                .all(|l| !l.ends_with(' ') && !l.starts_with(' '))
        );
        assert_eq!(lines.join(" "), "Ship it then ask why later");
    }

    #[test]
    fn wrap_ellipsizes_overflow() {
        let lines = wrap(&"字".repeat(50), 10.0, 2);
        assert_eq!(lines.len(), 2);
        assert!(lines[1].ends_with('…'));
    }

    #[test]
    fn sky_is_seeded_by_id() {
        let a = halftone(
            &mut Rng::for_card("aaaaaaaaaa"),
            README_SIZE,
            11.0,
            ORBIT_BLUE,
            (400.0, 90.0),
            &[],
        );
        let b = halftone(
            &mut Rng::for_card("aaaaaaaaaa"),
            README_SIZE,
            11.0,
            ORBIT_BLUE,
            (400.0, 90.0),
            &[],
        );
        let c = halftone(
            &mut Rng::for_card("bbbbbbbbbb"),
            README_SIZE,
            11.0,
            ORBIT_BLUE,
            (400.0, 90.0),
            &[],
        );
        let key = |d: &Vec<Dot>| d.iter().map(|d| (d.x, d.y, d.kind)).collect::<Vec<_>>();
        assert_eq!(key(&a), key(&b));
        assert_ne!(key(&a), key(&c));
    }
}
