# -*- coding: utf-8 -*-
import io

BRIEF = r"E:\<workspace>\projects\jarvis-splash\docs\brief.md"
HAND  = r"E:\<workspace>\projects\jarvis-splash\docs\HANDOVER-20261119.md"

brief = io.open(BRIEF, encoding="utf-8").read().strip()
hand = io.open(HAND, encoding="utf-8").read()

marker = "## 二、完整提示词（docs/brief.md 全文）"
start = hand.index(marker)
end = hand.index("## 三、已经做完的")

block = (
    marker + "\n\n"
    "> 下面是 brief.md 的原文，一字未改。\n\n"
    + "\n".join("    " + ln if ln.strip() else "" for ln in brief.splitlines())
    + "\n\n---\n\n"
)

new = hand[:start] + block + hand[end:]
io.open(HAND, "w", encoding="utf-8").write(new)
print("inserted brief, total chars:", len(new))
