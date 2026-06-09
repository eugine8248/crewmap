// crewmap — stable ID helper.
//
// Mirrors the Rust formula `sha256(filePath)[0..16]` used by scanner::walker::stable_id.
// We use Web Crypto for the same digest.
//
// Only used in the rare case the frontend needs to compute an ID without a
// round-trip (e.g. category IDs that are derived deterministically). Most
// nodes have their IDs assigned by the backend.

/** Compute sha256(input)[0..16] using Web Crypto. */
export async function stableId(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  const bytes = new Uint8Array(buf);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return hex.substring(0, 16);
}

/** Synthetic category-node ID — must match Rust scanner::synthesize_category_nodes. */
export function categoryNodeId(canvasId: string, category: string): string {
  return `category:${canvasId}:${category}`;
}
