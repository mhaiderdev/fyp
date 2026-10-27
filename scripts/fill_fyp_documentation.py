"""
Fill LGU OBE FYP documentation template with verified project data only.
Unknown personal fields are left as explicit [TO FILL] placeholders.
"""
from __future__ import annotations

import shutil
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

TEMPLATE = Path(
    r"c:\Users\Home\OneDrive - Higher Education Commission\Documents"
    r"\FYP Final Documentation (OBE Based) for Project.docx"
)
OUT_DIR = Path(r"c:\Users\Home\fyp\docs")
OUT_FILE = OUT_DIR / "FYP_Final_Documentation_LGU_Smart_AI_Bus_FILLED.docx"
OUT_DOCS = Path(
    r"c:\Users\Home\OneDrive - Higher Education Commission\Documents"
) / "FYP_Final_Documentation_LGU_Smart_AI_Bus_FILLED.docx"
ASSETS = OUT_DIR / "fyp-doc-assets"

PROJECT_TITLE = "LGU Smart AI Bus Monitoring and Management System"
SHORT_TITLE = "LGU Smart AI Bus"
REPO = "https://github.com/mhaiderdev/fyp.git"
UNI = "Lahore Garrison University"
DEPT = "Department of Computer Science"
SESSION = "2023-2026"

# Running counters so caption placeholders show correct numbers before Word F9 update.
TABLE_COUNT = 0
FIGURE_COUNT = 0


def set_run_font(run, size=11, bold=False, italic=False, color=None):
    run.font.name = "Times New Roman"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    if color is not None:
        run.font.color.rgb = color


def clear_paragraph(p):
    p.clear()


def write_para(p, text, *, size=11, bold=False, italic=False, align=None, color=None):
    clear_paragraph(p)
    run = p.add_run(text)
    set_run_font(run, size=size, bold=bold, italic=italic, color=color)
    if align is not None:
        p.alignment = align
    return p


def add_para(
    doc,
    text,
    *,
    style=None,
    size=11,
    bold=False,
    italic=False,
    align=None,
    space_after=8,
    color=None,
):
    p = doc.add_paragraph(style=style) if style else doc.add_paragraph()
    run = p.add_run(text)
    set_run_font(run, size=size, bold=bold, italic=italic, color=color)
    if align is not None:
        p.alignment = align
    p.paragraph_format.space_after = Pt(space_after)
    return p


def add_heading_styled(doc, text, level=1):
    h = doc.add_heading(text, level=level)
    for run in h.runs:
        set_run_font(run, size=14 if level == 1 else 12, bold=True)
    return h


def _add_seq_field(paragraph, seq_name: str, placeholder: str = "1"):
    """Insert a Word SEQ field so captions work with List of Tables/Figures."""
    run = paragraph.add_run()
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    run._r.append(fld_begin)

    run2 = paragraph.add_run()
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = f" SEQ {seq_name} \\* ARABIC "
    run2._r.append(instr)

    run3 = paragraph.add_run()
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    run3._r.append(fld_sep)

    run4 = paragraph.add_run(placeholder)
    set_run_font(run4, size=10, italic=True)

    run5 = paragraph.add_run()
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run5._r.append(fld_end)


# Store caption titles for static List of Tables / List of Figures pages.
TABLE_CAPTIONS: list[str] = []
FIGURE_CAPTIONS: list[str] = []


def add_caption(doc, label: str, title: str, *, above=True, align=WD_ALIGN_PARAGRAPH.CENTER):
    """
    Insert a fully visible caption as plain text (no Word fields required).
    Example: 'Table 1: Functional requirements…'
    """
    global TABLE_COUNT, FIGURE_COUNT
    if label == "Table":
        TABLE_COUNT += 1
        number = TABLE_COUNT
        TABLE_CAPTIONS.append(f"Table {number}: {title}")
        full = TABLE_CAPTIONS[-1]
    else:
        FIGURE_COUNT += 1
        number = FIGURE_COUNT
        FIGURE_CAPTIONS.append(f"Figure {number}: {title}")
        full = FIGURE_CAPTIONS[-1]

    # Use Normal (not Caption style) so text is always visible in Word.
    p = doc.add_paragraph()
    p.alignment = align
    p.paragraph_format.space_before = Pt(8 if above else 4)
    p.paragraph_format.space_after = Pt(6 if above else 12)

    run = p.add_run(full)
    set_run_font(run, size=11, italic=True, bold=True, color=RGBColor(0x00, 0x00, 0x00))
    return p


def add_static_caption_list(doc, items: list[str], empty_note: str):
    """Write a ready-to-read list (no Update Field needed)."""
    if not items:
        add_para(doc, empty_note, italic=True, space_after=8)
        return
    for item in items:
        add_para(doc, item, size=11, space_after=4)


def add_table(doc, headers, rows, caption: str | None = None, col_widths=None):
    if caption:
        add_caption(doc, "Table", caption, above=True, align=WD_ALIGN_PARAGRAPH.LEFT)

    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = "Table Grid"
    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = ""
        run = cell.paragraphs[0].add_run(h)
        set_run_font(run, size=10, bold=True)
    for r_i, row in enumerate(rows):
        for c_i, val in enumerate(row):
            cell = table.rows[r_i + 1].cells[c_i]
            cell.text = ""
            run = cell.paragraphs[0].add_run(str(val))
            set_run_font(run, size=10)
    if col_widths:
        for row in table.rows:
            for idx, w in enumerate(col_widths):
                row.cells[idx].width = Inches(w)
    doc.add_paragraph()
    return table


def add_image_if_exists(doc, path: Path, caption: str, width=6.0):
    """caption should be the descriptive title only (without 'Figure N:')."""
    if not path.exists():
        add_para(
            doc,
            f"[Figure placeholder — file not found: {path.name}]",
            italic=True,
            color=RGBColor(0x99, 0x00, 0x00),
        )
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run()
    run.add_picture(str(path), width=Inches(width))
    # Strip a leading 'Figure x.y: ' if caller still passes full text
    title = caption
    lower = caption.lower()
    if lower.startswith("figure"):
        parts = caption.split(":", 1)
        if len(parts) == 2:
            title = parts[1].strip()
    add_caption(doc, "Figure", title, above=False, align=WD_ALIGN_PARAGRAPH.CENTER)


