"""SQLite persistence. Only the event loop uses the connection."""

import hashlib
import hmac
from pathlib import Path
import secrets
import sqlite3

from .recall import concepts

MAX_TURNS = 100
MAX_MEMORIES = 1000
ITERATIONS = 600_000


def memory_item(row):
    return dict(row, topics=sorted(concepts(row["content"])))


def derive(password: str, salt: bytes, rounds: int = ITERATIONS) -> bytes:
    """Call in a worker thread. Store the cost and salt per account."""
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, rounds)


def verify(password: str, row: dict | None) -> bool:
    # Do the same expensive operation for unknown accounts.
    salt = row["salt"] if row else secrets.token_bytes(16)
    derived = derive(password, salt, row["rounds"] if row else ITERATIONS)
    return hmac.compare_digest(derived, row["digest"] if row else b"\0" * 32)


class Database:
    def __init__(self, path: str):
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(path)
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript("""
            PRAGMA foreign_keys = ON;
            PRAGMA secure_delete = ON;
            CREATE TABLE IF NOT EXISTS accounts (
                id INTEGER PRIMARY KEY,
                username TEXT NOT NULL UNIQUE,
                salt BLOB NOT NULL, digest BLOB NOT NULL, rounds INTEGER NOT NULL,
                ai_name TEXT NOT NULL, ai_persona TEXT NOT NULL,
                mode TEXT NOT NULL DEFAULT 'offline',
                context_after INTEGER NOT NULL DEFAULT 0,
                mood TEXT NOT NULL DEFAULT 'neutral', score REAL NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS facts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                owner INTEGER NOT NULL REFERENCES accounts(id),
                content TEXT NOT NULL, source TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                UNIQUE(owner, content)
            );
            CREATE TABLE IF NOT EXISTS turns (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                owner INTEGER NOT NULL REFERENCES accounts(id),
                question TEXT, answer TEXT NOT NULL, mode TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            );
            CREATE INDEX IF NOT EXISTS owner_turns ON turns(owner,id);
            CREATE TABLE IF NOT EXISTS citations (
                turn INTEGER NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
                fact INTEGER NOT NULL REFERENCES facts(id) ON DELETE CASCADE,
                PRIMARY KEY(turn, fact)
            );
        """)

    def close(self):
        self.conn.close()

    def add_user(self, username, salt, digest, name, persona):
        try:
            with self.conn:
                return self.conn.execute(
                    """INSERT INTO accounts(username,salt,digest,rounds,ai_name,ai_persona)
                       VALUES (?,?,?,?,?,?)""",
                    (username, salt, digest, ITERATIONS, name, persona)
                ).lastrowid
        except sqlite3.IntegrityError:
            raise ValueError("用户名已被使用") from None

    def credentials(self, username):
        row = self.conn.execute(
            "SELECT id,salt,digest,rounds FROM accounts WHERE username=?", (username,)
        ).fetchone()
        return dict(row) if row else None

    def profile(self, uid):
        row = dict(self.conn.execute(
            "SELECT username,ai_name,ai_persona,mode,mood,score FROM accounts WHERE id=?",
            (uid,)
        ).fetchone())
        row["mood"] = {"label": row["mood"], "score": row.pop("score")}
        return row

    def update_profile(self, uid, name, persona, mode):
        with self.conn:
            self.conn.execute(
                "UPDATE accounts SET ai_name=?, ai_persona=?, mode=? WHERE id=?",
                (name, persona, mode, uid)
            )

    def memories(self, uid):
        rows = self.conn.execute(
            """SELECT id,content,source,created_at,updated_at FROM facts
               WHERE owner=? ORDER BY updated_at DESC,id DESC""", (uid,)
        )
        return [memory_item(row) for row in rows]

    def add_memory(self, uid, content, source="manual"):
        with self.conn:
            duplicate = self.conn.execute(
                "SELECT id FROM facts WHERE owner=? AND content=?", (uid, content)
            ).fetchone()
            if duplicate:
                return duplicate["id"]
            count = self.conn.execute(
                "SELECT count(*) FROM facts WHERE owner=?", (uid,)
            ).fetchone()[0]
            if count >= MAX_MEMORIES:
                raise ValueError("记忆已满，请先删除不再需要的记录")
            return self.conn.execute(
                "INSERT INTO facts(owner,content,source) VALUES (?,?,?)",
                (uid, content, source)
            ).lastrowid

    def change_memory(self, uid, mid, content=None):
        """Forget direct citations and their follow-ups as one transaction.

        Later replies may implicitly repeat earlier context. Keep unrelated
        history visible, but begin a fresh context for all subsequent replies.
        """
        with self.conn:
            fact = self.conn.execute(
                "SELECT content FROM facts WHERE owner=? AND id=?", (uid, mid)
            ).fetchone()
            if not fact:
                raise ValueError("找不到这条记忆")
            if fact["content"] == content:
                return
            self.conn.execute(
                """UPDATE accounts SET context_after=(
                   SELECT coalesce(max(id),0) FROM turns WHERE owner=?
                ) WHERE id=?""", (uid, uid)
            )
            self.conn.execute(
                """DELETE FROM turns WHERE owner=? AND (
                    id IN (SELECT turn FROM citations WHERE fact=?) OR
                    instr(question,?)>0 OR instr(answer,?)>0
                )""", (uid, mid, fact["content"], fact["content"])
            )
            if content is None:
                self.conn.execute("DELETE FROM facts WHERE owner=? AND id=?", (uid, mid))
            else:
                try:
                    self.conn.execute(
                        """UPDATE facts SET content=?,
                           updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
                           WHERE owner=? AND id=?""", (content, uid, mid)
                    )
                except sqlite3.IntegrityError:
                    raise ValueError("这条记忆已存在") from None

    def save_turn(self, uid, question, answer, mode, sources, mood):
        with self.conn:
            tid = self.conn.execute(
                "INSERT INTO turns(owner,question,answer,mode) VALUES (?,?,?,?)",
                (uid, question, answer, mode)
            ).lastrowid
            self.conn.executemany(
                """INSERT INTO citations(turn,fact)
                   SELECT ?,id FROM facts WHERE owner=? AND id=?""",
                [(tid, uid, m["id"]) for m in sources]
            )
            self.conn.execute(
                """DELETE FROM turns WHERE owner=? AND id IN (
                    SELECT id FROM turns WHERE owner=? ORDER BY id DESC LIMIT -1 OFFSET ?
                )""", (uid, uid, MAX_TURNS)
            )
            self.conn.execute(
                "UPDATE accounts SET mood=?,score=? WHERE id=?",
                (mood["label"], mood["score"], uid)
            )

    def history(self, uid, limit=MAX_TURNS, mode=None):
        rows = self.conn.execute(
            """SELECT * FROM turns WHERE owner=? AND (? IS NULL OR mode=?)
               AND (? IS NULL OR id > (SELECT context_after FROM accounts WHERE id=?))
               ORDER BY id DESC LIMIT ?""", (uid, mode, mode, mode, uid, limit)
        ).fetchall()
        links = self.conn.execute(
            """SELECT turn,id,content,source,created_at,updated_at
               FROM citations JOIN facts ON fact=id WHERE owner=?""", (uid,)
        )
        sources = {}
        for row in links:
            item = memory_item(row)
            sources.setdefault(item.pop("turn"), []).append(item)
        messages = []
        for row in reversed(rows):
            stamp = row["created_at"]
            if row["question"] is not None:
                messages.append(dict(role="user", content=row["question"], created_at=stamp,
                                     sources=[]))
            messages.append(dict(role="assistant", content=row["answer"], created_at=stamp,
                                 sources=sources.get(row["id"], []), mode=row["mode"],
                                 proactive=row["question"] is None))
        return messages

    def clear_history(self, uid):
        with self.conn:
            self.conn.execute("DELETE FROM turns WHERE owner=?", (uid,))
            self.conn.execute("UPDATE accounts SET mood='neutral',score=0 WHERE id=?", (uid,))
