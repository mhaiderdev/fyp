from docx import Document
from pathlib import Path

path = Path(r"c:\Users\Home\OneDrive - Higher Education Commission\Documents\FYP Final Documentation (OBE Based) for Project.docx")
doc = Document(str(path))
print("paragraphs", len(doc.paragraphs))
print("tables", len(doc.tables))
print("=== ALL PARAS ===")
for i, p in enumerate(doc.paragraphs):
    style = p.style.name if p.style else ""
    text = (p.text or "").replace("\n", " / ")
    if text.strip() or "Heading" in style:
        print(f"{i}|{style}|{text[:250]}")
print("=== TABLES ===")
for ti, t in enumerate(doc.tables):
    print(f"\n--- TABLE {ti} rows={len(t.rows)} cols={len(t.columns)} ---")
    for ri, row in enumerate(t.rows):
        cells = [c.text.strip().replace("\n", " ")[:100] for c in row.cells]
        print(f"  r{ri}: {cells}")
