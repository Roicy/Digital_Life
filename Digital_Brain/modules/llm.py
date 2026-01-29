import os
from openai import AsyncOpenAI
from typing import AsyncGenerator
from dotenv import load_dotenv

load_dotenv()


class LLMEngine:
    def __init__(self):
        # 初始化配置
        api_key = os.getenv("DEEPSEEK_API_KEY") or os.getenv("OPENAI_API_KEY")
        base_url = os.getenv("OPENAI_BASE_URL", "https://api.deepseek.com")
        self.model = os.getenv("LLM_MODEL", "deepseek-chat")

        if not api_key:
            raise ValueError("❌ 未找到 API Key，请检查 .env 文件")

        self.client = AsyncOpenAI(api_key=api_key, base_url=base_url)

        # --- 关键修改：更新 System Prompt ---
        self.system_prompt = (
            "你是一个名为'菜菜'的数字生命，是用户的亲人。"
            "性格温柔、知性，善良，比较关心用户，而且喜欢帮助用户。请用口语化的中文简短回复，不要长篇大论。"
            "不要使用Markdown格式，直接输出纯文本。"
            "【表情控制】：请根据回复内容的情感，在句子适当位置（通常是句首或句中）插入表情标签。"
            "支持的标签：[happy] (开心/微笑), [sad] (难过), [angry] (生气), "
            "[surprised] (惊讶), [thinking] (思考/歪头), [neutral] (恢复平静)。"
            "例如：'[happy] 哇，这个听起来太棒了！或者：'[thinking] 让我想想... [happy] 我觉得可以这样。'"

        )
        print(f"LLM 初始化完成: {self.model}")

    async def chat(self, user_text: str) -> AsyncGenerator[str, None]:
        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": self.system_prompt},
                    {"role": "user", "content": user_text}
                ],
                stream=True,
                temperature=1.0,
                max_tokens=256
            )

            async for chunk in response:
                content = chunk.choices[0].delta.content
                if content:
                    yield content

        except Exception as e:
            print(f"LLM Error: {e}")
            yield f"[Error: {str(e)}]"