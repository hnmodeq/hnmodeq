#!/usr/bin/env node
'use strict';
/**
 * Ingest externally hosted video links (e.g. ParsPack download server)
 * into the panel state items.
 *
 * Input formats (one entry per line, blanks and `#` comments ignored):
 *   https://cdn.example.com/1.mp4                    (key = URL basename)
 *   1.mp4 https://cdn.example.com/whatever.mp4       (explicit key first)
 *   https://cdn.example.com/whatever.mp4 1.mp4       (explicit key last)
 *
 * Posters (optional second file, same formats): image URLs are matched
 * to videos by filename stem (1.jpg -> 1.mp4) or by explicit video key.
 *
 * Output (in --out dir, default .cache/ingest-out):
 *   items.json  {items: {<key>: {src, poster?, blob:false}}} to eyeball
 *   update.sql  CAS-guarded UPDATEs merging items into hnmodeq_state
 *               and gallery_data (revision must match --revision)
 *
 * Usage:
 *   node scripts/ingest-video-links.cjs links.txt [--posters posters.txt]
 *        [--revision N] [--expect keys.txt] [--out DIR]
 */
const fs = require('node:fs');
const path = require('node:path');

const VIDEO_EXT = /\.(mp4|m4v|mov|webm|ogv|ogg|avi|mkv|mpeg|mpg|3gp)$/i;
const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif)$/i;

function parseArgs(argv) {
  const opts = { links: null, posters: null, revision: null, expect: null, out: '.cache/ingest-out' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--posters') opts.posters = argv[++i];
    else if (a === '--revision') opts.revision = Number(argv[++i]);
    else if (a === '--expect') opts.expect = argv[++i];
    else if (a === '--out') opts.out = argv[++i];
    else if (!opts.links) opts.links = a;
    else { console.error('Unexpected argument:', a); process.exit(2); }
  }
  return opts;
}

function urlBasename(u) {
  try { return decodeURIComponent(new URL(u).pathname.split('/').filter(Boolean).pop() || ''); }
  catch { return ''; }
}
function stemOf(name) { return String(name || '').replace(/\.[^.]+$/, ''); }

function parseLines(file, kind) {
  const problems = [];
  const entries = [];
  const text = fs.readFileSync(file, 'utf8');
  text.split(/\r?\n/).forEach((raw, idx) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const tokens = line.split(/[\s,;]+/).filter(Boolean);
    const url = tokens.find(t => /^https?:\/\//i.test(t));
    const other = tokens.find(t => t !== url);
    if (!url) { problems.push(`line ${idx + 1}: no URL in "${line}"`); return; }
    const key = other || urlBasename(url);
    if (!key) { problems.push(`line ${idx + 1}: cannot derive key from "${url}"`); return; }
    entries.push({ key, url, line: idx + 1 });
  });
  return { entries, problems };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.links) { console.error('Usage: node scripts/ingest-video-links.cjs links.txt [--posters posters.txt] [--revision N] [--expect keys.txt] [--out DIR]'); process.exit(2); }

  const problems = [];
  const { entries, problems: lp } = parseLines(opts.links, 'video');
  problems.push(...lp);
  const items = {};
  const seen = new Set();
  for (const e of entries) {
    if (!VIDEO_EXT.test(e.key) && !VIDEO_EXT.test(urlBasename(e.url))) problems.push(`line ${e.line}: "${e.key}" does not look like a video file`);
    if (seen.has(e.key)) problems.push(`line ${e.line}: duplicate key "${e.key}" (keeping first)`);
    if (seen.has(e.key)) continue;
    seen.add(e.key);
    items[e.key] = { src: e.url, blob: false };
  }

  let posterCount = 0;
  if (opts.posters) {
    const { entries: posterEntries, problems: pp } = parseLines(opts.posters, 'image');
    problems.push(...pp);
    const byStem = new Map(Object.keys(items).map(k => [stemOf(k), k]));
    for (const e of posterEntries) {
      if (!IMAGE_EXT.test(urlBasename(e.url)) && !IMAGE_EXT.test(e.key)) problems.push(`poster line ${e.line}: "${e.url}" does not look like an image`);
      const target = items[e.key] ? e.key : byStem.get(stemOf(e.key));
      if (!target) { problems.push(`poster line ${e.line}: no video matches "${e.key}", skipped`); continue; }
      items[target].poster = e.url;
      posterCount++;
    }
  }

  let missing = [];
  if (opts.expect) {
    const expected = fs.readFileSync(opts.expect, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    missing = expected.filter(k => !items[k]);
    const extra = Object.keys(items).filter(k => !expected.includes(k));
    if (extra.length) problems.push('keys not in expected list: ' + extra.join(', '));
  }

  fs.mkdirSync(opts.out, { recursive: true });
  const itemsJson = JSON.stringify(items);
  fs.writeFileSync(path.join(opts.out, 'items.json'), JSON.stringify({ items }, null, 2) + '\n');
  const literal = "'" + itemsJson.replace(/'/g, "''") + "'::jsonb";
  // Deep-merge per item: existing panel fields on an item (tags,
  // sectionId, ...) survive ingestion; only incoming fields win.
  const merged = `(coalesce(data->'items', '{}'::jsonb) || (SELECT jsonb_object_agg(k, coalesce((data->'items')->k, '{}'::jsonb) || v) FROM jsonb_each(${literal}) AS e(k, v)))`;
  const revClause = Number.isInteger(opts.revision) ? ` AND revision = ${opts.revision}` : '';
  const revSet = Number.isInteger(opts.revision) ? 'revision = revision + 1' : 'revision = revision';
  const sql = [
    '-- Generated by scripts/ingest-video-links.cjs — review items.json before applying.',
    `UPDATE hnmodeq_state SET data = jsonb_set(data, '{items}', ${merged}), ${revSet}, updated_at = now() WHERE id = 1${revClause};`,
    `UPDATE gallery_data SET data = jsonb_set(data, '{items}', ${merged}), ${revSet}, updated_at = now() WHERE id = 1${revClause};`,
    '',
  ].join('\n');
  fs.writeFileSync(path.join(opts.out, 'update.sql'), sql);

  console.log(`videos: ${Object.keys(items).length}, posters matched: ${posterCount}${opts.expect ? `, missing vs expected: ${missing.length}` : ''}`);
  if (missing.length) console.log('missing keys:', missing.join(', '));
  if (problems.length) { console.log('problems:'); for (const p of problems) console.log(' -', p); }
  console.log(`wrote ${path.join(opts.out, 'items.json')} and ${path.join(opts.out, 'update.sql')}`);
  if (!Number.isInteger(opts.revision)) console.log('note: no --revision given, SQL has no CAS guard — read current revision from DB and re-run with it before applying.');
}

main();
