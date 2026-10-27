from pathlib import Path
from pypdf import PdfReader

pdf = Path(
    r"C:\Users\Home\.cursor\projects\c-Users-Home-fyp\attachments"
    r"\b83ec767-3324-4c7a-9fd1-6bd036d0f379\SkillLink_FYP_Documentation_final-external.pdf"
)
reader = PdfReader(str(pdf))
print("pages", len(reader.pages))
# Print first ~12 pages text (structure only)
for i in range(min(15, len(reader.pages))):
    text = reader.pages[i].extract_text() or ""
    print(f"\n===== PAGE {i+1} =====")
    print(text[:2500])
