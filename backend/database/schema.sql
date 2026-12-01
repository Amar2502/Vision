CREATE TABLE IF NOT EXISTS articles(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    summary TEXT,
    link TEXT UNIQUE NOT NULL,
    source TEXT,
    published TEXT,
    published_ts INTEGER,
    category TEXT,
    country TEXT,
    importance INTEGER,
    tags TEXT,
    full_text TEXT,
    content_tier TEXT DEFAULT 'rss_summary',
    cluster_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(published);
CREATE INDEX IF NOT EXISTS idx_articles_published_ts ON articles(published_ts);
CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category);
CREATE INDEX IF NOT EXISTS idx_articles_importance ON articles(importance);
CREATE INDEX IF NOT EXISTS idx_articles_cluster_id ON articles(cluster_id);

CREATE VIRTUAL TABLE IF NOT EXISTS articles_fts USING fts5(
    link UNINDEXED,
    title,
    summary,
    full_text,
    country,
    category,
    source,
    content='articles',
    content_rowid='id'
);

CREATE TRIGGER IF NOT EXISTS articles_ai AFTER INSERT ON articles BEGIN
    INSERT INTO articles_fts(rowid, link, title, summary, full_text, country, category, source)
    VALUES (new.id, new.link, new.title, new.summary, new.full_text, new.country, new.category, new.source);
END;

CREATE TRIGGER IF NOT EXISTS articles_ad AFTER DELETE ON articles BEGIN
    INSERT INTO articles_fts(articles_fts, rowid, link, title, summary, full_text, country, category, source)
    VALUES ('delete', old.id, old.link, old.title, old.summary, old.full_text, old.country, old.category, old.source);
END;

CREATE TRIGGER IF NOT EXISTS articles_au AFTER UPDATE ON articles BEGIN
    INSERT INTO articles_fts(articles_fts, rowid, link, title, summary, full_text, country, category, source)
    VALUES ('delete', old.id, old.link, old.title, old.summary, old.full_text, old.country, old.category, old.source);
    INSERT INTO articles_fts(rowid, link, title, summary, full_text, country, category, source)
    VALUES (new.id, new.link, new.title, new.summary, new.full_text, new.country, new.category, new.source);
END;

CREATE TABLE IF NOT EXISTS videos(
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    link TEXT UNIQUE NOT NULL,
    source TEXT,
    published TEXT,
    published_ts INTEGER,
    summary TEXT,
    transcript TEXT
);

CREATE INDEX IF NOT EXISTS idx_videos_published_ts ON videos(published_ts);

CREATE VIRTUAL TABLE IF NOT EXISTS videos_fts USING fts5(
    id UNINDEXED,
    link UNINDEXED,
    title,
    summary,
    transcript,
    source,
    content='videos',
    content_rowid='rowid'
);

CREATE TRIGGER IF NOT EXISTS videos_ai AFTER INSERT ON videos BEGIN
    INSERT INTO videos_fts(rowid, id, link, title, summary, transcript, source)
    VALUES (new.rowid, new.id, new.link, new.title, new.summary, new.transcript, new.source);
END;

CREATE TRIGGER IF NOT EXISTS videos_ad AFTER DELETE ON videos BEGIN
    INSERT INTO videos_fts(videos_fts, rowid, id, link, title, summary, transcript, source)
    VALUES ('delete', old.rowid, old.id, old.link, old.title, old.summary, old.transcript, old.source);
END;

CREATE TRIGGER IF NOT EXISTS videos_au AFTER UPDATE ON videos BEGIN
    INSERT INTO videos_fts(videos_fts, rowid, id, link, title, summary, transcript, source)
    VALUES ('delete', old.rowid, old.id, old.link, old.title, old.summary, old.transcript, old.source);
    INSERT INTO videos_fts(rowid, id, link, title, summary, transcript, source)
    VALUES (new.rowid, new.id, new.link, new.title, new.summary, new.transcript, new.source);
END;
