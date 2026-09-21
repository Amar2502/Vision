from database import get_connection

conn = get_connection()

with open("database/schema.sql", "r") as file:
    conn.executescript(file.read())

conn.execute("PRAGMA journal_mode=WAL;")
conn.execute("PRAGMA synchronous=NORMAL;")

conn.commit()
conn.close()

print("Database initialized with WAL mode and NORMAL synchronous.")