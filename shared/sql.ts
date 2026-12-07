export type SqlValue = string | number | null;

export interface SqlExecutor {
  all<T = Record<string, unknown>>(sql: string, params?: SqlValue[]): Promise<T[]>;
  first<T = Record<string, unknown>>(sql: string, params?: SqlValue[]): Promise<T | null>;
  run(sql: string, params?: SqlValue[]): Promise<void>;
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    pen_name TEXT NOT NULL,
    avatar_preset TEXT NOT NULL DEFAULT 'ink-green',
    avatar_url TEXT,
    role TEXT NOT NULL DEFAULT '小组成员',
    city TEXT NOT NULL DEFAULT '',
    motto TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    primary_genre TEXT NOT NULL DEFAULT '短篇小说',
    primary_genres_json TEXT NOT NULL DEFAULT '["短篇小说"]',
    joined_date TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS rounds (
    id TEXT PRIMARY KEY,
    issue_number INTEGER NOT NULL,
    title TEXT NOT NULL,
    theme_prompt TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'blind',
    start_date TEXT NOT NULL,
    deadline TEXT NOT NULL,
    revealed_at TEXT,
    required_reviews_per_work INTEGER NOT NULL DEFAULT 2,
    hero_image TEXT NOT NULL DEFAULT '',
    creator_id TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS works (
    id TEXT PRIMARY KEY,
    round_id TEXT NOT NULL,
    anonymous_code TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT,
    genre TEXT NOT NULL,
    author_id TEXT NOT NULL,
    submitted_at TEXT NOT NULL,
    updated_at TEXT,
    cover_image TEXT,
    cover_caption TEXT,
    cover_design_json TEXT NOT NULL,
    author_note TEXT,
    source_file_json TEXT,
    paragraphs_json TEXT NOT NULL,
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_works_round ON works(round_id)`,
  `CREATE TABLE IF NOT EXISTS highlights (
    id TEXT PRIMARY KEY,
    work_id TEXT NOT NULL,
    paragraph_index INTEGER NOT NULL,
    start_offset INTEGER NOT NULL,
    end_offset INTEGER NOT NULL,
    selected_text TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'amber',
    note_type TEXT,
    note TEXT NOT NULL DEFAULT '',
    author_id TEXT NOT NULL,
    created_at_text TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_highlights_work ON highlights(work_id)`,
  `CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    work_id TEXT NOT NULL,
    reviewer_id TEXT NOT NULL,
    created_at_text TEXT NOT NULL,
    overall_comment TEXT NOT NULL DEFAULT '',
    interview_question TEXT,
    dimensions_json TEXT,
    scores_json TEXT,
    endorsed_tags_json TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_reviews_work ON reviews(work_id)`,
  `CREATE TABLE IF NOT EXISTS replies (
    id TEXT PRIMARY KEY,
    parent_type TEXT NOT NULL,
    parent_id TEXT NOT NULL,
    work_id TEXT NOT NULL,
    author_id TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at_text TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_replies_parent ON replies(parent_type, parent_id)`,
  `CREATE TABLE IF NOT EXISTS recommendations (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL DEFAULT '书籍',
    title TEXT NOT NULL,
    creator TEXT,
    reason TEXT NOT NULL,
    work_id TEXT,
    recommender_id TEXT NOT NULL,
    created_at_text TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS likes (
    id TEXT PRIMARY KEY,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    paragraph_index INTEGER NOT NULL DEFAULT -1,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_likes_target ON likes(target_type, target_id)`,
];

const initializedExecutors = new WeakSet<object>();

export async function ensureSchema(db: SqlExecutor): Promise<void> {
  if (initializedExecutors.has(db as object)) return;
  for (const stmt of SCHEMA_STATEMENTS) {
    await db.run(stmt);
  }
  initializedExecutors.add(db as object);
}