def replace_if_contains(paragraphs, needle: str, new_text: str, **kwargs):
    for p in paragraphs:
        if needle in (p.text or ""):
            write_para(p, new_text, **kwargs)
            return True
    return False


def build_document() -> Document:
    """Build filled document from template structure + verified project content."""
    # Start from a clean document modeled on the template chapters,
    # preserving an editable .docx with the same chapter outline.
    doc = Document()

    # Normalize default style
    style = doc.styles["Normal"]
    style.font.name = "Times New Roman"
    style.font.size = Pt(11)

    # ========== TITLE PAGES ==========
    add_para(doc, PROJECT_TITLE, size=18, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=18)
    add_para(
        doc,
        "[TO FILL: Student Name (Program-Roll#-Section)]\n"
        "[TO FILL: Student Name (Program-Roll#-Section)]\n"
        "[TO FILL: add/remove lines for actual group members]",
        align=WD_ALIGN_PARAGRAPH.CENTER,
        italic=True,
        color=RGBColor(0xB4, 0x53, 0x09),
        space_after=12,
    )
    add_para(doc, f"Session  {SESSION}", align=WD_ALIGN_PARAGRAPH.CENTER, space_after=12)
    add_para(doc, "Supervised by", align=WD_ALIGN_PARAGRAPH.CENTER, space_after=6)
    add_para(
        doc,
        "[TO FILL: Supervisor Name, Designation]",
        align=WD_ALIGN_PARAGRAPH.CENTER,
        italic=True,
        color=RGBColor(0xB4, 0x53, 0x09),
        space_after=18,
    )
    add_para(doc, DEPT, align=WD_ALIGN_PARAGRAPH.CENTER, bold=True, space_after=4)
    add_para(doc, UNI, align=WD_ALIGN_PARAGRAPH.CENTER, bold=True, space_after=4)
    add_para(doc, "Lahore", align=WD_ALIGN_PARAGRAPH.CENTER, space_after=24)

    add_para(doc, PROJECT_TITLE, size=14, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=12)
    add_para(
        doc,
        "A project submitted to the\n"
        f"{DEPT}\n"
        "In Partial Fulfillment of the Requirements for the\n"
        "Bachelor’s Degree in Computer Science",
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_after=12,
    )
    add_para(
        doc,
        "By\n[TO FILL: Student Names]",
        align=WD_ALIGN_PARAGRAPH.CENTER,
        italic=True,
        color=RGBColor(0xB4, 0x53, 0x09),
        space_after=18,
    )
    add_para(
        doc,
        "Internal Supervisor: [TO FILL: Teacher Name]  _______________\n"
        "External Examiner: [TO FILL]  _______________\n"
        "Chairperson: Dr. Erum Mehmood (as printed on university template)  _______________",
        space_after=18,
    )

    # COPYRIGHT / DECLARATION with placeholders
    add_heading_styled(doc, "COPYRIGHTS", 1)
    add_para(
        doc,
        f'This is to certify that the project titled “{PROJECT_TITLE}” is the genuine work carried out by '
        f"[TO FILL: Student Names], student(s) of BSCS of {DEPT}, {UNI}, Lahore during the academic session "
        f"{SESSION}, in partial fulfilment of the requirements for the award of the degree of Bachelor of Science "
        f"in Computer Science. Repository used for implementation: {REPO}.",
        space_after=12,
    )
    add_para(doc, "[TO FILL: Student Name] ____________", space_after=6)
    add_para(doc, "[TO FILL: Student Name] ____________", space_after=18)

    add_heading_styled(doc, "DECLARATION", 1)
    add_para(
        doc,
        f'This is to declare that the project entitled “{PROJECT_TITLE}” is an original work done by the undersigned, '
        f"in partial fulfilment of the requirements for the degree “Bachelor of Science in Computer Science” at "
        f"{DEPT}, {UNI}. All analysis, design and system development described herein have been accomplished by the "
        f"undersigned for this FYP. This project documentation describes the implemented monorepo system "
        f"(React + Express + MongoDB + FastAPI) available at {REPO}.",
        space_after=10,
    )
    add_para(doc, "Group Members", bold=True, space_after=4)
    add_para(doc, "[TO FILL: Student Name] ________________", space_after=2)
    add_para(doc, "[TO FILL: Student Name] ________________", space_after=2)
    add_para(doc, "[TO FILL: Student Name] ________________", space_after=2)
    add_para(doc, "[TO FILL: Student Name] ________________", space_after=8)
    add_para(doc, "Supervisor: [TO FILL: Supervisor Name] ________________", space_after=4)
    add_para(doc, "Date: [TO FILL: DD/MM/YYYY]", space_after=18)

    add_heading_styled(doc, "DEDICATION", 1)
    add_para(
        doc,
        "[TO FILL: Optional personal dedication. Left blank intentionally — no personal dedication text was provided.]",
        italic=True,
        color=RGBColor(0xB4, 0x53, 0x09),
        space_after=18,
    )

    add_heading_styled(doc, "ACKNOWLEDGEMENTS", 1)
    add_para(
        doc,
        f"We acknowledge {UNI} and the {DEPT} for providing the academic framework for this Final Year Project. "
        f"We thank our supervisor [TO FILL: Supervisor Name] for guidance. Technical implementation uses open-source "
        f"components including React, Vite, Express, MongoDB/Mongoose, Socket.IO, FastAPI, scikit-learn, Leaflet/"
        f"OpenStreetMap, and related libraries as declared in the project package manifests. Chairperson name on the "
        f"university template (Dr. Erum Mehmood) is retained from the official documentation format.",
        space_after=18,
    )

    add_heading_styled(doc, "Table of Contents", 1)
    add_para(
        doc,
        "Update this field in Microsoft Word: References → Table of Contents (after applying Heading styles).",
        italic=True,
        space_after=12,
    )
    # Placeholder headings — filled after body is built (see finalize_lists).
    add_heading_styled(doc, "List of Tables", 1)
    lot_marker = add_para(
        doc,
        "[LIST_OF_TABLES_PLACEHOLDER]",
        italic=True,
        space_after=8,
    )
    add_heading_styled(doc, "List of Figures", 1)
    lof_marker = add_para(
        doc,
        "[LIST_OF_FIGURES_PLACEHOLDER]",
        italic=True,
        space_after=8,
    )

    add_heading_styled(doc, "List of Abbreviation", 1)
    add_table(
        doc,
        ["Abbreviation", "Full form"],
        [
            ["API", "Application Programming Interface"],
            ["CSRF", "Cross-Site Request Forgery"],
            ["CSV", "Comma-Separated Values"],
            ["ETA", "Estimated Time of Arrival"],
            ["FAQ", "Frequently Asked Questions"],
            ["GPS", "Global Positioning System"],
            ["HTTP", "Hypertext Transfer Protocol"],
            ["HTTPS", "Hypertext Transfer Protocol Secure"],
            ["JWT", "JSON Web Token"],
            ["KPI", "Key Performance Indicator"],
            ["LGU", "Lahore Garrison University"],
            ["ML", "Machine Learning"],
            ["QR", "Quick Response (code)"],
            ["RBAC", "Role-Based Access Control"],
            ["REST", "Representational State Transfer"],
            ["SRS", "Software Requirement Specification"],
            ["UI", "User Interface"],
        ],
        caption="List of abbreviations used in this document",
    )

    # ========== ABSTRACT ==========
    add_heading_styled(doc, "ABSTRACT", 1)
    add_para(
        doc,
        f"{SHORT_TITLE} is a university transport monitoring and management system developed as an FYP for {UNI}. "
        f"The problem addressed is fragmented campus transport operations—manual schedules, limited live visibility "
        f"of buses, weak boarding verification, and lack of role-based tools for administrators, managers, drivers, "
        f"and students/staff.",
        space_after=8,
    )
    add_para(
        doc,
        "The proposed solution is a monorepo full-stack system: a React (Vite/TypeScript) web client, an Express/"
        "MongoDB API that remains the source of truth for permissions and business rules, Socket.IO for live updates, "
        "and a FastAPI ML service for ETA prediction (scikit-learn when available, with documented heuristic/"
        "fallback otherwise). Implemented capabilities include RBAC authentication (HttpOnly cookies + CSRF), "
        "bus/route/driver/trip provisioning, live browser GPS tracking with stale-location and route-deviation "
        "handling, analytics KPIs, fee records with eligibility checks, QR/token boarding verification with capacity "
        "enforcement, in-app notifications, and an FAQ/live-retrieval assistant (external LLM RAG is not configured).",
        space_after=8,
    )
    add_para(
        doc,
        f"Scope is a working end-to-end web application runnable locally (frontend :5173, API :4000, ML :8000, "
        f"MongoDB :27017). Demo seed data uses synthetic Lahore-area campus coordinates and is not official LGU GIS. "
        f"Honest limitations documented in the repository include optional Google Maps key dependency, manual fee "
        f"management without an online payment gateway, and synthetic ETA training data until real LGU datasets are "
        f"supplied. Source repository: {REPO}.",
        space_after=18,
    )

    # ========== CHAPTER 1 ==========
    add_heading_styled(doc, "Chapter 1", 1)
    add_heading_styled(doc, "INTRODUCTION", 2)
    add_para(
        doc,
        f"University transport at {UNI} involves coordinating buses, drivers, routes, passengers, and schedules. "
        f"Without a unified digital system, stakeholders lack a shared operational picture: managers struggle to "
        f"monitor active trips; drivers need a simple way to publish location while on duty; students need fee/"
        f"boarding status and live tracking; administrators need authoritative user and settings control.",
        space_after=8,
    )
    add_para(
        doc,
        f"This project, {PROJECT_TITLE}, delivers a role-based web application covering provisioning, scheduling, "
        f"live GPS tracking, ETA estimates, analytics, fees, boarding verification, notifications, and a "
        f"transport FAQ assistant. The system is structured so the Express backend enforces security and business "
        f"rules; the UI never acts as the authority for permissions.",
        space_after=8,
    )
    add_para(doc, "Aims of the project (as implemented):", bold=True, space_after=4)
    for item in [
        "Provide authenticated role-based access for SYSTEM_ADMIN, TRANSPORT_MANAGER, DRIVER, and STUDENT_STAFF.",
        "Enable transport managers/admins to manage buses, routes/stops, drivers, trips, fees, users, deviations, and analytics.",
        "Enable drivers to start assigned trips, stream browser geolocation, and verify boarding tokens.",
        "Enable students/staff to view live trips, fee status, and generate boarding tokens/QR for verification.",
        "Provide ETA via a dedicated ML service with transparent model vs fallback labeling.",
        "Keep unavailable integrations honest (e.g., missing Maps key, no payment gateway, no external LLM).",
    ]:
        add_para(doc, f"• {item}", space_after=2)
    add_para(
        doc,
        "Document structure follows the university OBE template: literature/problem context, SRS, methodology, "
        "architecture/design, implementation/testing, results, conclusion, and references.",
        space_after=18,
    )

    # ========== CHAPTER 2 ==========
    add_heading_styled(doc, "Chapter 2", 1)
    add_heading_styled(doc, "LITERATURE REVIEW", 2)
    add_para(
        doc,
        "This chapter summarizes technical approaches relevant to the implemented system. Only approaches that "
        "directly inform the stack and design choices of this repository are discussed; fabricated academic "
        "comparisons or invented paper results are avoided.",
        space_after=8,
    )
    add_para(doc, "2.1 Web application architecture", bold=True, space_after=4)
    add_para(
        doc,
        "Modern campus systems commonly separate a single-page application from a REST API and a database. This "
        "project follows that pattern with React + Vite on the client and Express + MongoDB on the server, matching "
        "the repository layout (`client/`, `server/`, `ml-service/`).",
        space_after=8,
    )
    add_para(doc, "2.2 Real-time location updates", bold=True, space_after=4)
    add_para(
        doc,
        "Browser Geolocation API provides latitude/longitude from the driver’s device. Socket.IO is used for "
        "near-real-time fan-out of location updates to authorized clients. The implementation also marks locations "
        "stale after a configurable threshold (demo UI text references 90 seconds) when updates stop.",
        space_after=8,
    )
    add_para(doc, "2.3 Role-based access control and session security", bold=True, space_after=4)
    add_para(
        doc,
        "RBAC maps roles to permissions enforced in server middleware. Sessions use HttpOnly JWT cookies with a "
        "CSRF cookie/header pair for mutating requests, avoiding long-lived tokens in `localStorage` (documented in "
        "`docs/api-documentation.md` and `docs/business-rules.md`).",
        space_after=8,
    )
    add_para(doc, "2.4 ETA estimation", bold=True, space_after=4)
    add_para(
        doc,
        "ETA is provided by a FastAPI service using scikit-learn model artifacts when trained, with Express-side "
        "fallback/heuristic behavior when ML is unavailable. Repository audit notes state ETA training currently "
        "uses synthetic development data until real LGU datasets are supplied.",
        space_after=8,
    )
    add_para(doc, "2.5 Boarding verification", bold=True, space_after=4)
    add_para(
        doc,
        "Short-lived boarding tokens (hashed at rest) and QR presentation support passenger verification without "
        "embedding fee amounts in the QR payload. Server checks eligibility, trip state, duplicates, and bus capacity.",
        space_after=18,
    )

    # ========== CHAPTER 3 ==========
    add_heading_styled(doc, "Chapter 3", 1)
    add_heading_styled(doc, "PROBLEM DEFINITION", 2)
    add_para(doc, "3.1 Problem statement", bold=True, space_after=4)
    add_para(
        doc,
        f"{UNI} transport operations require coordinated management of fleet, drivers, routes, trips, passenger "
        f"eligibility, and live situational awareness. Without an integrated system, live bus position, boarding "
        f"control, fee status, and managerial analytics remain disconnected or manual.",
        space_after=8,
    )
    add_para(doc, "3.2 Stakeholders and needs (from implemented roles)", bold=True, space_after=4)
    add_table(
        doc,
        ["Role (code)", "Primary need addressed by this system"],
        [
            ["SYSTEM_ADMIN", "Full control including Settings and all user roles"],
            ["TRANSPORT_MANAGER", "Day-to-day fleet/trips/fees/analytics/deviations"],
            ["DRIVER", "Start assigned trips, send GPS, verify boarding"],
            ["STUDENT_STAFF", "Live map, my fees, boarding pass, alerts, assistant"],
        ],
        caption="Stakeholders and needs mapped to implemented roles",
    )
    add_para(doc, "3.3 Constraints acknowledged in the repository", bold=True, space_after=4)
    for item in [
        "Google Maps requires API keys; without them the UI still shows coordinates / Leaflet OSM live map messaging rather than fake maps.",
        "Online payment gateway is not configured; fees are manually managed.",
        "External LLM RAG is not configured; assistant uses FAQ + authenticated live retrieval.",
        "Demo route geometry is synthetic (campus-area coordinates), not official LGU GIS.",
    ]:
        add_para(doc, f"• {item}", space_after=2)
    doc.add_paragraph()

    # ========== CHAPTER 4 ==========
    add_heading_styled(doc, "Chapter 4", 1)
    add_heading_styled(doc, "SOFTWARE REQUIREMENT SPECIFICATION", 2)
    add_para(doc, "4.1 Product overview", bold=True, space_after=4)
    add_para(
        doc,
        f"Product name: {PROJECT_TITLE}. Delivery form: web application monorepo. Development URLs: "
        f"http://localhost:5173 (client), http://localhost:4000/api/health (API), http://localhost:8000/health (ML).",
        space_after=8,
    )
    add_para(doc, "4.2 Functional requirements (implemented)", bold=True, space_after=4)
    add_table(
        doc,
        ["ID", "Requirement", "Evidence in system"],
        [
            ["FR-01", "Secure login/logout with session cookies", "POST /api/auth/login, CSRF on mutations"],
            ["FR-02", "RBAC permission enforcement on APIs", "ROLE_PERMISSIONS + middleware"],
            ["FR-03", "Manage buses, routes, stops, drivers, trips", "Transport manager/admin modules"],
            ["FR-04", "Driver starts/completes assigned trips", "My trips + trip state machine"],
            ["FR-05", "Submit and broadcast live GPS", "POST /tracking/location + Socket.IO"],
            ["FR-06", "Live fleet view with stale indication", "Live map page"],
            ["FR-07", "Route deviation incidents", "Deviations module + notifications to managers/admins"],
            ["FR-08", "ETA prediction / fallback", "ML /predict-eta + Express fallback"],
            ["FR-09", "Analytics KPIs and charts/CSV", "Analytics dashboard"],
            ["FR-10", "Fee records and own-fee view", "Fees / My fees"],
            ["FR-11", "Boarding token issue + verify", "Boarding pass + Scan boarding"],
            ["FR-12", "In-app notifications", "Alerts for authenticated users"],
            ["FR-13", "FAQ assistant (non-driver)", "Assistant page; driver access removed"],
            ["FR-14", "System health/status", "/api/health and Status page"],
            ["FR-15", "Demo seed data", "npm run seed:demo -w server"],
        ],
        caption="Functional requirements implemented in LGU Smart AI Bus",
    )
    add_para(doc, "4.3 Non-functional requirements (from implementation choices)", bold=True, space_after=4)
    add_table(
        doc,
        ["ID", "Requirement", "How addressed"],
        [
            ["NFR-01", "Security", "HttpOnly JWT, CSRF, helmet, rate-limited login, Zod validation"],
            ["NFR-02", "Authorization integrity", "Backend authoritative; UI roles only for navigation"],
            ["NFR-03", "Honesty of integrations", "Unavailable Maps/payment/LLM shown as setup/fallback"],
            ["NFR-04", "Maintainability", "TypeScript monorepo, workspace packages, docs under /docs"],
            ["NFR-05", "Testability", "server vitest; ml-service pytest smoke"],
        ],
        caption="Non-functional requirements and how they are addressed",
    )
    add_para(doc, "4.4 External interfaces", bold=True, space_after=4)
    add_table(
        doc,
        ["Interface", "Detail"],
        [
            ["User UI", "Desktop/mobile browser at Vite port 5173"],
            ["REST API", "Express under /api"],
            ["Realtime", "Socket.IO path /socket.io"],
            ["Database", "MongoDB URI mongodb://127.0.0.1:27017/lgu_smart_ai_bus (local demo)"],
            ["ML HTTP", "ML_SERVICE_URL default http://localhost:8000"],
            ["Optional Maps", "VITE_GOOGLE_MAPS_API_KEY / GOOGLE_MAPS_API_KEY"],
            ["Phone GPS testing", "HTTPS via ngrok to port 5173 (HANDOFF.md)"],
        ],
        caption="External interfaces used by the system",
    )

    # ========== CHAPTER 5 ==========
    add_heading_styled(doc, "Chapter 5", 1)
    add_heading_styled(doc, "METHODOLOGY", 2)
    add_para(
        doc,
        "Development followed an incremental, module-based approach aligned with repository phases documented under "
        "`docs/` (architecture foundation → auth → transport → tracking/ETA → fees/boarding → analytics → audit).",
        space_after=8,
    )
    add_para(doc, "5.1 Process", bold=True, space_after=4)
    for item in [
        "Define authoritative business rules on the server (permissions, trip transitions, capacity, eligibility).",
        "Implement API routes with Zod validation and role/permission guards.",
        "Build role-filtered React pages consuming REST and Socket.IO.",
        "Add ML service for ETA with train/predict endpoints and fallback behavior.",
        "Seed reproducible demo data for evaluation and demos.",
        "Run automated tests and end-to-end scenario checks recorded in docs/final-audit.md.",
    ]:
        add_para(doc, f"• {item}", space_after=2)
    add_para(doc, "5.2 Tools and technologies (exact stack from manifests)", bold=True, space_after=4)
    add_table(
        doc,
        ["Layer", "Technology"],
        [
            ["Frontend", "React 19, Vite 6, TypeScript, Tailwind CSS 4, React Router 7, Socket.IO client, Recharts, Leaflet, qrcode.react, html5-qrcode"],
            ["Backend", "Node.js ≥18, Express 4, MongoDB/Mongoose 8, Socket.IO, JWT, bcryptjs, Zod, Helmet, express-rate-limit"],
            ["ML", "Python FastAPI, Uvicorn, Pydantic, NumPy, Pandas, scikit-learn, joblib"],
            ["Tooling", "npm workspaces, concurrently, tsx, vitest, prettier"],
        ],
        caption="Tools and technologies used in the project stack",
    )
    add_para(doc, "5.3 Algorithms / key mechanisms", bold=True, space_after=4)
    for item in [
        "Trip state machine: SCHEDULED → IN_PROGRESS → COMPLETED; SCHEDULED → CANCELLED; conflict checks for overlapping bus/driver assignments.",
        "Boarding token: random token hashed (SHA-256) before storage; TTL from system settings; single-use.",
        "Capacity-safe boarding via conditional passengerCount increment.",
        "ETA: ML model selection/training in ml-service; evaluation exposed at GET /evaluation; UI shows source/status.",
        "Deviation detection during tracking with notifications to TRANSPORT_MANAGER and SYSTEM_ADMIN.",
    ]:
        add_para(doc, f"• {item}", space_after=2)
    doc.add_paragraph()

    # ========== CHAPTER 6 ==========
    add_heading_styled(doc, "Chapter 6", 1)
    add_heading_styled(doc, "DETAILED DESIGN AND ARCHITECTURE", 2)
    add_heading_styled(doc, "6.1 System Architecture", 3)
    add_para(
        doc,
        "At the top level the system partitions into: (1) React client for UI and realtime consumption, "
        "(2) Express API for auth, RBAC, domain logic, persistence, and Socket.IO fan-out, (3) MongoDB for durable "
        "state, and (4) FastAPI ML service for ETA inference/training. The Express backend owns permissions, trip "
        "states, capacity, and fee eligibility. The ML service must not independently change accounts, payments, or "
        "trip assignments.",
        space_after=8,
    )
    add_image_if_exists(
        doc,
        ASSETS / "architecture.png",
        "System architecture of LGU Smart AI Bus (from repository topology)",
    )
    add_heading_styled(doc, "6.1.1 Architecture Design Approach", 4)
    add_para(
        doc,
        "Layered client-server architecture with a separately deployed ML microservice. Communication is primarily "
        "REST over HTTP; live tracking uses Socket.IO. Configuration is environment-driven (`.env` files not committed).",
        space_after=8,
    )
    add_heading_styled(doc, "6.1.2 Architecture Design", 4)
    add_para(
        doc,
        "Major responsibilities: Client — presentation and API calls; Server — authentication, authorization, "
        "transport domain, fees/boarding, notifications/chat FAQ, analytics aggregation; ML — ETA model "
        "train/predict; Database — users, fleet, trips, locations, fees, boarding, notifications, settings.",
        space_after=8,
    )
    add_heading_styled(doc, "6.1.3 Subsystem Architecture", 4)
    add_table(
        doc,
        ["Subsystem", "Location", "Responsibility"],
        [
            ["Auth & users", "server/src (auth routes/services)", "Login, cookies, CSRF, user provisioning, roles"],
            ["Transport", "server transport routes/services", "Buses, routes, stops, drivers, trips"],
            ["Tracking", "server tracking + client live map", "GPS ingest, live view, deviations, ETA glue"],
            ["Fees & boarding", "server fee/boarding services", "Fees, tokens, verify, capacity"],
            ["Analytics", "server analytics + client charts", "KPIs, definitions, CSV export"],
            ["Notifications/chat", "server notification routes", "Alerts; FAQ assistant (non-driver)"],
            ["ML ETA", "ml-service", "Train/select/predict ETA"],
        ],
        caption="Subsystem decomposition and responsibilities",
    )

    add_heading_styled(doc, "6.2 DETAILED SYSTEM DESIGN", 3)
    add_heading_styled(doc, "6.2.1 Classification", 4)
    add_para(
        doc,
        "Components are organized as npm workspace packages (`client`, `server`) plus `ml-service`, with Express "
        "routers/services/models and React pages/layouts/context modules.",
        space_after=8,
    )
    add_heading_styled(doc, "6.2.2 Definition", 4)
    add_para(
        doc,
        f"{SHORT_TITLE} is defined as an end-to-end university transport operations web system for provisioning, "
        f"schedules, live browser GPS, route deviation, ETA estimates, analytics, fees, boarding verification, "
        f"notifications, and FAQ assistant.",
        space_after=8,
    )
    add_heading_styled(doc, "6.2.3 Responsibilities", 4)
    add_para(
        doc,
        "Serve authenticated role-specific workflows; persist operational data; stream live trip locations; "
        "estimate arrival times; enforce boarding eligibility/capacity; surface analytics and alerts.",
        space_after=8,
    )
    add_heading_styled(doc, "6.2.4 Constraints", 4)
    add_para(
        doc,
        "Requires Node 18+, local/remote MongoDB, Python 3.10+ for ML. Browser GPS on phones requires HTTPS "
        "(ngrok recommended per HANDOFF.md). Public self-registration for admin/manager is not available.",
        space_after=8,
    )
    add_heading_styled(doc, "6.2.5 Composition", 4)
    add_para(
        doc,
        "Client composition: AppRouter + AppLayout + role-protected pages. Server composition: route modules "
        "(auth, transport, tracking, fees, analytics, notifications) over Mongoose models. ML composition: "
        "FastAPI app with eta_model service and model artifacts under ml-service/models.",
        space_after=8,
    )
    add_heading_styled(doc, "6.2.6 Uses/Interactions", 4)
    add_para(
        doc,
        "Driver GPS posts to API → stored and emitted on Socket.IO → Live map consumers update. Student boarding "
        "token issued by API → driver verify endpoint accepts/rejects → passenger notified. Trip start notifies "
        "managers/admins/students; trip assignment notifies driver.",
        space_after=8,
    )
    add_heading_styled(doc, "6.2.7 Resources", 4)
    add_para(
        doc,
        "External resources: MongoDB, optional Google Maps JS API, host CPU/memory for Node/Python processes, "
        "browser geolocation permission, optional ngrok tunnel.",
        space_after=8,
    )
    add_heading_styled(doc, "6.2.8 Processing", 4)
    add_para(
        doc,
        "Critical processing paths include login (credential verify → cookies), trip transitions with concurrency-"
        "safe updates, boarding verify with eligibility + capacity conditional update, and ETA feature vector → ML "
        "predict or fallback.",
        space_after=8,
    )
    add_heading_styled(doc, "6.2.9 Interface/Exports", 4)
    add_para(
        doc,
        "Primary exports are HTTP JSON APIs under `/api` and ML endpoints under `:8000` (`/health`, `/predict-eta`, "
        "`/train`, `/evaluation`, `/model-info`). UI routes are role-filtered in `AppLayout`/`AppRouter`.",
        space_after=8,
    )
    add_heading_styled(doc, "6.2.10 Detailed Subsystem Design / Diagrams", 4)
    add_para(
        doc,
        "The following diagrams are required by the template. Where a graphical asset was generated from the actual "
        "architecture, it is embedded. Remaining UML views should be drawn in the team’s modeling tool from the "
        "entities/routes below (no invented metrics).",
        space_after=8,
    )
    add_para(doc, "Use case summary (actors → goals):", bold=True, space_after=4)
    add_table(
        doc,
        ["Actor", "Key use cases"],
        [
            ["SYSTEM_ADMIN", "Manage users/roles/settings; all manager ops; scan boarding; alerts; assistant"],
            ["TRANSPORT_MANAGER", "Manage fleet/trips/fees/analytics/deviations/users (limited); live map; scan"],
            ["DRIVER", "My trips start/complete; GPS; scan boarding; alerts; profile (no Assistant)"],
            ["STUDENT_STAFF", "Live map; my fees; boarding pass; alerts; assistant; profile"],
        ],
        caption="Use case summary by actor",
    )
    add_para(doc, "Core persisted entities (from models/seed):", bold=True, space_after=4)
    add_para(
        doc,
        "User, DriverProfile, Bus, Route, Stop, Trip, LocationUpdate, DeviationIncident, FeeRecord, "
        "BoardingToken, BoardingRecord, Notification, SystemConfig, AuditLog.",
        space_after=8,
    )
    add_para(doc, "Trip state machine:", bold=True, space_after=4)
    add_para(
        doc,
        "SCHEDULED → IN_PROGRESS | CANCELLED; IN_PROGRESS → COMPLETED; COMPLETED/CANCELLED are terminal.",
        space_after=8,
    )
    add_para(
        doc,
        "[TO FILL IN WORD / DRAW.IO]: Insert polished Use Case, ER, Activity, Sequence, Component, Class, "
        "DFD, and Database diagrams exported as images. Use the entity/use-case lists above so diagrams match the "
        "implemented system. Do not invent database fields not present in server models.",
        italic=True,
        color=RGBColor(0xB4, 0x53, 0x09),
        space_after=12,
    )
    add_image_if_exists(doc, ASSETS / "01-login.png", "Login page (actual UI screenshot)")
    add_image_if_exists(
        doc,
        ASSETS / "02-manager-overview.png",
        "Transport Manager dashboard navigation (actual UI screenshot)",
    )
    add_image_if_exists(
        doc,
        ASSETS / "04-manager-live-map.png",
        "Live tracking page for manager role (actual UI screenshot)",
    )
    add_image_if_exists(
        doc,
        ASSETS / "05-student-boarding.png",
        "Student Boarding pass page (actual UI screenshot)",
    )

    # ========== CHAPTER 7 ==========
    add_heading_styled(doc, "Chapter 7", 1)
    add_heading_styled(doc, "IMPLEMENTATION AND TESTING", 2)
    add_para(doc, "7.1 Implementation environment", bold=True, space_after=4)
    add_para(
        doc,
        "Windows development environment with Node.js 18+, MongoDB service, Python 3.10+ venv for ml-service. "
        "Start command: `npm run dev` (concurrently client, server, ml). Demo seed: `npm run seed:demo -w server`.",
        space_after=8,
    )
    add_para(doc, "7.2 Core functionalities (narrative)", bold=True, space_after=4)
    add_para(
        doc,
        "Authentication provisions users (no public admin/manager self-registration). Managers create buses/routes/"
        "drivers/trips. Drivers open My trips, start DEMO-TRIP-1 (after seed), allow geolocation; students open Live "
        "map and Boarding pass to generate tokens; drivers verify tokens on Scan boarding. Managers review Analytics "
        "and Deviations. Notifications appear under Alerts. Assistant remains available to admin/manager/student, "
        "not driver.",
        space_after=8,
    )
    add_para(doc, "7.3 Demo accounts created by seed (for testing only)", bold=True, space_after=4)
    add_table(
        doc,
        ["Role", "Email", "Password (demo)"],
        [
            ["SYSTEM_ADMIN", "admin@lgu.edu.pk", "change-me-now-please"],
            ["TRANSPORT_MANAGER", "manager@lgu.edu.pk", "ManagerPass12!"],
            ["DRIVER", "driver@lgu.edu.pk", "DriverPass12!"],
            ["STUDENT_STAFF", "student@lgu.edu.pk", "StudentPass12!"],
        ],
        caption="Demo accounts created by seed:demo (testing only)",
    )
    add_para(
        doc,
        "Note: Change demo passwords for any shared/deployed environment. Do not treat these as production secrets.",
        italic=True,
        space_after=8,
    )
    add_para(doc, "7.4 Testing strategy (as recorded in docs/final-audit.md)", bold=True, space_after=4)
    add_table(
        doc,
        ["Scenario", "Status", "Notes"],
        [
            ["A Transport setup", "Covered", "Users, buses, routes/stops, drivers, trips, overlap rejection"],
            ["B Live trip", "Covered", "Start + browser GPS + Socket.IO + stale + deviation + complete"],
            ["C ETA", "Covered", "ML predict or documented fallback; UI shows source/status"],
            ["D Fees/boarding", "Covered", "Fees, tokens, verify, capacity, duplicate rejection"],
            ["E Analytics", "Covered", "DB KPIs, charts, CSV export, metric definitions"],
        ],
        caption="End-to-end scenario coverage from final audit",
    )
    add_para(doc, "Automated tests:", bold=True, space_after=4)
    add_para(doc, "• `npm run test -w server` — auth + transport lifecycle (Vitest)", space_after=2)
    add_para(doc, "• `pytest` in ml-service — train/predict smoke when sklearn installed", space_after=8)
    add_para(doc, "7.5 Security checks addressed (from final audit)", bold=True, space_after=4)
    for item in [
        "Cookie HttpOnly auth + CSRF on mutating routes",
        "Role/permission middleware on APIs (not UI-only)",
        "Generic login failures; disabled accounts rejected",
        "Socket.IO auth via cookie; fleet/trip room authorization",
        "Zod validation; Mongoose enums/ranges",
        "No password hashes returned; secrets in .env only",
        "Login rate limiting; CORS locked to FRONTEND_URL with credentials",
    ]:
        add_para(doc, f"• {item}", space_after=2)
    doc.add_paragraph()

    # ========== CHAPTER 8 ==========
    add_heading_styled(doc, "Chapter 8", 1)
    add_heading_styled(doc, "RESULTS AND DISCUSSION", 2)
    add_para(
        doc,
        "Evaluation focused on functional end-to-end scenarios and automated tests rather than invented "
        "performance percentages. Results below are limited to observed/implemented behavior.",
        space_after=8,
    )
    add_para(doc, "8.1 Functional results", bold=True, space_after=4)
    add_table(
        doc,
        ["Capability", "Observed result"],
        [
            ["Local run", "Client/API/ML health endpoints respond when `npm run dev` + MongoDB are running"],
            ["Role dashboards", "Navigation differs by role (see AppLayout role lists)"],
            ["Live tracking", "Leaflet/OSM live map; requires active IN_PROGRESS trip + GPS updates"],
            ["Boarding", "Student token issue + driver verify accepted in API verification during development"],
            ["Notifications", "Seed creates role-specific demo alerts; trip/boarding/fee events notify users"],
            ["Assistant", "Available to admin/manager/student; blocked for driver (UI + API)"],
            ["Analytics", "Dashboard loads KPI/definitions for manager/admin"],
        ],
        caption="Functional evaluation results observed in the implemented system",
    )
    add_para(doc, "8.2 Discussion of limitations (honest)", bold=True, space_after=4)
    for item in [
        "ETA model currently relies on synthetic development data until real LGU operational datasets are supplied.",
        "Google Maps key optional; without it, system still exposes coordinates/OSM rather than fabricating a map product claim.",
        "Payment gateway not integrated; fee PAID/PENDING states are managed manually by authorized staff.",
        "Assistant is FAQ/live retrieval, not a configured external LLM RAG product.",
        "Demo campus geometry is synthetic placeholder stops (Stop 1–4) pending official naming/GIS.",
    ]:
        add_para(doc, f"• {item}", space_after=2)
    add_para(
        doc,
        "[TO FILL]: Insert additional screenshots of Analytics charts, Driver My trips GPS panel, and a successful "
        "boarding QR after Generate token when capturing a complete visual appendix for viva.",
        italic=True,
        color=RGBColor(0xB4, 0x53, 0x09),
        space_after=12,
    )
    add_image_if_exists(
        doc,
        ASSETS / "03-manager-analytics.png",
        "Analytics navigation context (actual UI screenshot)",
    )

    # ========== CHAPTER 9 ==========
    add_heading_styled(doc, "Chapter 9", 1)
    add_heading_styled(doc, "CONCLUSION AND FUTURE WORK", 2)
    add_para(
        doc,
        f"{PROJECT_TITLE} addresses the stated campus transport coordination problem by delivering an implemented, "
        f"role-based web system with authoritative backend rules, live tracking, ETA service integration, fees/"
        f"boarding controls, analytics, and notifications. Scenario coverage recorded in the project audit supports "
        f"that core operational flows are executable in a local demo environment.",
        space_after=8,
    )
    add_para(doc, "Future work (consistent with documented gaps—not speculative features outside repo notes):", bold=True, space_after=4)
    for item in [
        "Replace synthetic ETA training data with real LGU trip/GPS datasets and re-evaluate models via /evaluation.",
        "Configure Google Maps keys where OSM/Leaflet is insufficient for institutional preference.",
        "Integrate an online payment gateway if university policy requires automated fee collection.",
        "Optionally replace FAQ assistant with a properly configured LLM RAG stack if approved.",
        "Replace placeholder stop names/geometry with official LGU GIS and schedules.",
        "Harden deployment (HTTPS hosting, secret management, password rotation beyond demo seed).",
    ]:
        add_para(doc, f"• {item}", space_after=2)
    doc.add_paragraph()

    # ========== REFERENCES ==========
    add_heading_styled(doc, "REFERENCES", 2)
    add_para(
        doc,
        "Only references tied to technologies actually used, plus the project repository. Add supervisor-required "
        "IEEE papers as directed; do not invent citations.",
        italic=True,
        color=RGBColor(0xB4, 0x53, 0x09),
        space_after=8,
    )
    refs = [
        f"[1] LGU Smart AI Bus project repository, {REPO} (accessed during FYP development).",
        "[2] React documentation, https://react.dev/",
        "[3] Vite documentation, https://vitejs.dev/",
        "[4] Express documentation, https://expressjs.com/",
        "[5] MongoDB Manual, https://www.mongodb.com/docs/manual/",
        "[6] Mongoose documentation, https://mongoosejs.com/docs/",
        "[7] Socket.IO documentation, https://socket.io/docs/",
        "[8] FastAPI documentation, https://fastapi.tiangolo.com/",
        "[9] scikit-learn User Guide, https://scikit-learn.org/stable/user_guide.html",
        "[10] Leaflet documentation, https://leafletjs.com/reference.html",
        "[11] MDN Web Docs — Geolocation API, https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API",
        "[12] OWASP Cheat Sheet Series — Cross-Site Request Forgery Prevention, https://cheatsheetseries.owasp.org/",
    ]
    for r in refs:
        add_para(doc, r, space_after=4)

    add_para(
        doc,
        "\n— End of filled draft —\nOrange [TO FILL] markers are fields that were not available in the repository "
        "or chat (student names, roll numbers, supervisor personal dedication text, signature dates, extra UML image "
        "exports). Replace those before final submission.",
        italic=True,
        space_after=6,
    )

    # Fill List of Tables / List of Figures with captions collected while building body.
    def fill_list_placeholder(marker: str, items: list[str]):
        for p in doc.paragraphs:
            if p.text.strip() != marker:
                continue
            clear_paragraph(p)
            if not items:
                run = p.add_run("(No items)")
                set_run_font(run, size=11, italic=True)
                return
            run = p.add_run(items[0])
            set_run_font(run, size=11)
            parent = p._element.getparent()
            insert_at = parent.index(p._element) + 1
            for item in items[1:]:
                new_p = doc.add_paragraph()
                r = new_p.add_run(item)
                set_run_font(r, size=11)
                new_p.paragraph_format.space_after = Pt(4)
                parent.insert(insert_at, new_p._element)
                insert_at += 1
            return

    fill_list_placeholder("[LIST_OF_TABLES_PLACEHOLDER]", TABLE_CAPTIONS)
    fill_list_placeholder("[LIST_OF_FIGURES_PLACEHOLDER]", FIGURE_CAPTIONS)
    return doc


