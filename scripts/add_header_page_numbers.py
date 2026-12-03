"""
Add PAGE numbers at top-left of each section header.
Keeps existing chapter label on the top-right.
"""
from __future__ import annotations

import shutil
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Emu, Pt, RGBColor

SRC = Path(r"C:\Users\Home\fyp\docs\FYP_LGU_Smart_AI_Bus_OBE_FULL-finaldone (1).docx")
BACKUP = SRC.with_name(SRC.stem + "_backup_before_page_numbers.docx")

FALLBACK_LABELS = {
    1: "Chapter 1",
    2: "Chapter 2",
    3: "Chapter 3",
    4: "Chapter 4",
    5: "Chapter 5",
    6: "Chapter 6",
    7: "Chapter 7",
    8: "Chapter 8",
    9: "Chapter 9",
    10: "References",
}


def ensure_pPr(p_element) -> OxmlElement:
    pPr = p_element.find(qn("w:pPr"))
    if pPr is None:
        pPr = OxmlElement("w:pPr")
        p_element.insert(0, pPr)
    return pPr


def style_run_element(r_element) -> None:
    rPr = r_element.find(qn("w:rPr"))
    if rPr is None:
        rPr = OxmlElement("w:rPr")
        r_element.insert(0, rPr)

    def set_el(tag: str, attrs: dict[str, str] | None = None, text: str | None = None):
        # replace existing
        for old in rPr.findall(qn(tag)):
            rPr.remove(old)
        el = OxmlElement(tag)
        if attrs:
            for k, v in attrs.items():
                el.set(qn(k), v)
        if text is not None:
            el.text = text
        rPr.append(el)

    set_el("w:b")
    set_el("w:sz", {"w:val": "22"})  # 11pt
    set_el("w:szCs", {"w:val": "22"})
    set_el("w:color", {"w:val": "1F4E79"})
    set_el("w:rFonts", {"w:ascii": "Times New Roman", "w:hAnsi": "Times New Roman"})


def add_page_field(paragraph) -> None:
    """Insert a Word PAGE field (top-left page number)."""
    run = paragraph.add_run()
    style_run_element(run._r)
    r = run._r

    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")

    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = " PAGE "

    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")

    placeholder = OxmlElement("w:t")
    placeholder.text = "1"

    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")

    r.append(fld_begin)
    r.append(instr)
    r.append(fld_sep)
    r.append(placeholder)
    r.append(fld_end)


def set_header_with_page_and_chapter(header, chapter_label: str | None, usable_width_emu: int) -> None:
    header.is_linked_to_previous = False
    for p in list(header.paragraphs):
        p._element.getparent().remove(p._element)

    p = header.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.tab_stops.add_tab_stop(
        Emu(usable_width_emu),
        WD_TAB_ALIGNMENT.RIGHT,
        WD_TAB_LEADER.SPACES,
    )

    add_page_field(p)

    if chapter_label:
        tab_run = p.add_run("\t")
        style_run_element(tab_run._r)
        label_run = p.add_run(chapter_label)
        style_run_element(label_run._r)

    pPr = ensure_pPr(p._element)
    for old in pPr.findall(qn("w:pBdr")):
        pPr.remove(old)
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), "1F4E79")
    pBdr.append(bottom)
    pPr.append(pBdr)


def existing_chapter_label(header) -> str | None:
    joined = " ".join((p.text or "") for p in header.paragraphs)
    text = joined.replace("\t", " ").strip()
    if "References" in text:
        return "References"
    parts = text.split()
    for i, part in enumerate(parts):
        if part.lower() == "chapter" and i + 1 < len(parts):
            num = parts[i + 1].rstrip(":")
            if num.isdigit():
                return f"Chapter {num}"
    return None


def ensure_continuous_page_numbers(section, start_at: int | None = None) -> None:
    sectPr = section._sectPr
    pgNumType = sectPr.find(qn("w:pgNumType"))
    if pgNumType is None:
        pgNumType = OxmlElement("w:pgNumType")
        sectPr.append(pgNumType)
    if qn("w:start") in pgNumType.attrib:
        del pgNumType.attrib[qn("w:start")]
    if start_at is not None:
        pgNumType.set(qn("w:start"), str(start_at))


def main() -> None:
    if not SRC.exists():
        raise SystemExit(f"Missing: {SRC}")

    shutil.copy2(SRC, BACKUP)
    print(f"Backup: {BACKUP.name}")

    doc = Document(str(SRC))

    for i, section in enumerate(doc.sections):
        usable = int(section.page_width - section.left_margin - section.right_margin)
        label = None if i == 0 else (existing_chapter_label(section.header) or FALLBACK_LABELS.get(i))
        set_header_with_page_and_chapter(section.header, label, usable)
        if i == 0:
            ensure_continuous_page_numbers(section, start_at=1)
        else:
            ensure_continuous_page_numbers(section, start_at=None)
        print(f"Section {i}: left=PAGE, right={label or '(none)'}")

    doc.save(str(SRC))
    print(f"Updated: {SRC.name}")
    print("In Word: Ctrl+A then F9 to refresh page number fields if needed.")


if __name__ == "__main__":
    main()
