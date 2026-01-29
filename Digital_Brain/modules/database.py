import sqlite3
import hashlib

DB_PATH = "digital_life.db"


class Database:
    def __init__(self):
        self._init_db()

    def _init_db(self):
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()

        # 1. 用户表
        cursor.execute('''
                    CREATE TABLE IF NOT EXISTS users (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        username TEXT UNIQUE NOT NULL,
                        password_hash TEXT NOT NULL,
                        ai_name TEXT DEFAULT '菜菜',
                        ai_persona TEXT DEFAULT '你是一个温柔的AI助手,是用户的亲人，性格温柔、知性，善良，比较关心用户，而且喜欢帮助用户。请用口语化的中文简短回复，不要长篇大论。不要使用Markdown格式，直接输出纯文本。'
                    )''')

        # 2. 记忆表 (新增)
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS memories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        ''')

        conn.commit()
        conn.close()

    def _hash_password(self, password):
        return hashlib.sha256(password.encode()).hexdigest()

    # --- 用户相关 ---
    def register_user(self, username, password, ai_name, ai_persona):
        try:
            conn = sqlite3.connect(DB_PATH)
            cursor = conn.cursor()
            pwd_hash = self._hash_password(password)
            cursor.execute('INSERT INTO users (username, password_hash, ai_name, ai_persona) VALUES (?, ?, ?, ?)',
                           (username, pwd_hash, ai_name, ai_persona))
            conn.commit()
            return True, "注册成功"
        except sqlite3.IntegrityError:
            return False, "用户名已存在"
        except Exception as e:
            return False, str(e)
        finally:
            conn.close()

    def login_user(self, username, password):
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        pwd_hash = self._hash_password(password)
        cursor.execute('SELECT id, ai_name, ai_persona FROM users WHERE username = ? AND password_hash = ?',
                       (username, pwd_hash))
        user = cursor.fetchone()
        conn.close()

        if user:
            return {"id": user[0], "ai_name": user[1], "ai_persona": user[2]}
        return None

    def update_profile(self, user_id, ai_name, ai_persona):
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute('UPDATE users SET ai_name = ?, ai_persona = ? WHERE id = ?',
                       (ai_name, ai_persona, user_id))
        conn.commit()
        conn.close()
        return True

    # --- 记忆相关 ---
    def add_memory(self, user_id, content):
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute('INSERT INTO memories (user_id, content) VALUES (?, ?)', (user_id, content))
        conn.commit()
        conn.close()
        return True

    def get_memories(self, user_id):
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        # 获取最近的 20 条记忆 (防止 token 爆炸)
        cursor.execute('SELECT id, content FROM memories WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
                       (user_id,))
        rows = cursor.fetchall()
        conn.close()
        return [{"id": r[0], "content": r[1]} for r in rows]

    def delete_memory(self, memory_id, user_id):
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute('DELETE FROM memories WHERE id = ? AND user_id = ?', (memory_id, user_id))
        conn.commit()
        conn.close()