"""Offline bilingual retrieval. No network, embeddings or background indexing."""

from collections import Counter
import math
import re
import unicodedata

# A small, inspectable vocabulary augments open-ended words and character pairs.
GROUPS = {
    "instrument": "乐器 吉他 钢琴 提琴 笛子 古筝 古琴 二胡 鼓手 贝斯 instrument guitar piano",
    "movie": "电影 影片 影院 影视 电视剧 动画片 纪录片 movie film",
    "book": "书籍 书名 小说 读书 阅读 文学 读物 漫画 看书 book novel",
    "coffee": "咖啡 美式 拿铁 摩卡 卡布奇诺 coffee latte espresso",
    "drink": "喝 饮品 饮料 咖啡 奶茶 可乐 气泡水 果汁 美式 拿铁 茶水 茶叶 牛奶 柠檬水 绿茶 红茶 冰茶 酸奶 矿泉水 咖啡因 饮用 drink coffee tea",
    "food": "吃 食物 美食 菜品 饭菜 水果 早餐 午餐 晚餐 火锅 面条 饺子 蛋糕 米饭 海鲜 辣椒 芒果 苹果 香蕉 food eat",
    "color": "颜色 色彩 色调 红色 橙色 黄色 绿色 蓝色 紫色 黑色 白色 粉色 青色 灰色 color colour",
    "birthday": "生日 生辰 出生日期 birthday",
    "pet": "宠物 猫咪 小猫 小狗 狗狗 猫 猫猫 养的 养了 柯基 金毛 宠物犬 宠物名 pet cat dog",
    "city": "城市 住在 居住 家住 定居 住哪 住的 老家 家乡 故乡 哪里人 city live hometown",
    "sport": "运动 锻炼 健身 羽毛球 游泳 跑步 骑行 篮球 足球 乒乓球 爬山 网球 sport exercise",
    "song": "歌曲 听歌 音乐 乐队 歌手 乐曲 的歌 唱歌 music song",
    "plan": "计划 打算 安排 日程 待办 要做 目标 约好 提醒 任务 约定 plan schedule",
    "study": "考试 备考 复习 学习 考研 课程 作业 课题 exam study",
    "job": "职业 工作 岗位 专业 职位 工种 job career",
    "allergy": "过敏 忌口 不能吃 不可以吃 allergy allergic",
    "name": "我叫 我的名字 我的姓名 我的昵称 称呼我 叫我 我叫什么 我是谁 怎么称呼 name",
    "like": "喜欢 最爱 爱好 偏好 钟爱 最爱的 最常 爱喝 爱吃 最想 喜好 感兴趣 热爱 like love favorite favourite",
    "dislike": "不喜欢 不爱 不喝 讨厌 厌恶 不吃 dislike hate",
}
PATTERNS = {key: re.compile("|".join(
    rf"\b{word}\b" if word.isascii() else word for word in group.split()
)) for key, group in GROUPS.items()}
FILLER = re.compile(
    r"请问|请你|请帮我|还记不记得|还记得|记得|记住|告诉我|关于|是什么|什么|怎么|哪[个种些里天]|"
    r"有没有|吗|呢|啊|之前|以前|上次|最近|一下|到底|可以|有没有|哪些|我说过|帮我|我的|我最|"
    r"\b(?:i|me|my|is|the|what|do|did|a|to|and|it|you|remember|of|was)\b"
)
FOLLOW_UP = re.compile(r"^(那|还|所以|然后|刚才|再说|这个|它|他|她|这[件个]|还有|上一个|那件|之前说|继续|为什么|能再|是吗|再讲|再来|what about|and\b)", re.I)
REFERENCE = re.compile(r"^(?:那|所以|然后|关于|我)?(?:它|他|她|这件|这个|那件|刚才|上一个|上次说|之前说|再说|继续|再讲|为什么|能再|是吗|再来|还有呢)")


def normalize(text):
    return unicodedata.normalize("NFKC", text).casefold()


