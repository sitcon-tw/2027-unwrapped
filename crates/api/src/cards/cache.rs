//! A small in-memory LRU for rendered images, bounded by total bytes.
//!
//! It only saves rendering work: every request still reads the card row first, so a deleted
//! card answers 410 even on an instance whose cache still holds its image. Deleting also evicts
//! the entry on the instance that handled the delete.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Format {
    ReadmeSvg,
    OgPng,
}

struct Entry {
    bytes: Arc<[u8]>,
    used: u64,
}

struct Inner {
    map: HashMap<(String, Format), Entry>,
    total: usize,
    tick: u64,
}

pub struct ImageCache {
    inner: Mutex<Inner>,
    cap: usize,
}

impl ImageCache {
    pub fn new(cap_bytes: usize) -> Self {
        Self {
            inner: Mutex::new(Inner {
                map: HashMap::new(),
                total: 0,
                tick: 0,
            }),
            cap: cap_bytes,
        }
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, Inner> {
        self.inner
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    pub fn get(&self, id: &str, format: Format) -> Option<Arc<[u8]>> {
        let mut inner = self.lock();
        inner.tick += 1;
        let tick = inner.tick;
        let entry = inner.map.get_mut(&(id.to_owned(), format))?;
        entry.used = tick;
        Some(entry.bytes.clone())
    }

    pub fn insert(&self, id: &str, format: Format, bytes: Arc<[u8]>) {
        if bytes.len() > self.cap {
            return;
        }
        let mut inner = self.lock();
        inner.tick += 1;
        let used = inner.tick;
        let len = bytes.len();
        if let Some(old) = inner
            .map
            .insert((id.to_owned(), format), Entry { bytes, used })
        {
            inner.total -= old.bytes.len();
        }
        inner.total += len;
        while inner.total > self.cap {
            let Some(oldest) = inner
                .map
                .iter()
                .min_by_key(|(_, e)| e.used)
                .map(|(k, _)| k.clone())
            else {
                break;
            };
            if let Some(e) = inner.map.remove(&oldest) {
                inner.total -= e.bytes.len();
            }
        }
    }

    /// Drops every format of `id`.
    pub fn evict(&self, id: &str) {
        let mut inner = self.lock();
        for format in [Format::ReadmeSvg, Format::OgPng] {
            if let Some(e) = inner.map.remove(&(id.to_owned(), format)) {
                inner.total -= e.bytes.len();
            }
        }
    }

    pub fn contains(&self, id: &str, format: Format) -> bool {
        self.lock().map.contains_key(&(id.to_owned(), format))
    }

    pub fn total_bytes(&self) -> usize {
        self.lock().total
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bytes(n: usize) -> Arc<[u8]> {
        vec![0u8; n].into()
    }

    #[test]
    fn evicts_least_recently_used_by_bytes() {
        let c = ImageCache::new(100);
        c.insert("a", Format::OgPng, bytes(40));
        c.insert("b", Format::OgPng, bytes(40));
        assert!(c.get("a", Format::OgPng).is_some(), "touch a");
        c.insert("c", Format::OgPng, bytes(40));
        assert!(c.contains("a", Format::OgPng));
        assert!(!c.contains("b", Format::OgPng), "b was least recently used");
        assert!(c.contains("c", Format::OgPng));
        assert_eq!(c.total_bytes(), 80);
    }

    #[test]
    fn evict_drops_both_formats_and_oversize_is_skipped() {
        let c = ImageCache::new(100);
        c.insert("a", Format::OgPng, bytes(10));
        c.insert("a", Format::ReadmeSvg, bytes(10));
        c.insert("a", Format::ReadmeSvg, bytes(20));
        assert_eq!(c.total_bytes(), 30);
        c.evict("a");
        assert_eq!(c.total_bytes(), 0);
        c.insert("big", Format::OgPng, bytes(101));
        assert!(!c.contains("big", Format::OgPng));
    }
}
