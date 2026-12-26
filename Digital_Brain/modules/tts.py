"""Optional online speech synthesis. Requires explicit opt-in on the server."""

import base64


async def synthesize(text):
    import edge_tts

    output = bytearray()
    async for part in edge_tts.Communicate(text, "zh-CN-XiaoxiaoNeural").stream():
        if part["type"] == "audio":
            output.extend(part["data"])
    return base64.b64encode(output).decode("ascii")
