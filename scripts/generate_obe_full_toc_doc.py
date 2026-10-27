# -*- coding: utf-8 -*-
"""
Full OBE FYP documentation for LGU Smart AI Bus.
Follows the user-provided Table of Contents exactly.
Formatting aligned with LGU OBE template (Times New Roman, 1\" margins, Heading styles).
"""
from __future__ import annotations

import shutil
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(r"C:\Users\Home\fyp")
OUT_DIR = ROOT / "docs"
ASSETS = OUT_DIR / "fyp-doc-assets"
SRS = ASSETS / "from-srs"
GRAPHS = ASSETS / "graphs"
OUT = OUT_DIR / "FYP_LGU_Smart_AI_Bus_OBE_FULL.docx"
OUT_DOCS = Path(
    r"C:\Users\Home\OneDrive - Higher Education Commission\Documents"
) / "FYP_LGU_Smart_AI_Bus_OBE_FULL.docx"
OUT_CAPTIONS = OUT_DIR / "FYP_LGU_Smart_AI_Bus_WITH_CAPTIONS.docx"

TITLE = "LGU Smart AI Bus Monitoring and Management System"
SHORT = "LGU Smart AI Bus"
REPO = "https://github.com/mhaiderdev/fyp.git"
UNI = "Lahore Garrison University"
DEPT = "Department of Computer Science"
SESSION = "2023-2026"
S1 = "Muhammad Haider (Sp-23/BSCS/009)"
S2 = "Muhammad Ali (Sp-23/BSCS/070)"
E1 = "sp-23-bscs-009@lgu.edu.pk"
E2 = "sp-23-bscs-070@lgu.edu.pk"
SUP = "Ms. Ifra Shahzad"

TN = 0
FN = 0
LOT: list[str] = []
LOF: list[str] = []


def set_run(run, size=12, bold=False, italic=False, color=None):
    run.font.name = "Times New Roman"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    if color is not None:
        run.font.color.rgb = color


def P(doc, text, *, size=12, bold=False, italic=False, align=None, after=8, before=0, first=False, color=None):
    p = doc.add_paragraph()
    r = p.add_run(text)
    set_run(r, size=size, bold=bold, italic=italic, color=color)
    if align is not None:
        p.alignment = align
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.space_before = Pt(before)
    p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
    if first:
        p.paragraph_format.first_line_indent = Inches(0.5)
    return p


def H(doc, text, level=1):
    # OBE style: Chapter = Heading 1, section = Heading 2, subsection = Heading 3
    p = doc.add_heading(text, level=level)
    sizes = {1: 16, 2: 14, 3: 13, 4: 12}
    for run in p.runs:
        set_run(run, size=sizes.get(level, 12), bold=True)
    p.paragraph_format.space_before = Pt(14 if level <= 2 else 10)
    p.paragraph_format.space_after = Pt(8)
    return p


def bullet(doc, text):
    p = doc.add_paragraph(style="List Bullet")
    p.clear()
    r = p.add_run(text)
    set_run(r, size=12)
    p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
    p.paragraph_format.space_after = Pt(4)
    return p


def cap_t(doc, title):
    global TN
    TN += 1
    lab = f"Table {TN}: {title}"
    LOT.append(lab)
    p = doc.add_paragraph()
    r = p.add_run(lab)
    set_run(r, size=11, bold=True, italic=True)
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    return lab


def cap_f(doc, title):
    global FN
    FN += 1
    lab = f"Figure {FN}: {title}"
    LOF.append(lab)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(lab)
    set_run(r, size=11, bold=True, italic=True)
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(12)
    return lab


def T(doc, headers, rows, title):
    cap_t(doc, title)
    t = doc.add_table(rows=1 + len(rows), cols=len(headers))
    t.style = "Table Grid"
    for i, h in enumerate(headers):
        c = t.rows[0].cells[i]
        c.text = ""
        r = c.paragraphs[0].add_run(h)
        set_run(r, size=10, bold=True)
    for ri, row in enumerate(rows):
        for ci, val in enumerate(row):
            c = t.rows[ri + 1].cells[ci]
            c.text = ""
            r = c.paragraphs[0].add_run(str(val))
            set_run(r, size=10)
    doc.add_paragraph()
    return t


def IMG(doc, path: Path, title: str, width=6.0):
    if not path.exists():
        P(doc, f"[Missing figure file: {path.name}]", italic=True, color=RGBColor(0x99, 0, 0))
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(path), width=Inches(width))
    cap_f(doc, title)


def fill_lists(doc):
    def repl(marker, items):
        for p in doc.paragraphs:
            if p.text.strip() != marker:
                continue
            p.clear()
            if not items:
                set_run(p.add_run("(none)"), italic=True)
                return
            set_run(p.add_run(items[0]), size=12)
            parent = p._element.getparent()
            at = parent.index(p._element) + 1
            for item in items[1:]:
                np = doc.add_paragraph()
                set_run(np.add_run(item), size=12)
                np.paragraph_format.space_after = Pt(3)
                parent.insert(at, np._element)
                at += 1
            return

    repl("[LOT]", LOT)
    repl("[LOF]", LOF)


def setup_page(doc: Document):
    for sec in doc.sections:
        sec.top_margin = Inches(1)
        sec.bottom_margin = Inches(1)
        sec.left_margin = Inches(1)
        sec.right_margin = Inches(1)
        sec.page_width = Inches(8.5)
        sec.page_height = Inches(11)
    style = doc.styles["Normal"]
    style.font.name = "Times New Roman"
    style.font.size = Pt(12)
    style._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")


