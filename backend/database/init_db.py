from pathlib import Path

from database.database import get_connection


def init_db() -> None:
    """Create database tables and indexes if they do not exist."""
    schema_path = Path(__file__).with_name("schema.sql")
    conn = get_connection()
    try:
        with schema_path.open("r", encoding="utf-8") as file:
            conn.executescript(file.read())
        conn.commit()
    finally:
        conn.close()


if __name__ == "__main__":
    init_db()
    print("Database initialized with WAL mode and NORMAL synchronous.")