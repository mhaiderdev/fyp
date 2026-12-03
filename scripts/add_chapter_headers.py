"""
Add SkillLink-style chapter titles into Word section headers.
Only headers change — body content is untouched.
"""
from __future__ import annotations

import copy
import shutil
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

SRC = Path(r"C:\Users\Home\fyp\docs\FYP_LGU_Smart_AI_Bus_OBE_FULL-finaldone (1).docx")
BACKUP = SRC.with_name(SRC.stem + "_backup_before_headers.docx")


def is_chapter_heading(paragraph) -> bool:
    style = paragraph.style.name if paragraph.style is not None else ""
    text = (paragraph.text or "").strip()
    return style == "Heading 1" and text.lower().startswith("chapter ")


def is_references_heading(paragraph) -> bool:
    style = paragraph.style.name if paragraph.style is not None else ""
    text = (paragraph.text or "").strip()
    return style == "Heading 1" and text.lower() == "references"


def get_body_sectpr(doc: Document):
    for child in reversed(list(doc.element.body)):
        if child.tag == qn("w:sectPr"):
            return child
    raise RuntimeError("Document body has no sectPr")


def clone_sectpr_for_break(template_sectpr) -> OxmlElement:
    """New next-page section break properties based on existing page setup."""
    sectpr = copy.deepcopy(template_sectpr)

    # Remove header/footer references so new sections start clean.
    for tag in (
        "w:headerReference",
        "w:footerReference",
        "w:pgNumType",
        "w:titlePg",
    ):
        for el in sectpr.findall(qn(tag)):
            sectpr.remove(el)

    # Ensure next-page break type.
    type_el = sectpr.find(qn("w:type"))
    if type_el is None:
        type_el = OxmlElement("w:type")
        sectpr.insert(0, type_el)
    type_el.set(qn("w:val"), "nextPage")
    return sectpr


def ensure_pPr(p_element) -> OxmlElement:
    pPr = p_element.find(qn("w:pPr"))
    if pPr is None:
        pPr = OxmlElement("w:pPr")
        p_element.insert(0, pPr)
    return pPr


def insert_section_break_before(paragraph, template_sectpr) -> None:
    """
    End the previous section just before this paragraph so it starts a new section.
    """
    target = paragraph._element
    prev = target.getprevious()
    while prev is not None and prev.tag != qn("w:p"):
        prev = prev.getprevious()

    if prev is None:
        # Insert an empty paragraph before the heading to hold sectPr.
        empty = OxmlElement("w:p")
        target.addprevious(empty)
        prev = empty

    pPr = ensure_pPr(prev)
    # Remove any existing sectPr on this paragraph.
    for old in pPr.findall(qn("w:sectPr")):
        pPr.remove(old)
    pPr.append(clone_sectpr_for_break(template_sectpr))


def clear_header(header) -> None:
    header.is_linked_to_previous = False
    # Remove all paragraphs then leave one empty.
    for p in list(header.paragraphs):
        p._element.getparent().remove(p._element)
    header.add_paragraph("")


def set_header_text(header, text: str) -> None:
    header.is_linked_to_previous = False
    for p in list(header.paragraphs):
        p._element.getparent().remove(p._element)

    p = header.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run = p.add_run(text)
    run.bold = True
    run.font.size = Pt(11)
    run.font.color.rgb = RGBColor(0x1F, 0x4E, 0x79)
    run.font.name = "Times New Roman"

    # Subtle bottom border under header text (SkillLink-like separation).
    pPr = ensure_pPr(p._element)
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), "1F4E79")
    pBdr.append(bottom)
    pPr.append(pBdr)


def short_chapter_label(full_title: str) -> str:
    """
    SkillLink PDF shows 'Chapter 1' in the header.
    Keep 'Chapter N' from 'Chapter N: TITLE'.
    """
    text = full_title.strip()
    if ":" in text:
        return text.split(":", 1)[0].strip()
    return text


def main() -> None:
    if not SRC.exists():
        raise SystemExit(f"Missing file: {SRC}")

    shutil.copy2(SRC, BACKUP)
    print(f"Backup: {BACKUP.name}")

    doc = Document(str(SRC))
    template_sectpr = get_body_sectpr(doc)

    # Collect split points in document order (first occurrence only).
    splits: list[tuple[object, str]] = []
    for p in doc.paragraphs:
        text = (p.text or "").strip()
        if is_chapter_heading(p):
            splits.append((p, short_chapter_label(text)))
        elif is_references_heading(p):
            splits.append((p, "References"))

    if not splits:
        raise SystemExit("No Chapter/References Heading 1 found.")

    print("Section splits:")
    for _, label in splits:
        print(f"  - {label}")

    # Insert from last to first so earlier XML positions stay valid.
    for paragraph, _label in reversed(splits):
        insert_section_break_before(paragraph, template_sectpr)

    # Reload mapping: after breaks, sections align as:
    # [0]=front matter, [1]=first chapter, ...
    # python-docx Section objects refresh from XML on access.
    # Re-open to be safe.
    doc.save(str(SRC))
    doc = Document(str(SRC))

    labels = ["FRONT_MATTER", *[label for _, label in splits]]
    if len(doc.sections) != len(labels):
        print(
            f"Warning: expected {len(labels)} sections, found {len(doc.sections)}. "
            "Will map as many as possible."
        )

    for i, section in enumerate(doc.sections):
        section.different_first_page_header_footer = False
        if i == 0 or (i < len(labels) and labels[i] == "FRONT_MATTER"):
            clear_header(section.header)
            print(f"Section {i}: empty header (front matter)")
            continue
        label = labels[i] if i < len(labels) else f"Section {i}"
        set_header_text(section.header, label)
        print(f"Section {i}: header -> {label}")

    doc.save(str(SRC))
    print(f"Updated: {SRC.name}")
    print(f"Sections now: {len(Document(str(SRC)).sections)}")


if __name__ == "__main__":
    main()