def build() -> Document:
    global TN, FN, LOT, LOF
    TN = FN = 0
    LOT, LOF = [], []
    doc = Document()
    setup_page(doc)

    # ===================== FRONT MATTER =====================
    P(doc, TITLE, size=18, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=18)
    P(doc, f"{S1}\n{S2}", align=WD_ALIGN_PARAGRAPH.CENTER, after=12)
    P(doc, f"Session  {SESSION}", align=WD_ALIGN_PARAGRAPH.CENTER, after=12)
    P(doc, "Supervised by", align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
    P(doc, SUP, align=WD_ALIGN_PARAGRAPH.CENTER, after=18)
    P(doc, DEPT, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=2)
    P(doc, UNI, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=2)
    P(doc, "Lahore", align=WD_ALIGN_PARAGRAPH.CENTER, after=24)

    P(doc, TITLE, size=16, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=12)
    P(
        doc,
        "A project submitted to the\n"
        f"{DEPT}\n"
        "In\n"
        "Partial Fulfillment of the Requirements for the\n"
        f"Bachelor’s Degree in Computer Science\nBy\n{S1}\n{S2}",
        align=WD_ALIGN_PARAGRAPH.CENTER,
        after=16,
    )
    P(
        doc,
        f"Internal Supervisor\n{SUP}                        _______________________\n"
        f"Designation: Lecturer / Faculty\n{DEPT}\n\n"
        "External Examiner                        _______________________\n\n"
        "Chairperson                              _______________________\n"
        f"{DEPT}",
        after=18,
    )

    H(doc, "COPYRIGHTS", 1)
    P(
        doc,
        f'This is to certify that the project titled “{TITLE}” is the genuine work carried out by '
        f"{S1} and {S2}, students of BSCS of {DEPT}, {UNI}, Lahore during the academic session "
        f"{SESSION}, in partial fulfilment of the requirements for the award of the degree of Bachelor "
        f"of Science in Computer Science, and that the project has not formed the basis for the award "
        f"previously of any other degree, diploma, fellowship or any other similar title. The "
        f"implementation repository used with this report is {REPO}.",
        first=True,
        after=12,
    )
    P(doc, f"Student Name: {S1} ____________", after=6)
    P(doc, f"Student Name: {S2} ____________", after=16)

    H(doc, "DECLARATION", 1)
    P(
        doc,
        f'This is to declare that the project entitled “{TITLE}” is an original work done by the '
        f"undersigned, in partial fulfilment of the requirements for the degree “Bachelor of Science in "
        f"Computer Science” at {DEPT}, {UNI}. All the analysis, design and system development have been "
        f"accomplished by the undersigned. Moreover, this project has not been submitted to any other "
        f"college or university.",
        first=True,
        after=10,
    )
    P(doc, "Group Members", bold=True, after=4)
    P(doc, f"{S1}   ({E1}) ________________", after=2)
    P(doc, f"{S2}   ({E2}) ________________", after=6)
    P(doc, "Supervisor", bold=True, after=4)
    P(doc, f"{SUP}   ________________", after=4)
    P(doc, "Date: ________________", after=16)

    H(doc, "DEDICATION", 1)
    P(
        doc,
        "This project is dedicated to our parents, whose support made our studies at Lahore Garrison "
        "University possible; to our teachers in the Department of Computer Science; and to the transport "
        "staff and students of LGU who inspired a practical campus bus monitoring solution.",
        first=True,
        after=16,
    )

    H(doc, "ACKNOWLEDGEMENTS", 1)
    P(
        doc,
        f"In the name of Allah, the Most Gracious, the Most Merciful. We thank Almighty Allah for enabling "
        f"us to complete this Final Year Project. We express our sincere gratitude to our supervisor "
        f"{SUP} for continuous guidance, design reviews and insistence that server-side authorization "
        f"remain authoritative. We also thank the faculty of {DEPT}, {UNI}, whose coursework in web "
        f"engineering, databases, software engineering and machine learning formed the base of this work. "
        f"Finally we thank classmates who tested driver GPS, boarding tokens and live-map flows during "
        f"lab sessions. Shortcomings that remain are ours alone.",
        first=True,
        after=16,
    )

    H(doc, "Table of Contents", 1)
    P(
        doc,
        "Update in Microsoft Word after opening: References → Table of Contents → Automatic Table "
        "(Heading styles are applied). Or use the outline below as a manual checklist.",
        italic=True,
        after=6,
    )
    toc_lines = [
        "COPYRIGHTS",
        "DECLARATION",
        "DEDICATION",
        "ACKNOWLEDGEMENTS",
        "List of Tables",
        "List of Figures",
        "List of Abbreviations",
        "Abstract",
        "Chapter 1: INTRODUCTION",
        "    1.1 Background and Motivation",
        "    1.2 Project Aims & Objectives",
        "    1.3 Scope of the Work",
        "    1.4 Target Audience & Problem Overview",
        "    1.5 Report Organization Summary",
        "Chapter 2: LITERATURE REVIEW",
        "    2.1 Overview of Existing Solutions",
        "    2.2 Comparison with Proposed System",
        "    2.3 Key Technologies & Architectural Patterns",
        "Chapter 3: PROBLEM DEFINITION",
        "    3.1 Core Problem Statement",
        "    3.2 Sub-Problems & Module Mapping",
        "    3.3 System Constraints & Operational Boundaries",
        "Chapter 4: SOFTWARE REQUIREMENT SPECIFICATION (SRS)",
        "    4.1 Functional Requirements",
        "    4.2 Non-Functional Requirements",
        "    4.3 Hardware & Software Requirements",
        "    4.4 Use-Case Descriptions",
        "Chapter 5: METHODOLOGY",
        "    5.1 Development Methodology & Process",
        "    5.2 Tools, Frameworks & Technologies Used",
        "    5.3 Architectural Approach & Design Strategy",
        "Chapter 6: DETAILED DESIGN AND ARCHITECTURE",
        "    6.1 System Architecture",
        "        6.1.1 Architectural Design Approach",
        "        6.1.2 High-Level System Architecture Design",
        "        6.1.3 Subsystem Architecture & Decomposition",
        "    6.2 Detailed System Design",
        "        6.2.1 Component Classification & Definition",
        "        6.2.2 System Responsibilities & Constraints",
        "        6.2.3 Subsystem Composition & Interactions",
        "        6.2.4 Interface & Resource Specifications",
        "        6.2.10 Subsystem Design Diagrams (UML Diagrams)",
        "Chapter 7: IMPLEMENTATION AND TESTING",
        "    7.1 Development Environment & Setup",
        "    7.2 Core Functional Modules & Code Implementation",
        "    7.3 System Testing Strategy & Test Cases",
        "    7.4 Evaluation of Accuracy, Performance & Scalability",
        "Chapter 8: RESULTS AND DISCUSSION",
        "    8.1 Functional Verification & Observed Results",
        "    8.2 Performance Analysis & Security Evaluation",
        "    8.3 System Limitations & Operational Constraints",
        "Chapter 9: CONCLUSION AND FUTURE WORK",
        "    9.1 Project Conclusion",
        "    9.2 Recommendations & Future Enhancements",
        "References",
    ]
    for line in toc_lines:
        P(doc, line, size=11, after=2)

    H(doc, "List of Tables", 1)
    P(doc, "[LOT]", after=8)
    H(doc, "List of Figures", 1)
    P(doc, "[LOF]", after=8)

    H(doc, "List of Abbreviations", 1)
    T(
        doc,
        ["Abbreviation", "Full Form"],
        [
            ["API", "Application Programming Interface"],
            ["CORS", "Cross-Origin Resource Sharing"],
            ["CSRF", "Cross-Site Request Forgery"],
            ["CSV", "Comma-Separated Values"],
            ["DFD", "Data Flow Diagram"],
            ["ETA", "Estimated Time of Arrival"],
            ["FAQ", "Frequently Asked Questions"],
            ["FYP", "Final Year Project"],
            ["GPS", "Global Positioning System"],
            ["HTTP / HTTPS", "Hypertext Transfer Protocol (Secure)"],
            ["JWT", "JSON Web Token"],
            ["KPI", "Key Performance Indicator"],
            ["LGU", "Lahore Garrison University"],
            ["ML", "Machine Learning"],
            ["OBE", "Outcome-Based Education"],
            ["OSM", "OpenStreetMap"],
            ["QR", "Quick Response (code)"],
            ["RAG", "Retrieval-Augmented Generation"],
            ["RBAC", "Role-Based Access Control"],
            ["REST", "Representational State Transfer"],
            ["SPA", "Single Page Application"],
            ["SRS", "Software Requirements Specification"],
            ["TTL", "Time To Live"],
            ["UI", "User Interface"],
            ["UML", "Unified Modeling Language"],
            ["WSS", "WebSocket Secure"],
        ],
        "List of abbreviations",
    )

    H(doc, "Abstract", 1)
    P(
        doc,
        f"{SHORT} is an FYP web system for {UNI} campus transport. Manual coordination of buses, "
        f"drivers, fees and boarding creates delays and limited live visibility [1]. The system uses a "
        f"React (Vite/TypeScript) client, an Express/MongoDB API with Socket.IO, and a FastAPI ML service "
        f"for ETA using linear/random-forest style models with a documented heuristic fallback [2], [3], "
        f"[4]. Drivers stream HTML5 Geolocation coordinates; students track buses, view fees and generate "
        f"boarding tokens; managers/admins provision fleet entities, monitor deviations and analytics. "
        f"RBAC is enforced on the server. Optional Google Maps keys, payment gateways and external LLM "
        f"RAG are not required for the core demo; the UI reports unavailable integrations honestly [5]. "
        f"Repository: {REPO}.",
        first=True,
        after=16,
    )

    # ===================== CHAPTER 1 =====================
    H(doc, "Chapter 1: INTRODUCTION", 1)
    H(doc, "1.1 Background and Motivation", 2)
    P(
        doc,
        f"University shuttle services look routine until something goes wrong on the road. At {UNI}, "
        f"transport operations involve multiple buses and a large student/staff ridership that historically "
        f"depended on manual coordination [1]. Without a shared live picture, managers learn about delays "
        f"late, drivers cannot prove a trip started, and riders cannot see whether a bus is actually "
        f"moving. Our motivation was to build one browser-based system where each role sees only what it "
        f"needs, while the Express backend remains the authority for permissions, trip state, capacity and "
        f"fee eligibility [5], [6].",
        first=True,
    )
    P(
        doc,
        "We also wanted ETA to be more than a printed “15 minutes” guess. A small ML microservice that "
        "admits synthetic training data until real LGU logs exist is preferable to marketing claims without "
        "an inference path [4], [7].",
        first=True,
        after=10,
    )

    H(doc, "1.2 Project Aims & Objectives", 2)
    P(doc, "Aims", bold=True, after=4)
    bullet(doc, f"Deliver an end-to-end campus bus monitoring and management web application for {UNI}.")
    bullet(doc, "Replace fragmented paper/chat workflows with authenticated, role-based digital tools.")
    P(doc, "Objectives", bold=True, after=4)
    bullet(doc, "Implement secure login using HttpOnly JWT cookies and CSRF protection [6], [8].")
    bullet(doc, "Support SYSTEM_ADMIN, TRANSPORT_MANAGER, DRIVER and STUDENT_STAFF workflows.")
    bullet(doc, "Provide fleet provisioning: buses, routes/stops, drivers, trips with overlap checks.")
    bullet(doc, "Enable live GPS tracking via browser Geolocation + Socket.IO [9], [10].")
    bullet(doc, "Provide ETA through FastAPI ML with heuristic fallback [4].")
    bullet(doc, "Support fee records, boarding tokens/QR verify and capacity enforcement.")
    bullet(doc, "Expose analytics KPIs, notifications and a non-driver FAQ assistant.")
    bullet(doc, "Document honest limits (Maps key, payments, external LLM, synthetic ETA data) [5].")

    H(doc, "1.3 Scope of the Work", 2)
    P(doc, "In scope (implemented)", bold=True, after=4)
    bullet(doc, "Web SPA client, Express API, MongoDB persistence, FastAPI ETA service.")
    bullet(doc, "RBAC menus + server permission middleware.")
    bullet(doc, "Trip lifecycle SCHEDULED / IN_PROGRESS / COMPLETED / CANCELLED.")
    bullet(doc, "Live map (Leaflet/OSM), deviations, analytics, boarding, alerts.")
    bullet(doc, "Demo seed (DEMO-TRIP-1, R-CAMPUS) and health/status checks.")
    P(doc, "Out of scope / not claimed as production-complete", bold=True, after=4)
    bullet(doc, "Native mobile apps; dedicated vehicle GPS hardware.")
    bullet(doc, "Official LGU GIS layers as authoritative geometry.")
    bullet(doc, "Online payment gateway checkout.")
    bullet(doc, "Configured external LLM RAG (FAQ fallback only).")
    bullet(doc, "Mandatory Google Maps tiles (optional key; OSM used for live map) [1], [11].")

    H(doc, "1.4 Target Audience & Problem Overview", 2)
    T(
        doc,
        ["Audience", "Interest in this report / system"],
        [
            ["Examiners / supervisors", "Academic completeness, design, testing evidence"],
            ["Developers", "Module boundaries, APIs, run instructions"],
            ["Transport office", "Trips, fees, deviations, analytics"],
            ["Drivers", "Start trip, GPS, boarding verify"],
            ["Students/staff", "Live map, fees, boarding pass"],
        ],
        "Target audience of the documentation and system",
    )
    P(
        doc,
        "Problem overview: fragmented visibility of trips, weak boarding control against fee/"
        "capacity rules, and no unified ETA/notification channel for campus buses [1].",
        first=True,
        after=10,
    )

    H(doc, "1.5 Report Organization Summary", 2)
    P(
        doc,
        "Chapter 2 reviews related approaches. Chapter 3 defines the problem. Chapter 4 presents SRS "
        "content aligned with our earlier SRS document [1]. Chapter 5 describes methodology. Chapter 6 "
        "covers architecture and UML diagrams from the SRS plus implementation screenshots. Chapter 7 "
        "covers implementation and testing. Chapter 8 discusses results. Chapter 9 concludes and lists "
        "future work. References follow IEEE-style numbering.",
        first=True,
        after=14,
    )

    # ===================== CHAPTER 2 =====================
    H(doc, "Chapter 2: LITERATURE REVIEW", 1)
    H(doc, "2.1 Overview of Existing Solutions", 2)
    P(
        doc,
        "Campus and city transit products typically offer static timetables, hardware GPS trackers, or "
        "vendor mobile apps. Static pages help with planned departures but go silent after departure. "
        "Hardware trackers are accurate but costly for an FYP and for every university bus. Browser "
        "Geolocation from a driver phone is a practical middle path: weaker than a permanent tracker, "
        "but enough to demonstrate a secure ingest → store → broadcast pipeline [9], [10].",
        first=True,
    )
    P(
        doc,
        "QR boarding is widely used in transit ticketing. Storing only a hash of a short-lived token "
        "reduces replay risk compared with embedding fee amounts in QR payloads [1], [8]. ETA methods "
        "range from distance/speed heuristics to supervised regressors such as linear models and random "
        "forests trained on travel features [4], [12].",
        first=True,
        after=10,
    )

    H(doc, "2.2 Comparison with Proposed System", 2)
    T(
        doc,
        ["Aspect", "Common existing approach", "Proposed LGU Smart AI Bus"],
        [
            ["Client", "Native app or static site", "React SPA (Vite) [2]"],
            ["API", "Monolith or BaaS", "Express REST + Socket.IO [3], [10]"],
            ["Auth storage", "localStorage JWT", "HttpOnly cookie + CSRF [6], [8]"],
            ["Maps", "Google-only", "Leaflet/OSM; Google key optional [11]"],
            ["ETA", "Fixed offset text", "FastAPI ML + fallback [4]"],
            ["Boarding", "Paper list / open QR", "Hashed TTL token + capacity lock [1]"],
            ["Authority", "UI-hidden buttons only", "Server RBAC permissions [5], [6]"],
        ],
        "Comparison of existing approaches with the proposed system",
    )

    H(doc, "2.3 Key Technologies & Architectural Patterns", 2)
    bullet(doc, "Client–server SPA with REST for commands/queries and WebSockets for live fan-out [2], [10].")
    bullet(doc, "Document database (MongoDB/Mongoose) for flexible trip and location documents [13].")
    bullet(doc, "RBAC permission matrix mapped from role → permissions [6].")
    bullet(doc, "Side-car ML microservice so inference does not own accounts or payments [4], [5].")
    bullet(doc, "Defense in depth: helmet, rate-limited login, Zod validation, CORS locked to FRONTEND_URL [8].")
    P(doc, "", after=8)

    # ===================== CHAPTER 3 =====================
    H(doc, "Chapter 3: PROBLEM DEFINITION", 1)
    H(doc, "3.1 Core Problem Statement", 2)
    P(
        doc,
        f"The core problem is the lack of a unified, authenticated digital system for {UNI} campus bus "
        f"operations that simultaneously supports provisioning, live tracking, ETA assistance, fee-aware "
        f"boarding and managerial analytics [1]. Without it, stakeholders operate on incomplete, delayed "
        f"information.",
        first=True,
        after=10,
    )

    H(doc, "3.2 Sub-Problems & Module Mapping", 2)
    T(
        doc,
        ["Sub-problem", "Module"],
        [
            ["Unauthorized actions after login", "Auth + RBAC middleware"],
            ["Fleet/timetable setup & conflicts", "Transport (buses, routes, drivers, trips)"],
            ["Where is the bus now?", "Tracking + Live map + Socket.IO"],
            ["When might it arrive?", "ETA ML service + Express glue"],
            ["Who may board / is the bus full?", "Fees + boarding token/verify"],
            ["Did the bus leave the corridor?", "Deviation incidents + alerts"],
            ["How is the fleet performing?", "Analytics KPIs/charts/CSV"],
            ["How are users informed?", "Notifications + Alerts UI"],
        ],
        "Sub-problems mapped to implemented modules",
    )

    H(doc, "3.3 System Constraints & Operational Boundaries", 2)
    bullet(doc, "Zero dedicated tracker hardware — GPS from HTML5 Geolocation only [1], [9].")
    bullet(doc, "Phone GPS demos require HTTPS (ngrok) because browsers block insecure origins [9].")
    bullet(doc, "Demo route R-CAMPUS geometry is synthetic campus-area data, not official LGU GIS [5].")
    bullet(doc, "ETA training currently uses synthetic development data until real LGU datasets exist [4], [7].")
    bullet(doc, "Payment gateway and external LLM RAG are optional / not configured [5].")
    P(doc, "", after=8)

    # ===================== CHAPTER 4 =====================
    H(doc, "Chapter 4: SOFTWARE REQUIREMENT SPECIFICATION (SRS)", 1)
    P(
        doc,
        "This chapter consolidates requirements from our project SRS [1] and the implemented codebase. "
        "Priorities: High = must for demo/viva; Medium = important analytics/ops; Low = future expansion.",
        first=True,
        after=8,
    )

    H(doc, "4.1 Functional Requirements", 2)
    T(
        doc,
        ["ID", "Requirement", "Priority"],
        [
            ["FR-A01", "Email/password login; set auth + CSRF cookies", "High"],
            ["FR-A02", "Logout; reject DISABLED accounts", "High"],
            ["FR-A03", "Provision users within creatable role sets", "High"],
            ["FR-T01", "Manage buses (capacity, status)", "High"],
            ["FR-T02", "Manage routes and ordered stops", "High"],
            ["FR-T03", "Driver profiles linked to DRIVER users", "High"],
            ["FR-T04", "Create trips; reject overlapping assignments", "High"],
            ["FR-T05", "Start/complete/cancel with legal transitions", "High"],
            ["FR-L01", "Driver posts GPS for own IN_PROGRESS trip", "High"],
            ["FR-L02", "Authorized live view; stale threshold", "High"],
            ["FR-L03", "Route deviation incident creation", "Medium"],
            ["FR-E01", "ETA predict; show model vs fallback source", "Medium"],
            ["FR-F01", "Fee records; student own-fee view", "High"],
            ["FR-B01", "Issue short-lived boarding token/QR", "High"],
            ["FR-B02", "Verify token; capacity & eligibility checks", "High"],
            ["FR-N01", "In-app notifications read/mark", "Medium"],
            ["FR-C01", "FAQ assistant for non-driver roles", "Low"],
            ["FR-S01", "Health/status for MongoDB, ML, Maps key", "High"],
        ],
        "Functional requirements",
    )

    H(doc, "4.2 Non-Functional Requirements", 2)
    T(
        doc,
        ["ID", "Requirement", "Approach"],
        [
            ["NFR-01", "Security", "HttpOnly JWT, CSRF, helmet, rate limit [8]"],
            ["NFR-02", "Authorization integrity", "Server ROLE_PERMISSIONS checks [6]"],
            ["NFR-03", "Honesty of integrations", "Unavailable Maps/payment/LLM labelled [5]"],
            ["NFR-04", "Maintainability", "TS monorepo, /docs, seed script"],
            ["NFR-05", "Testability", "Vitest server; pytest ML smoke"],
            ["NFR-06", "Usability", "Role-filtered nav; demo accounts"],
            ["NFR-07", "Browser support", "Modern Chromium/Firefox/Edge/Safari [1]"],
        ],
        "Non-functional requirements",
    )

    H(doc, "4.3 Hardware & Software Requirements", 2)
    T(
        doc,
        ["Category", "Requirement"],
        [
            ["Client device", "Smartphone/laptop with GPS-capable browser for drivers"],
            ["OS (dev)", "Windows 10/11 (team development environment)"],
            ["Node.js", ">= 18 (engines); Node 20 used in practice"],
            ["Python", "3.10+ venv for ml-service"],
            ["MongoDB", "Local 27017 or Atlas-compatible URI [13]"],
            ["Optional", "ngrok HTTPS; Google Maps JS API key [11]"],
        ],
        "Hardware and software requirements",
    )
    IMG(doc, GRAPHS / "graph_ports.png", "Local development service ports used by the monorepo")

    H(doc, "4.4 Use-Case Descriptions", 2)
    T(
        doc,
        ["Field", "Detail"],
        [
            ["ID", "UC-01 Login"],
            ["Actor", "Any ACTIVE user"],
            ["Flow", "POST /api/auth/login → cookies set → Overview"],
            ["Exceptions", "AUTH_FAILED; disabled account"],
        ],
        "Use case UC-01 Login",
    )
    T(
        doc,
        ["Field", "Detail"],
        [
            ["ID", "UC-02 Start trip"],
            ["Actor", "DRIVER"],
            ["Flow", "My trips → Start → IN_PROGRESS → geolocation watch"],
            ["Postcondition", "Live consumers can see trip; notifications may fire"],
        ],
        "Use case UC-02 Start trip",
    )
    T(
        doc,
        ["Field", "Detail"],
        [
            ["ID", "UC-03 Boarding token"],
            ["Actor", "STUDENT_STAFF"],
            ["Flow", "Boarding pass → select DEMO-TRIP-1 → Generate token/QR"],
            ["Exceptions", "INELIGIBLE fee status"],
        ],
        "Use case UC-03 Boarding token",
    )
    T(
        doc,
        ["Field", "Detail"],
        [
            ["ID", "UC-04 Verify boarding"],
            ["Actor", "DRIVER / manager / admin"],
            ["Flow", "Scan boarding → verify token → passengerCount++"],
            ["Exceptions", "TOKEN_EXPIRED, TOKEN_USED, CAPACITY_FULL, DUPLICATE_BOARDING"],
        ],
        "Use case UC-04 Verify boarding",
    )
    T(
        doc,
        ["Field", "Detail"],
        [
            ["ID", "UC-05 Live map"],
            ["Actor", "Manager/admin/student (driver: own trip)"],
            ["Flow", "GET /tracking/live + Socket.IO updates → Leaflet marker"],
        ],
        "Use case UC-05 Live map",
    )

    # ===================== CHAPTER 5 =====================
    H(doc, "Chapter 5: METHODOLOGY", 1)
    H(doc, "5.1 Development Methodology & Process", 2)
    P(
        doc,
        "Development followed an incremental module process documented under /docs: foundation → auth → "
        "transport → tracking/ETA → fees/boarding → analytics → final audit [5], [7]. After each slice we "
        "validated with demo logins before moving on. This is closer to iterative delivery than a single "
        "waterfall pass, while remaining realistic for a two-member FYP team.",
        first=True,
        after=8,
    )
    T(
        doc,
        ["Slice", "Deliverable"],
        [
            ["1", "Env validation, /api/health, UI shell"],
            ["2", "Cookies, CSRF, RBAC, provisioning, audit"],
            ["3", "Buses, routes/stops, drivers, trips, conflicts"],
            ["4", "GPS, sockets, deviations, ML ETA"],
            ["5", "Fees, tokens, verify, capacity"],
            ["6", "Analytics, notifications, assistant rules"],
            ["7", "Scenario audit + documentation"],
        ],
        "Development slices and deliverables",
    )

    H(doc, "5.2 Tools, Frameworks & Technologies Used", 2)
    T(
        doc,
        ["Layer", "Technology"],
        [
            ["Frontend", "React 19, Vite 6, TypeScript, Tailwind 4, React Router 7, Socket.IO client, Recharts, Leaflet, qrcode.react [2], [11]"],
            ["Backend", "Express 4, Mongoose 8, Socket.IO, JWT, bcryptjs, Zod, Helmet, express-rate-limit [3], [8], [10]"],
            ["ML", "FastAPI, Uvicorn, scikit-learn, pandas, numpy, joblib [4]"],
            ["DB", "MongoDB [13]"],
            ["Quality", "Vitest, pytest, Prettier"],
        ],
        "Tools, frameworks and technologies used",
    )

    H(doc, "5.3 Architectural Approach & Design Strategy", 2)
    P(
        doc,
        "Design strategy: keep business rules in Express; treat ML as a replaceable inference service; "
        "never trust browser-sent roles; show honest unavailable states for missing keys [5], [6]. "
        "Realtime location uses Socket.IO rooms after authenticated cookie handshake [10].",
        first=True,
        after=12,
    )

    # ===================== CHAPTER 6 =====================
    H(doc, "Chapter 6: DETAILED DESIGN AND ARCHITECTURE", 1)
    H(doc, "6.1 System Architecture", 2)

    H(doc, "6.1.1 Architectural Design Approach", 3)
    P(
        doc,
        "We selected a layered client–server architecture with a side ML process. This matches the SRS "
        "product perspective (MERN-style web stack + Python AI microservice) [1], [3], [4]. Separation "
        "prevents the ML container from mutating fees or user passwords.",
        first=True,
        after=8,
    )

    H(doc, "6.1.2 High-Level System Architecture Design", 3)
    P(
        doc,
        "High-level components: React portals (student/manager/driver views), Express core (auth, "
        "geofencing/deviation logic, notifications), Socket.IO gateway, MongoDB, FastAPI ETA unit [1].",
        first=True,
        after=6,
    )
    IMG(doc, SRS / "01-architecture.jpg", "High-level system architecture (from project SRS) [1]")
    IMG(doc, ASSETS / "architecture.png", "Simplified runtime architecture of the implemented monorepo")
    IMG(doc, SRS / "04-architecture-alt.jpg", "Alternate architecture view from project SRS [1]")

    H(doc, "6.1.3 Subsystem Architecture & Decomposition", 3)
    T(
        doc,
        ["Subsystem", "Responsibility"],
        [
            ["Auth & users", "Login, cookies, CSRF, provisioning, roles"],
            ["Transport", "Buses, routes, stops, drivers, trips"],
            ["Tracking", "GPS ingest, live view, deviations, ETA glue"],
            ["Fees & boarding", "Fee records, tokens, verify, capacity"],
            ["Analytics", "KPIs, charts, CSV, metric definitions"],
            ["Notifications / FAQ", "Alerts; FAQ assistant (non-driver)"],
            ["ML ETA", "Train/select/predict remaining travel time"],
        ],
        "Subsystem decomposition",
    )
    IMG(doc, GRAPHS / "graph_rbac.png", "RBAC permission counts by role from roles.ts")

    H(doc, "6.2 Detailed System Design", 2)
    H(doc, "6.2.1 Component Classification & Definition", 3)
    P(
        doc,
        "Components are classified as: presentation (React pages), application services (Express "
        "controllers/services), persistence (Mongoose models), realtime brokers (Socket.IO), and inference "
        "(FastAPI eta_model). Trip is the central operational aggregate linking bus, route, driver and "
        "location [1], [13].",
        first=True,
        after=8,
    )

    H(doc, "6.2.2 System Responsibilities & Constraints", 3)
    bullet(doc, "Express owns permissions, trip transitions, capacity and fee eligibility [5].")
    bullet(doc, "ML must not change accounts, payments or trip assignment [5].")
    bullet(doc, "Drivers may verify boarding only for assigned trips.")
    bullet(doc, "Public self-registration for admin/manager is unavailable [1], [6].")

    H(doc, "6.2.3 Subsystem Composition & Interactions", 3)
    P(
        doc,
        "Driver location posts update Trip.lastLocation and emit socket events consumed by Live map. "
        "Boarding verify conditionally increments passengerCount. Trip start notifies managers/admins/"
        "students; assignment notifies drivers [7].",
        first=True,
        after=8,
    )
    IMG(doc, GRAPHS / "graph_trip_states.png", "Implemented trip state transition paths")

    H(doc, "6.2.4 Interface & Resource Specifications", 3)
    T(
        doc,
        ["Interface", "Specification"],
        [
            ["REST API", "Base /api on port 4000; Zod-validated bodies [3]"],
            ["Socket.IO", "Path /socket.io; cookie auth [10]"],
            ["ML HTTP", "http://localhost:8000 health/predict/train/evaluation [4]"],
            ["MongoDB", "URI mongodb://127.0.0.1:27017/lgu_smart_ai_bus (local demo) [13]"],
            ["Maps UI", "Leaflet/OSM tiles; optional Google key [11]"],
        ],
        "Interface and resource specifications",
    )

    H(doc, "6.2.10 Subsystem Design Diagrams (UML Diagrams)", 3)
    P(
        doc,
        "Diagrams below are taken from the project SRS document prepared for this FYP [1]. UI "
        "screenshots were captured from the running implementation.",
        first=True,
        after=8,
    )
    P(doc, "Use Case Diagram", bold=True, after=4)
    IMG(doc, SRS / "02-usecase.jpg", "Use Case Diagram [1]")
    P(doc, "Entity-Relationship (ER) Diagram", bold=True, after=4)
    IMG(doc, SRS / "03-er-diagram.jpg", "Entity-Relationship (ER) Diagram [1]")
    P(doc, "System Architectural Diagram", bold=True, after=4)
    IMG(doc, SRS / "01-architecture.jpg", "System Architectural Diagram (SRS) [1]")
    P(doc, "Activity Diagram", bold=True, after=4)
    IMG(doc, SRS / "07-activity.jpg", "Activity Diagram — tracking and boarding streams [1]")
    P(doc, "Sequence Diagram", bold=True, after=4)
    IMG(doc, SRS / "05-sequence-eta.jpg", "Sequence Diagram — coordinate streaming and ML ETA loop [1]")
    IMG(doc, SRS / "11-sequence-alt.jpg", "Additional Sequence Diagram from project SRS [1]")
    P(doc, "Component Diagram", bold=True, after=4)
    IMG(doc, SRS / "04-architecture-alt.jpg", "Component / architecture topology view [1]")
    P(doc, "State Machine Diagram", bold=True, after=4)
    IMG(doc, SRS / "08-state-machine.jpg", "State Machine Diagram — driver shift/tracking lifecycle [1]")
    P(doc, "Class Diagram", bold=True, after=4)
    IMG(doc, SRS / "06-class-diagram.jpg", "Class Diagram [1]")
    IMG(doc, SRS / "12-class-alt.jpg", "Extended Class / domain view [1]")
    P(doc, "Data Flow Diagram (DFD)", bold=True, after=4)
    IMG(doc, SRS / "09-dfd.jpg", "Data Flow Diagram [1]")
    P(doc, "Database Diagram", bold=True, after=4)
    IMG(doc, SRS / "10-database.jpg", "Database / collection relationship diagram [1]")

    P(doc, "Implementation UI screenshots", bold=True, after=4)
    IMG(doc, ASSETS / "01-login.png", "Login page (implemented UI)")
    IMG(doc, ASSETS / "02-manager-overview.png", "Transport Manager overview navigation (implemented UI)")
    IMG(doc, ASSETS / "04-manager-live-map.png", "Live tracking map using Leaflet/OSM (implemented UI)")
    IMG(doc, ASSETS / "05-student-boarding.png", "Student boarding pass page (implemented UI)")
    IMG(doc, ASSETS / "03-manager-analytics.png", "Analytics page entry (implemented UI)")

    # ===================== CHAPTER 7 =====================
    H(doc, "Chapter 7: IMPLEMENTATION AND TESTING", 1)
    H(doc, "7.1 Development Environment & Setup", 2)
    P(
        doc,
        "Local setup follows HANDOFF.md: Node install, MongoDB service, Python venv for ml-service, "
        ".env files from examples, npm run seed:demo -w server, then npm run dev [5], [7]. Recommended "
        "client env uses VITE_API_BASE_URL=/api and empty VITE_SOCKET_URL for tunnel-friendly sockets.",
        first=True,
        after=8,
    )
    T(
        doc,
        ["Role", "Email", "Demo password"],
        [
            ["SYSTEM_ADMIN", "admin@lgu.edu.pk", "change-me-now-please"],
            ["TRANSPORT_MANAGER", "manager@lgu.edu.pk", "ManagerPass12!"],
            ["DRIVER", "driver@lgu.edu.pk", "DriverPass12!"],
            ["STUDENT_STAFF", "student@lgu.edu.pk", "StudentPass12!"],
        ],
        "Demo accounts created by seed:demo (testing only)",
    )

    H(doc, "7.2 Core Functional Modules & Code Implementation", 2)
    T(
        doc,
        ["Module", "Key paths", "Behavior"],
        [
            ["Auth", "server/src/routes/authRoutes.ts", "Login/logout/me; cookie session [6]"],
            ["Transport", "transportRoutes + tripService", "CRUD + conflict + transitions"],
            ["Tracking", "trackingRoutes + LiveMap.tsx", "GPS ingest; Leaflet live map [11]"],
            ["ETA", "ml-service/app/services/eta_model.py", "Train/select/predict [4]"],
            ["Fees/Boarding", "feeRoutes + boardingService", "Hash tokens; capacity lock"],
            ["Analytics", "analyticsRoutes", "KPIs/charts/CSV"],
            ["Notifications", "notificationRoutes", "Per-user alerts"],
            ["Assistant", "chatbotService", "FAQ; blocked for DRIVER"],
        ],
        "Core functional modules and implementation locations",
    )
    P(
        doc,
        "Coding conventions: TypeScript across client/server; Zod at HTTP edges; Mongoose enums for "
        "states/roles; services hold business rules; React pages stay thin API consumers [2], [3].",
        first=True,
        after=8,
    )

    H(doc, "7.3 System Testing Strategy & Test Cases", 2)
    P(
        doc,
        "Strategy combines automated unit/integration tests with manual end-to-end scenarios from "
        "docs/final-audit.md [7].",
        first=True,
        after=6,
    )
    T(
        doc,
        ["Case", "Steps", "Expected"],
        [
            ["TC-01", "Login as student", "STUDENT_STAFF navigation visible"],
            ["TC-02", "seed:demo; driver My trips", "DEMO-TRIP-1 SCHEDULED"],
            ["TC-03", "Driver Start trip + allow GPS", "Live map can show IN_PROGRESS"],
            ["TC-04", "Student token → driver verify", "Accepted; count increments"],
            ["TC-05", "Driver POST /api/chat", "HTTP 403 / UI hidden"],
            ["TC-06", "Open Status page", "MongoDB+ML Ready; Maps may be Unavailable"],
            ["TC-07", "Overlap trip create", "ASSIGNMENT_CONFLICT / 409"],
        ],
        "Representative manual test cases",
    )
    T(
        doc,
        ["Audit scenario", "Status", "Notes"],
        [
            ["A Transport setup", "Covered", "Users, buses, routes, drivers, trips"],
            ["B Live trip", "Covered", "GPS, socket, stale, deviation, complete"],
            ["C ETA", "Covered", "ML or fallback; UI source label"],
            ["D Fees/boarding", "Covered", "Tokens, verify, capacity, duplicates"],
            ["E Analytics", "Covered", "KPIs, charts, CSV"],
        ],
        "End-to-end scenario coverage from final audit [7]",
    )
    IMG(doc, GRAPHS / "graph_scenario_coverage.png", "Graph of end-to-end scenario coverage results")

    H(doc, "7.4 Evaluation of Accuracy, Performance & Scalability", 2)
    P(
        doc,
        "Accuracy: boarding verify rejects expired/used/wrong-trip tokens; ETA path exposes model_ready "
        "and evaluation metadata, with synthetic-data caveat [4], [7]. Performance: single-machine demo "
        "sustains concurrent client/server/ML processes; Socket.IO updates are event-driven rather than "
        "busy polling [10]. Scalability: horizontal scale would require sticky sessions or a Socket.IO "
        "adapter and managed MongoDB; not load-tested at hundreds of concurrent drivers in this FYP "
        "window [7].",
        first=True,
        after=12,
    )

    # ===================== CHAPTER 8 =====================
    H(doc, "Chapter 8: RESULTS AND DISCUSSION", 1)
    H(doc, "8.1 Functional Verification & Observed Results", 2)
    T(
        doc,
        ["Capability", "Observed result"],
        [
            ["Auth/RBAC", "Role menus differ; forbidden APIs return 403"],
            ["Transport", "Managers create/list fleet; conflicts rejected"],
            ["Live tracking", "Works with IN_PROGRESS + GPS permission"],
            ["ETA", "ML health model_ready; fallback documented"],
            ["Boarding", "Token issue + verify path confirmed"],
            ["Notifications", "Seed + lifecycle events populate Alerts"],
            ["Assistant", "Available to admin/manager/student; not driver"],
            ["Status page", "MongoDB/ML Ready; Google Maps key Unavailable until configured"],
        ],
        "Functional verification results",
    )

    H(doc, "8.2 Performance Analysis & Security Evaluation", 2)
    P(
        doc,
        "Security evaluation against the audit checklist [7], [8]: HttpOnly cookies; CSRF on mutations; "
        "helmet; login rate limit; generic auth failures; Zod validation; CORS credentials locked to "
        "FRONTEND_URL; Socket.IO authorization; secrets kept in .env (not committed).",
        first=True,
        after=8,
    )
    bullet(doc, "No password hashes returned in API user objects.")
    bullet(doc, "Boarding tokens stored as SHA-256 hashes with TTL and single-use flags.")
    bullet(doc, "Capacity-safe boarding via conditional passengerCount update.")

    H(doc, "8.3 System Limitations & Operational Constraints", 2)
    bullet(doc, "ETA learns from synthetic rows until real LGU datasets are supplied [4], [7].")
    bullet(doc, "Google Maps key optional; live map uses OSM/Leaflet [11].")
    bullet(doc, "Payment gateway not integrated; fees managed manually [5].")
    bullet(doc, "External LLM RAG not configured; FAQ assistant only [1], [5].")
    bullet(doc, "Demo geometry/stop names are placeholders pending official GIS [5].")
    bullet(doc, "Large-scale load/perf testing was outside the FYP schedule [7].")
    P(doc, "", after=8)

    # ===================== CHAPTER 9 =====================
    H(doc, "Chapter 9: CONCLUSION AND FUTURE WORK", 1)
    H(doc, "9.1 Project Conclusion", 2)
    P(
        doc,
        f"{TITLE} meets the stated aim of providing {UNI} with a practical, role-based web platform for "
        f"campus bus monitoring and management. The implemented stack covers authentication, fleet "
        f"provisioning, live GPS, ETA assistance, fee-aware boarding, analytics and notifications, with "
        f"server-side authorization as the source of truth [1], [5], [6]. Within demo-data limits, audit "
        f"scenarios A–E are executable for viva demonstration [7].",
        first=True,
        after=10,
    )

    H(doc, "9.2 Recommendations & Future Enhancements", 2)
    bullet(doc, "Train ETA on real LGU GPS/trip logs and republish /evaluation metrics [4].")
    bullet(doc, "Replace Stop 1–4 placeholders with official stop names and polylines.")
    bullet(doc, "Add payment gateway if university policy requires online fee collection.")
    bullet(doc, "Deploy on stable HTTPS to reduce reliance on temporary ngrok URLs [9].")
    bullet(doc, "Optionally enable Google Maps styling where OSM is insufficient [11].")
    bullet(doc, "If approved, replace FAQ assistant with a properly configured RAG pipeline — do not fake LLM readiness [1], [5].")
    P(doc, "", after=12)

    # ===================== REFERENCES =====================
    H(doc, "References", 1)
    refs = [
        f"[1] M. Haider and M. Ali, “Software Requirements Specification for Smart AI Bus Monitoring System,” FYP SRS, {DEPT}, {UNI}, 2026.",
        f"[2] Meta Platforms, “React documentation,” https://react.dev/ (accessed 2026).",
        f"[3] OpenJS Foundation, “Express.js documentation,” https://expressjs.com/ (accessed 2026).",
        f"[4] scikit-learn developers, “scikit-learn User Guide,” https://scikit-learn.org/stable/user_guide.html (accessed 2026).",
        f"[5] LGU Smart AI Bus project documentation (architecture.md, business-rules.md, HANDOFF.md), repository {REPO}.",
        f"[6] NIST, “Guide to Attribute Based Access Control (ABAC) / related RBAC practices,” NIST SP 800-162 overview materials; RBAC enforced in server/src/types/roles.ts of this project.",
        f"[7] LGU Smart AI Bus, “Phase 9 final audit notes,” docs/final-audit.md, repository {REPO}, 2026.",
        f"[8] OWASP, “Cross-Site Request Forgery Prevention Cheat Sheet,” https://cheatsheetseries.owasp.org/ (accessed 2026).",
        f"[9] MDN Web Docs, “Geolocation API,” https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API (accessed 2026).",
        f"[10] Socket.IO, “Documentation,” https://socket.io/docs/v4/ (accessed 2026).",
        f"[11] Leaflet, “Documentation,” https://leafletjs.com/reference.html (accessed 2026).",
        f"[12] L. Breiman, “Random Forests,” Machine Learning, vol. 45, pp. 5–32, 2001.",
        f"[13] MongoDB Inc., “MongoDB Manual,” https://www.mongodb.com/docs/manual/ (accessed 2026).",
        f"[14] FastAPI project, “FastAPI documentation,” https://fastapi.tiangolo.com/ (accessed 2026).",
        f"[15] Vite team, “Vite guide,” https://vitejs.dev/guide/ (accessed 2026).",
    ]
    for r in refs:
        P(doc, r, size=11, after=6)

    P(
        doc,
        "Note: Fill remaining signature dates and External Examiner name on the title pages before "
        "hard-binding. Refresh Table of Contents, List of Tables and List of Figures in Microsoft Word "
        "(Ctrl+A → F9) if you convert captions to Word Caption fields later.",
        italic=True,
        after=8,
    )

    fill_lists(doc)
    return doc


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    doc = build()
    doc.save(OUT)
    print("Wrote", OUT, "tables", TN, "figures", FN)
    try:
        doc.save(OUT_CAPTIONS)
        print("Wrote", OUT_CAPTIONS)
    except Exception as e:
        print("captions save fail", e)
    for dest in (OUT_DOCS,):
        try:
            shutil.copy2(OUT, dest)
            print("Copied", dest)
        except Exception as e:
            alt = dest.with_name(dest.stem + "_NEW.docx")
            shutil.copy2(OUT, alt)
            print("Locked; wrote", alt, e)


if __name__ == "__main__":
    main()
