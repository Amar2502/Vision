from pathlib import Path
import sqlite3

from database import get_connection

_ARTICLE_MIGRATIONS: list[tuple[str, str]] = [
    ("published_ts", "INTEGER"),
    ("tags", "TEXT"),
    ("full_text", "TEXT"),
    ("content_tier", "TEXT DEFAULT 'rss_summary'"),
    ("cluster_id", "TEXT"),
]

_VIDEO_MIGRATIONS: list[tuple[str, str]] = [
    ("published_ts", "INTEGER"),
    ("transcript", "TEXT"),
]


def _table_exists(conn: sqlite3.Connection, table_name: str) -> bool:
    row = conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?",
        (table_name,),
    ).fetchone()
    return row is not None


def _migrate_table_columns(
    conn: sqlite3.Connection,
    table_name: str,
    columns: list[tuple[str, str]],
) -> None:
    if not _table_exists(conn, table_name):
        return

    existing = {
        row["name"]
        for row in conn.execute(f"PRAGMA table_info({table_name})").fetchall()
    }
    for col_name, col_def in columns:
        if col_name not in existing:
            conn.execute(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}")


def _needs_fts_rebuild(
    conn: sqlite3.Connection,
    source_table: str,
    fts_table: str,
    fts_existed: bool,
) -> bool:
    if not fts_existed:
        return True
    docsize_table = f"{fts_table}_docsize"
    if not _table_exists(conn, docsize_table):
        return True
    src_count = conn.execute(f"SELECT count(*) FROM {source_table}").fetchone()[0]
    fts_count = conn.execute(f"SELECT count(*) FROM {docsize_table}").fetchone()[0]
    return src_count != fts_count


def init_db() -> None:
    """Create and migrate SQLite tables, indexes, and FTS5 triggers safely."""
    schema_path = Path(__file__).with_name("schema.sql")
    conn = get_connection()
    try:
        articles_fts_existed = _table_exists(conn, "articles_fts")
        videos_fts_existed = _table_exists(conn, "videos_fts")

        # 1. Safely add new columns to pre-existing tables before creating indexes/triggers
        _migrate_table_columns(conn, "articles", _ARTICLE_MIGRATIONS)
        _migrate_table_columns(conn, "videos", _VIDEO_MIGRATIONS)
        conn.commit()

        # 2. Apply idempotent full schema (tables, indexes, FTS5 virtual tables, triggers)
        with schema_path.open("r", encoding="utf-8") as file:
            conn.executescript(file.read())

        # 3. Populate/repair FTS5 inverted indexes BEFORE any UPDATE triggers fire
        if _needs_fts_rebuild(conn, "articles", "articles_fts", articles_fts_existed):
            conn.execute("INSERT INTO articles_fts(articles_fts) VALUES('rebuild')")
        if _needs_fts_rebuild(conn, "videos", "videos_fts", videos_fts_existed):
            conn.execute("INSERT INTO videos_fts(videos_fts) VALUES('rebuild')")

        # 4. Backfill published_ts for legacy rows missing Unix epoch timestamps
        conn.execute(
            """
            UPDATE articles
            SET published_ts = CAST(strftime('%s', published) AS INTEGER)
            WHERE published_ts IS NULL
              AND published IS NOT NULL
              AND strftime('%s', published) IS NOT NULL
            """
        )

        conn.commit()
    finally:
        conn.close()


if __name__ == "__main__":
    init_db()
    print("Database initialized with FTS5 and WAL mode.")
