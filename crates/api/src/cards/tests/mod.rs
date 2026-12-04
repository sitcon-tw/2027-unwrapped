//! B6a tests: snapshots of both cards for three data sets, SVG safety, input validation and the
//! HTTP flows (create, images, landing, delete by token and by GitHub identity, 410 and cache
//! invalidation). `UPDATE_SNAPSHOTS=1` rewrites `snapshots/`; `B6A_EVIDENCE=<dir>` also writes
//! every rendered file there.

mod http;

use std::path::PathBuf;

use super::render::{self, CardData};

fn fixtures() -> Vec<(&'static str, CardData)> {
    vec![
        (
            "hdmi-agent-verdict",
            CardData {
                id: "Fx3kP9qLmA0bC1dE2fG3hI".to_owned(),
                persona: "HDMI".to_owned(),
                quiz: false,
                celebrity_id: Some("ada-lovelace".to_owned()),
                verdict: Some("你總是在凌晨三點把需求講得很清楚，然後說謝謝。".to_owned()),
                verdict_agent: Some(1),
                utm_content: Some("card-c".to_owned()),
            },
        ),
        (
            "lafj-quiz-own-question",
            CardData {
                id: "q7Wz2nR5tY8uI1oP4aS6dF".to_owned(),
                persona: "LAFJ".to_owned(),
                quiz: true,
                celebrity_id: None,
                verdict: Some("如果 AI 會寫 code，我該不該學演算法？".to_owned()),
                verdict_agent: Some(0),
                utm_content: Some("card-b".to_owned()),
            },
        ),
        (
            "ldmj-celebrity-only",
            CardData {
                id: "Zz9_-Yy8Xx7Ww6Vv5Uu4Tt".to_owned(),
                persona: "LDMJ".to_owned(),
                quiz: false,
                celebrity_id: Some("ada-lovelace".to_owned()),
                verdict: None,
                verdict_agent: None,
                utm_content: None,
            },
        ),
    ]
}

fn snapshot_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/cards/tests/snapshots")
}

fn evidence(name: &str, bytes: &[u8]) {
    if let Ok(dir) = std::env::var("B6A_EVIDENCE") {
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(PathBuf::from(dir).join(name), bytes).unwrap();
    }
}

fn updating() -> bool {
    std::env::var("UPDATE_SNAPSHOTS").is_ok_and(|v| v == "1")
}

/// Text snapshots must match byte for byte.
fn check_text(name: &str, actual: &str) {
    evidence(name, actual.as_bytes());
    let path = snapshot_dir().join(name);
    if updating() {
        std::fs::write(&path, actual).unwrap();
        return;
    }
    let expected = std::fs::read_to_string(&path)
        .unwrap_or_else(|_| panic!("missing snapshot {name}; run with UPDATE_SNAPSHOTS=1"));
    assert!(
        expected == actual,
        "snapshot {name} changed; run with UPDATE_SNAPSHOTS=1"
    );
}

/// PNG snapshots are compared by pixels with a small tolerance: rasterization may differ by a
/// rounding step between CPUs (SIMD paths).
fn check_png(name: &str, actual: &[u8]) {
    evidence(name, actual);
    let path = snapshot_dir().join(name);
    if updating() {
        std::fs::write(&path, actual).unwrap();
        return;
    }
    let expected = std::fs::read(&path)
        .unwrap_or_else(|_| panic!("missing snapshot {name}; run with UPDATE_SNAPSHOTS=1"));
    let a = resvg::tiny_skia::Pixmap::decode_png(actual).unwrap();
    let e = resvg::tiny_skia::Pixmap::decode_png(&expected).unwrap();
    assert_eq!(
        (a.width(), a.height()),
        (e.width(), e.height()),
        "{name} size"
    );
    let differing = a
        .data()
        .chunks(4)
        .zip(e.data().chunks(4))
        .filter(|(p, q)| p.iter().zip(*q).any(|(x, y)| x.abs_diff(*y) > 8))
        .count();
    let total = (a.width() * a.height()) as usize;
    assert!(
        differing * 1000 <= total,
        "{name}: {differing} of {total} pixels differ; run with UPDATE_SNAPSHOTS=1 if intended"
    );
}

#[test]
fn snapshots_of_both_cards_for_three_data_sets() {
    for (name, card) in fixtures() {
        let readme = render::readme_svg(&card).unwrap();
        check_text(&format!("{name}.readme.svg"), &readme);
        check_png(
            &format!("{name}.readme.png"),
            &render::readme_png(&card).unwrap(),
        );
        check_text(&format!("{name}.og.svg"), &render::og_svg(&card).unwrap());
        check_png(&format!("{name}.og.png"), &render::og_png(&card).unwrap());
    }
}

#[test]
fn png_sizes() {
    for (_, card) in fixtures() {
        let og = resvg::tiny_skia::Pixmap::decode_png(&render::og_png(&card).unwrap()).unwrap();
        assert_eq!((og.width(), og.height()), render::OG_SIZE);
        let readme =
            resvg::tiny_skia::Pixmap::decode_png(&render::readme_png(&card).unwrap()).unwrap();
        assert_eq!((readme.width(), readme.height()), render::README_SIZE);
    }
}