def concepts(text):
    value = normalize(text)
    tags = {name for name, pattern in PATTERNS.items() if pattern.search(value)}
    if "dislike" in tags:
        tags.discard("like")
    if "pet" in tags:
        tags.discard("name")
    return tags


def features(text):
    value = normalize(text)
    words = set()
    for token in re.findall(r"[\u3400-\u9fff]+|[a-z0-9]+", FILLER.sub(" ", value)):
        if token.isascii():
            words.add(token)
        elif len(token) > 1:
            words.update(token[i:i+2] for i in range(len(token)-1))
    return words, concepts(text)


def rank(query, facts, history=(), limit=3):
    """IDF-weighted lexical overlap plus topic matches. Never pad with recent rows."""
    if not facts:
        return []
    query = query.strip()
    terms, topics = features(query)
    specific = topics - {"like", "dislike"}
    entries = [(m, *features(m["content"])) for m in facts]
    counts = Counter(term for _, words, _ in entries for term in terms & words)
    ranked = []
    for memory, words, tags in entries:
        shared = words & terms
        common_topics = topics & tags
        if (specific and not specific.intersection(tags)) or ("coffee" in specific and "coffee" not in tags):
            # Generic words like “喜欢” shouldn't retrieve unrelated preferences.
            continue
        if not shared and not common_topics:
            continue
        spelling = sum(1 + math.log((1 + len(entries)) / (1 + counts[w])) for w in shared)
        score = spelling + 5 * len(specific & tags) + 1.5 * len(common_topics)
        if "dislike" in topics and "like" in tags or "like" in topics and "dislike" in tags:
            score *= 0.1
        if len(query) >= 2 and normalize(query) in normalize(memory["content"]):
            score += 20
        ranked.append((score, memory))
    ranked.sort(key=lambda pair: -pair[0])
    if ranked and ranked[0][0] >= 1:
        return [item for score, item in ranked if score >= ranked[0][0] * 0.5][:limit]
    if history and (FOLLOW_UP.search(query) or REFERENCE.search(query)):
        previous = next((m for m in reversed(history) if m["role"] == "assistant"), {})
        ids = {m["id"] for m in previous.get("sources", [])}
        return [m for m in facts if m["id"] in ids][:limit]
    return []


def nudge_source(facts, history):
    """Pick an unmentioned plan or a recent fact. Avoid repeating the last greeting."""
    used = {fact["id"] for turn in history if turn.get("proactive") for fact in turn["sources"]}
    fresh = [item for item in facts if item["id"] not in used]
    plans = [item for item in fresh if "plan" in item["topics"]]
    return (plans or fresh)[:1]


# Explicit commands only. Questions about what is remembered never create facts.
COMMAND = re.compile(
    r"^(?:请你?|麻烦你?|能不能)?(?:帮我|替我)?"
    r"(?P<verb>记住|记一下|记下来|记下|记得保存|记在心里|保存记忆|更正|纠正|更新记忆|修改记忆|忘掉|忘记|删除记忆|remember\b|forget\b|correct\b)"
    r"[\s：:，,]*(?P<body>.+)", re.I
)


def parse_command(text):
    match = COMMAND.match(text)
    if not match:
        return None, ""
    verb = match["verb"].lower()
    body = match["body"].strip().rstrip("。！!")
    if not body or body.startswith(("了吗", "了没", "了什么", "什么", "哪些")):
        return None, ""
    if verb in ("忘记", "忘掉", "删除记忆", "forget"):
        return "forget", body
    if verb in ("更正", "纠正", "更新记忆", "修改记忆", "correct"):
        return "correct", body
    return "remember", body


def unique_target(body, facts):
    """Changing data requires an exact match, unique substring or unique topic."""
    target = normalize(body)
    exact = [m for m in facts if target == normalize(m["content"])]
    if exact:
        return exact[0]
    partial = [m for m in facts if target in normalize(m["content"])]
    if len(partial) == 1:
        return partial[0]
    topics = concepts(body) - {"like", "dislike"}
    if not partial and topics:
        matches = [m for m in facts if topics.issubset(concepts(m["content"]))]
        if len(matches) == 1:
            return matches[0]
    return None