def main():
    global TABLE_COUNT, FIGURE_COUNT, TABLE_CAPTIONS, FIGURE_CAPTIONS
    TABLE_COUNT = 0
    FIGURE_COUNT = 0
    TABLE_CAPTIONS = []
    FIGURE_CAPTIONS = []

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    ASSETS.mkdir(parents=True, exist_ok=True)

    # Keep a copy of the original template beside the filled file for comparison.
    if TEMPLATE.exists():
        shutil.copy2(TEMPLATE, OUT_DIR / "FYP_OBE_Template_ORIGINAL.docx")

    doc = build_document()

    # Save under a new obvious filename so Word lock / old cache cannot hide updates.
    out_fresh = OUT_DIR / "FYP_LGU_Smart_AI_Bus_WITH_CAPTIONS.docx"
    docs_fresh = Path(
        r"c:\Users\Home\OneDrive - Higher Education Commission\Documents"
    ) / "FYP_LGU_Smart_AI_Bus_WITH_CAPTIONS.docx"

    doc.save(OUT_FILE)
    doc.save(out_fresh)
    print("Wrote", OUT_FILE)
    print("Wrote", out_fresh)
    print(f"Captions embedded: {TABLE_COUNT} tables, {FIGURE_COUNT} figures")
    for t in TABLE_CAPTIONS:
        print(" ", t)
    for f in FIGURE_CAPTIONS:
        print(" ", f)

    for dest in (OUT_DOCS, docs_fresh):
        try:
            shutil.copy2(out_fresh, dest)
            print("Also copied to", dest)
        except Exception as exc:  # noqa: BLE001
            print("Could not copy to", dest, ":", exc)


if __name__ == "__main__":
    main()
