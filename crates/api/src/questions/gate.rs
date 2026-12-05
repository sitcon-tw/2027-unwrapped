//! Concurrent SSE stream limits (D3-4): a global cap per instance and a per-source cap.
//!
//! A [`StreamPermit`] is held by the stream and released when the stream is dropped, so a
//! client that disconnects frees its slot at once.

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::{Arc, Mutex};

/// Counts open streams, in total and per client key.
#[derive(Debug)]
pub struct StreamGate {
    max_total: usize,
    max_per_source: usize,
    open: Mutex<Open>,
}

#[derive(Debug, Default)]
struct Open {
    total: usize,
    per_source: HashMap<IpAddr, usize>,
}

/// Why a stream was refused.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refused {
    Total,
    Source,
}

impl StreamGate {
    pub fn new(max_total: usize, max_per_source: usize) -> Arc<Self> {
        Arc::new(Self {
            max_total,
            max_per_source,
            open: Mutex::new(Open::default()),
        })
    }

    /// Takes a slot for `source`, or says which cap is full.
    pub fn acquire(self: &Arc<Self>, source: IpAddr) -> Result<StreamPermit, Refused> {
        let mut open = self
            .open
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        if open.total >= self.max_total {
            return Err(Refused::Total);
        }
        let mine = open.per_source.entry(source).or_insert(0);
        if *mine >= self.max_per_source {
            return Err(Refused::Source);
        }
        *mine += 1;
        open.total += 1;
        Ok(StreamPermit {
            gate: Arc::clone(self),
            source,
        })
    }

    /// Streams open now.
    pub fn open(&self) -> usize {
        self.open
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .total
    }
}

/// One open stream; dropping it frees the slot.
#[derive(Debug)]
pub struct StreamPermit {
    gate: Arc<StreamGate>,
    source: IpAddr,
}

impl Drop for StreamPermit {
    fn drop(&mut self) {
        let mut open = self
            .gate
            .open
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        open.total = open.total.saturating_sub(1);
        if let Some(n) = open.per_source.get_mut(&self.source) {
            *n -= 1;
            if *n == 0 {
                open.per_source.remove(&self.source);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn caps_and_release() {
        let gate = StreamGate::new(3, 2);
        let a: IpAddr = "203.0.113.1".parse().unwrap();
        let b: IpAddr = "203.0.113.2".parse().unwrap();
        let p1 = gate.acquire(a).unwrap();
        let _p2 = gate.acquire(a).unwrap();
        assert_eq!(gate.acquire(a).unwrap_err(), Refused::Source);
        let _p3 = gate.acquire(b).unwrap();
        assert_eq!(gate.acquire(b).unwrap_err(), Refused::Total);
        drop(p1);
        assert_eq!(gate.open(), 2);
        gate.acquire(a).unwrap();
    }
}
