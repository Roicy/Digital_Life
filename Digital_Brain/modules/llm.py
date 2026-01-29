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
        print(f"🧠 LLM 初始化完成: {self.model}")

    # --- 修改点：增加 system_prompt 参数 ---
    async def chat(self, user_text: str, system_prompt: str) -> AsyncGenerator[str, None]:
        # 组装完整的 System Prompt (包含用户设定 + 表情控制指令)
        full_system_prompt = (
            f"{system_prompt}\n"
            "【表情控制规范】：请根据回复内容，在句首或句中插入表情标签，例如 [happy], [sad], [thinking], [surprised], [angry]。"
            "回复请口语化、简短自然。"
        )

        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": full_system_prompt},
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
            print(f"❌ LLM Error: {e}")
            yield f"[Error: {str(e)}]"