/// Every attribute name in an SVG document, lowercased.
fn attribute_names(svg: &str) -> Vec<String> {
    let mut names = Vec::new();
    for tag in svg.split('<').skip(1) {
        let tag = tag.split('>').next().unwrap_or("");
        let mut rest = tag.split_once(char::is_whitespace).map_or("", |(_, r)| r);
        while let Some((name, after)) = rest.split_once('=') {
            names.push(name.trim().to_ascii_lowercase());
            let after = after.trim_start();
            let quote = after.chars().next().unwrap_or('"');
            let after = &after[1..];
            rest = after.split_once(quote).map_or("", |(_, r)| r);
        }
    }
    names
}

fn assert_svg_is_inert(svg: &str) {
    let lower = svg.to_ascii_lowercase();
    assert!(!lower.contains("<text"), "no <text>");
    assert!(!lower.contains("<tspan"), "no <tspan>");
    assert!(!lower.contains("<script"), "no <script>");
    assert!(!lower.contains("<foreignobject"), "no foreignObject");
    assert!(!lower.contains("<image"), "no <image>");
    assert!(!lower.contains("<style"), "no <style>");
    assert!(
        !lower.contains("http://") || lower.matches("http://").count() == 1,
        "only the xmlns"
    );
    assert!(!lower.contains("https://"), "no external URL");
    assert!(!lower.contains("javascript:"));
    for name in attribute_names(svg) {
        assert!(!name.starts_with("on"), "event handler {name}");
        assert!(!name.contains("href"), "reference attribute {name}");
    }
    // The only url() references are local fragments (#glow).
    for (i, _) in lower.match_indices("url(") {
        assert!(
            lower[i + 4..].starts_with('#'),
            "url() must be a local fragment"
        );
    }
    assert_eq!(render::inert_violation(svg), None);
}

#[test]
fn served_svgs_have_no_text_script_or_external_references() {
    let mut cards: Vec<CardData> = fixtures().into_iter().map(|(_, c)| c).collect();
    // Hostile-looking but valid text is escaped by the template and drawn as paths.
    cards.push(CardData {
        verdict: Some("\"><script>alert(1)</script><a href=x>&amp;".to_owned()),
        ..cards[0].clone()
    });
    for card in &cards {
        let svg = render::readme_svg(card).unwrap();
        assert!(svg.starts_with("<svg"), "{svg:.40}");
        assert_svg_is_inert(&svg);
        assert_svg_is_inert(&render::og_svg(card).unwrap());
    }
}

#[test]
fn template_escapes_text_before_layout() {
    let card = CardData {
        verdict: Some("<script>&\"'".to_owned()),
        ..fixtures()[0].1.clone()
    };
    let source = render::readme_source(&card).unwrap();
    assert!(!source.contains("<script>"));
    assert!(source.contains("&#60;script&#62;&#38;&#34;&#39;"));
}

#[test]
fn every_persona_renders() {
    for a in ["H", "L"] {
        for b in ["D", "A"] {
            for c in ["M", "F"] {
                for d in ["I", "J"] {
                    let card = CardData {
                        persona: format!("{a}{b}{c}{d}"),
                        ..fixtures()[2].1.clone()
                    };
                    assert_svg_is_inert(&render::readme_svg(&card).unwrap());
                    render::og_source(&card).unwrap();
                }
            }
        }
    }
}

#[test]
fn inert_check_catches_bad_markup() {
    assert_eq!(
        render::inert_violation("<svg><text>x</text></svg>"),
        Some("text element")
    );
    assert!(render::inert_violation("<svg><script/></svg>").is_some());
    assert!(render::inert_violation("<svg><use href='a.svg#x'/></svg>").is_some());
    assert!(render::inert_violation("<svg onload='x()'></svg>").is_some());
    assert!(attribute_names("<path onclick=\"x\" d=\"M0\"/>").contains(&"onclick".to_owned()));
}

#[test]
fn served_svg_renders_the_same_without_any_font() {
    for (name, card) in fixtures() {
        let svg = render::readme_svg(&card).unwrap();
        // An empty font database, like a client with no Noto Sans TC.
        let tree = usvg::Tree::from_str(&svg, &usvg::Options::default()).unwrap();
        let (w, h) = render::README_SIZE;
        let mut pixmap = resvg::tiny_skia::Pixmap::new(w, h).unwrap();
        resvg::render(
            &tree,
            resvg::tiny_skia::Transform::identity(),
            &mut pixmap.as_mut(),
        );
        let reference =
            resvg::tiny_skia::Pixmap::decode_png(&render::readme_png(&card).unwrap()).unwrap();
        let differing = pixmap
            .data()
            .chunks(4)
            .zip(reference.data().chunks(4))
            .filter(|(p, q)| p.iter().zip(*q).any(|(x, y)| x.abs_diff(*y) > 48))
            .count();
        let total = (w * h) as usize;
        assert!(
            differing * 100 <= total,
            "{name}: {differing} of {total} pixels differ from the font-rendered PNG"
        );
    }
}
