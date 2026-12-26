"""Deterministic retrieval sanity check: python -m Digital_Brain.evaluate."""

from .modules.recall import rank

CASES = [
    ("我喜欢喝冰美式", "我通常选择哪种饮品？"),
    ("喜欢的颜色是墨绿色", "我最爱的色彩是什么？"),
    ("生日在八月初", "我的生辰是哪天？"),
    ("我养了一只猫叫豆包", "宠物叫什么？"),
    ("我住在杭州", "我在哪个城市？"),
    ("我习惯周末打羽毛球", "你记得我做什么运动吗？"),
    ("对花生过敏", "我有什么忌口？"),
    ("我叫星河", "怎么称呼我？"),
    ("我最爱吃火锅", "最喜欢哪种美食？"),
    ("下周我要复习高数", "学习安排是什么？"),
    ("Pearl is my favorite song", "Which music do I like?"),
    ("论文的主题是海浪观测", "我的论文主题是什么？"),
]


def evaluate():
    facts = [dict(id=i, content=fact) for i, (fact, _) in enumerate(CASES, 1)]
    for i in range(1, 41):
        facts.insert(0, dict(id=100 + i, content=f"第 {i} 份备忘：整理抽屉里的旧文件"))
    result = []
    for i, (_, question) in enumerate(CASES, 1):
        hits = [m["id"] for m in rank(question, facts)]
        result.append((question, hits.index(i) + 1 if i in hits else None))
    return result


if __name__ == "__main__":
    rows = evaluate()
    for question, position in rows:
        print(f"{position or '-'}  {question}")
    print(f"Top-1: {sum(pos == 1 for _, pos in rows)}/{len(rows)}")
    print(f"Top-3: {sum(pos is not None for _, pos in rows)}/{len(rows)}")
