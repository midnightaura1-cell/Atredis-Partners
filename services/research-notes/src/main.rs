//! Offline validation helper for research note JSON.
//! Intentionally contains no cross-chain bridge or custody logic.

use serde::{Deserialize, Serialize};
use std::env;
use std::fs;
use std::process::ExitCode;

#[derive(Debug, Deserialize, Serialize)]
struct ResearchNote {
    id: String,
    ecosystem: String,
    title: String,
    summary: String,
}

fn main() -> ExitCode {
    let path = env::args().nth(1).unwrap_or_else(|| {
        eprintln!("usage: nexus-research-notes <notes.json>");
        String::new()
    });
    if path.is_empty() {
        return ExitCode::from(2);
    }
    let raw = match fs::read_to_string(&path) {
        Ok(v) => v,
        Err(err) => {
            eprintln!("read error: {err}");
            return ExitCode::from(1);
        }
    };
    let notes: Vec<ResearchNote> = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(err) => {
            eprintln!("parse error: {err}");
            return ExitCode::from(1);
        }
    };
    for note in &notes {
        if note.id.is_empty() || note.ecosystem.is_empty() {
            eprintln!("invalid note: empty id/ecosystem");
            return ExitCode::from(1);
        }
    }
    println!("ok: {} research notes", notes.len());
    ExitCode::SUCCESS
}
