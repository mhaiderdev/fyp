from pathlib import Path
from pypdf import PdfReader

pdf = Path(
    r"C:\Users\Home\.cursor\projects\c-Users-Home-fyp\attachments"
    r"\b83ec767-3324-4c7a-9fd1-6bd036d0f379\Smart_Bus_AI_Report.pdf"
)
reader = PdfReader(str(pdf))
print("pages", len(reader.pages))
print("images_meta_check")
# dump text of all pages (truncated per page)
out = Path("scripts/srs_extract.txt")
parts = []
for i, page in enumerate(reader.pages):
    text = page.extract_text() or ""
    parts.append(f"\n===== PAGE {i+1} =====\n{text}")
out.write_text("\n".join(parts), encoding="utf-8")
print("wrote", out, "chars", sum(len(p) for p in parts))

# try extract images
img_dir = Path("docs/fyp-doc-assets/srs-diagrams")
img_dir.mkdir(parents=True, exist_ok=True)
count = 0
for i, page in enumerate(reader.pages):
    try:
        for j, img in enumerate(page.images):
            ext = Path(img.name).suffix or ".bin"
            dest = img_dir / f"page{i+1}_img{j+1}{ext}"
            dest.write_bytes(img.data)
            count += 1
            print("img", dest.name, len(img.data))
    except Exception as e:
        print("page", i + 1, "img err", e)
print("extracted_images", count)
