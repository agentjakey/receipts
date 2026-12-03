// The bookshelf. content/books.yaml holds the shelf; collect looks each book up on Open
// Library (public API, no auth) and caches the raw response in data/raw/openlibrary/.
// derive turns the cache into a work page link and a page count. A failed or empty
// lookup falls back to an Open Library search link and no page count.
import fs from 'node:fs';
import path from 'node:path';
import { readYamlIf } from './common.ts';

export type ShelfEntry = { title: string; author: string; kind?: 'book' | 'story'; series?: string; featured?: boolean };
export type BooksFile = { total_read?: number | null; shelf?: ShelfEntry[] | null };
export type ShelfBook = {
  title: string; author: string; kind: 'book' | 'story'; series: string | null; featured: boolean;
  url: string; found: boolean; pages: number | null;
};

const slug = (b: ShelfEntry) => `${b.title} ${b.author}`.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');
export const searchUrl = (b: ShelfEntry) => `https://openlibrary.org/search?q=${encodeURIComponent(`${b.title} ${b.author}`)}`;

export function readShelf(contentDir: string): { totalRead: number | null; shelf: ShelfEntry[] } {
  const f = readYamlIf<BooksFile>(path.join(contentDir, 'books.yaml'));
  const shelf = (f?.shelf ?? []).filter((b) => b && b.title && b.author);
  const total = f?.total_read;
  return { totalRead: typeof total === 'number' && total > 0 ? Math.floor(total) : null, shelf };
}

/** Network: one Open Library search per uncached book. Raw responses go to raw/openlibrary/. */
export async function collectBooks(rawDir: string, contentDir: string) {
  const { shelf } = readShelf(contentDir);
  const dir = path.join(rawDir, 'openlibrary');
  fs.mkdirSync(dir, { recursive: true });
  for (const b of shelf) {
    const file = path.join(dir, `${slug(b)}.json`);
    if (fs.existsSync(file)) continue;
    const q = new URLSearchParams({ title: b.title, author: b.author, limit: '5', fields: 'key,title,author_name,number_of_pages_median,first_publish_year' });
    try {
      const res = await fetch(`https://openlibrary.org/search.json?${q}`, { headers: { 'User-Agent': 'wrapped-collector' } });
      if (!res.ok) { console.log(`  open library: ${res.status} for "${b.title}", will use a search link`); continue; }
      fs.writeFileSync(file, await res.text());
    } catch (e) {
      console.log(`  open library: lookup failed for "${b.title}" (${(e as Error).message}), will use a search link`);
    }
    await new Promise((r) => setTimeout(r, 400));
  }
}

/** Offline: shelf + cache -> books in shelf order, series kept together. */
export function deriveBooks(rawDir: string, contentDir: string): { totalRead: number | null; books: ShelfBook[] } {
  const { totalRead, shelf } = readShelf(contentDir);
  const out: ShelfBook[] = shelf.map((b) => {
    const kind = b.kind === 'story' ? 'story' : 'book';
    let doc: { key?: string; title?: string; author_name?: string[]; number_of_pages_median?: number } | undefined;
    const file = path.join(rawDir, 'openlibrary', `${slug(b)}.json`);
    if (fs.existsSync(file)) {
      try {
        const docs = (JSON.parse(fs.readFileSync(file, 'utf8')).docs ?? []) as NonNullable<typeof doc>[];
        const last = norm(b.author.split(' ').at(-1) ?? b.author);
        doc = docs.find((d) => norm(d.title ?? '') === norm(b.title) && (d.author_name ?? []).some((a) => norm(a).includes(last)))
          ?? docs.find((d) => (d.author_name ?? []).some((a) => norm(a).includes(last)));
      } catch { /* unreadable cache: fall back */ }
    }
    const found = !!doc?.key && /^\/works\/OL\d+W$/.test(doc.key);
    const pages = kind === 'book' && found && Number.isInteger(doc?.number_of_pages_median) && doc!.number_of_pages_median! > 0 ? doc!.number_of_pages_median! : null;
    return { title: b.title, author: b.author, kind, series: b.series ?? null, featured: b.featured === true, url: found ? `https://openlibrary.org${doc!.key}` : searchUrl(b), found, pages };
  });
  // Keep a series together, placed where its first book sits.
  const books: ShelfBook[] = [];
  for (const b of out) {
    if (books.includes(b)) continue;
    books.push(b);
    if (b.series) for (const o of out) if (o !== b && o.series === b.series && !books.includes(o)) books.push(o);
  }
  return { totalRead, books };
}
