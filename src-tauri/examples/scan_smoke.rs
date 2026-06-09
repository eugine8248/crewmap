// crewmap — smoke test for the scanner against a real agents-root.
//
// Run with:  cargo run --example scan_smoke -- <path-to-agents-root>
//
// Prints node + edge counts, category breakdown, and a sampling of nodes
// per type. Read-only — no DB writes.

use crewmap_lib::scanner;
use std::env;
use std::path::PathBuf;

fn main() {
    let args: Vec<String> = env::args().collect();
    let root = if args.len() > 1 {
        PathBuf::from(&args[1])
    } else {
        eprintln!("usage: scan_smoke <agents-root-path>");
        std::process::exit(2);
    };

    println!("Scanning: {}", root.display());
    let start = std::time::Instant::now();
    let result = match scanner::run(&root, "smoke") {
        Ok(r) => r,
        Err(e) => {
            eprintln!("scan failed: {}", e);
            std::process::exit(1);
        }
    };
    let elapsed = start.elapsed();

    println!("✓ Scan complete in {:.2?}", elapsed);
    println!("  Nodes: {}", result.nodes.len());
    println!("  Edges: {}", result.edges.len());

    // Counts by type.
    let mut by_kind: std::collections::HashMap<&str, usize> = std::collections::HashMap::new();
    for n in &result.nodes {
        *by_kind.entry(n.kind.as_str()).or_insert(0) += 1;
    }
    println!("\n  Nodes by type:");
    let mut kv: Vec<_> = by_kind.iter().collect();
    kv.sort_by_key(|(k, _)| *k);
    for (k, v) in kv {
        println!("    {:12} {:>4}", k, v);
    }

    // Counts by category.
    let mut by_cat: std::collections::HashMap<String, usize> = std::collections::HashMap::new();
    for n in &result.nodes {
        if let Some(c) = &n.category {
            *by_cat.entry(c.clone()).or_insert(0) += 1;
        }
    }
    println!("\n  Nodes by category:");
    let mut kv: Vec<_> = by_cat.iter().collect();
    kv.sort_by_key(|(k, _)| (*k).clone());
    for (k, v) in kv {
        println!("    {:12} {:>4}", k, v);
    }

    // Counts by edge type.
    let mut by_etype: std::collections::HashMap<&str, usize> = std::collections::HashMap::new();
    for e in &result.edges {
        *by_etype.entry(e.kind.as_str()).or_insert(0) += 1;
    }
    println!("\n  Edges by type:");
    let mut kv: Vec<_> = by_etype.iter().collect();
    kv.sort_by_key(|(k, _)| *k);
    for (k, v) in kv {
        println!("    {:12} {:>4}", k, v);
    }

    // PM status summary.
    let mut by_status: std::collections::HashMap<&str, usize> = std::collections::HashMap::new();
    for n in result.nodes.iter().filter(|n| n.kind == "pm") {
        *by_status.entry(n.status.as_str()).or_insert(0) += 1;
    }
    if !by_status.is_empty() {
        println!("\n  PMs by status:");
        let mut kv: Vec<_> = by_status.iter().collect();
        kv.sort_by_key(|(k, _)| *k);
        for (k, v) in kv {
            println!("    {:12} {:>4}", k, v);
        }
    }

    // Sample PM names.
    println!("\n  Sample PMs (first 10):");
    for n in result.nodes.iter().filter(|n| n.kind == "pm").take(10) {
        println!("    {}  ({}) [{}]", n.name, n.category.clone().unwrap_or_default(), n.status);
    }

    // Sample specialists.
    println!("\n  Sample specialists (first 10):");
    for n in result.nodes.iter().filter(|n| n.kind == "specialist").take(10) {
        println!("    {}  (parent={:?})", n.name, n.parent_id.as_deref().unwrap_or("none"));
    }
}
