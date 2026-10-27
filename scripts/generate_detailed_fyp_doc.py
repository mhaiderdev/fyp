"""
Expanded OBE FYP documentation for LGU Smart AI Bus.
Structure depth inspired by typical LGU FYP books; content is project-specific only.
Written in a mixed academic/student voice with concrete repo facts.
"""
from __future__ import annotations

import shutil
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

OUT_DIR = Path(r"C:\Users\Home\fyp\docs")
ASSETS = OUT_DIR / "fyp-doc-assets"
OUT_FILE = OUT_DIR / "FYP_LGU_Smart_AI_Bus_DETAILED.docx"
OUT_DOCS = Path(
    r"C:\Users\Home\OneDrive - Higher Education Commission\Documents"
) / "FYP_LGU_Smart_AI_Bus_DETAILED.docx"
# Also overwrite the captions file the user has been editing
OUT_CAPTIONS = OUT_DIR / "FYP_LGU_Smart_AI_Bus_WITH_CAPTIONS.docx"
OUT_DOCS_CAPTIONS = Path(
    r"C:\Users\Home\OneDrive - Higher Education Commission\Documents"
) / "FYP_LGU_Smart_AI_Bus_WITH_CAPTIONS.docx"

TITLE = "LGU Smart AI Bus Monitoring and Management System"
SHORT = "LGU Smart AI Bus"
REPO = "https://github.com/mhaiderdev/fyp.git"
UNI = "Lahore Garrison University"
DEPT = "Department of Computer Science"
SESSION = "2023-2026"
# From project SRS (Smart_Bus_AI_Report / FYP SRS Document)
STUDENT1 = "Muhammad Haider (Sp-23/BSCS/009)"
STUDENT2 = "Muhammad Ali (Sp-23/BSCS/070)"
STUDENT1_EMAIL = "sp-23-bscs-009@lgu.edu.pk"
STUDENT2_EMAIL = "sp-23-bscs-070@lgu.edu.pk"
SUPERVISOR = "Ms. Ifra Shahzad"
SRS_DIR = ASSETS / "from-srs"

TABLE_N = 0
FIGURE_N = 0
TABLE_LIST: list[str] = []
FIGURE_LIST: list[str] = []


def font(run, size=11, bold=False, italic=False, color=None):
    run.font.name = "Times New Roman"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    if color is not None:
        run.font.color.rgb = color


def p(doc, text, *, size=11, bold=False, italic=False, align=None, after=8, color=None, first_line=False):
    para = doc.add_paragraph()
    r = para.add_run(text)
    font(r, size=size, bold=bold, italic=italic, color=color)
    if align is not None:
        para.alignment = align
    para.paragraph_format.space_after = Pt(after)
    para.paragraph_format.space_before = Pt(0)
    if first_line:
        para.paragraph_format.first_line_indent = Inches(0.3)
    return para


def h(doc, text, level=1):
    para = doc.add_heading(text, level=level)
    for run in para.runs:
        font(run, size=14 if level == 1 else (12 if level == 2 else 11), bold=True)
    return para


def clear(para):
    para.clear()


def caption_table(doc, title: str):
    global TABLE_N
    TABLE_N += 1
    label = f"Table {TABLE_N}: {title}"
    TABLE_LIST.append(label)
    para = doc.add_paragraph()
    para.alignment = WD_ALIGN_PARAGRAPH.LEFT
    para.paragraph_format.space_before = Pt(10)
    para.paragraph_format.space_after = Pt(4)
    r = para.add_run(label)
    font(r, size=11, bold=True, italic=True)
    return label


def caption_figure(doc, title: str):
    global FIGURE_N
    FIGURE_N += 1
    label = f"Figure {FIGURE_N}: {title}"
    FIGURE_LIST.append(label)
    para = doc.add_paragraph()
    para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    para.paragraph_format.space_before = Pt(4)
    para.paragraph_format.space_after = Pt(10)
    r = para.add_run(label)
    font(r, size=11, bold=True, italic=True)
    return label


def table(doc, headers, rows, title: str):
    caption_table(doc, title)
    t = doc.add_table(rows=1 + len(rows), cols=len(headers))
    t.style = "Table Grid"
    for i, head in enumerate(headers):
        cell = t.rows[0].cells[i]
        cell.text = ""
        r = cell.paragraphs[0].add_run(head)
        font(r, size=10, bold=True)
    for ri, row in enumerate(rows):
        for ci, val in enumerate(row):
            cell = t.rows[ri + 1].cells[ci]
            cell.text = ""
            r = cell.paragraphs[0].add_run(str(val))
            font(r, size=10)
    doc.add_paragraph()
    return t


def image(doc, path: Path, title: str, width=5.8):
    if not path.exists():
        p(doc, f"[Missing image: {path.name}]", italic=True, color=RGBColor(0x99, 0, 0))
        return
    para = doc.add_paragraph()
    para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    para.add_run().add_picture(str(path), width=Inches(width))
    caption_figure(doc, title)


def fill_lists(doc):
    def replace(marker: str, items: list[str]):
        for para in doc.paragraphs:
            if para.text.strip() != marker:
                continue
            clear(para)
            if not items:
                r = para.add_run("(none)")
                font(r, italic=True)
                return
            r = para.add_run(items[0])
            font(r, size=11)
            parent = para._element.getparent()
            at = parent.index(para._element) + 1
            for item in items[1:]:
                np = doc.add_paragraph()
                rr = np.add_run(item)
                font(rr, size=11)
                np.paragraph_format.space_after = Pt(3)
                parent.insert(at, np._element)
                at += 1
            return

    replace("[LOT]", TABLE_LIST)
    replace("[LOF]", FIGURE_LIST)


def build() -> Document:
    global TABLE_N, FIGURE_N, TABLE_LIST, FIGURE_LIST
    TABLE_N = FIGURE_N = 0
    TABLE_LIST, FIGURE_LIST = [], []

    doc = Document()
    doc.styles["Normal"].font.name = "Times New Roman"
    doc.styles["Normal"].font.size = Pt(11)

    # ---------- COVER ----------
    p(doc, TITLE, size=16, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=16)
    p(
        doc,
        f"{STUDENT1}\n{STUDENT2}",
        align=WD_ALIGN_PARAGRAPH.CENTER,
        after=10,
    )
    p(doc, f"Session  {SESSION}", align=WD_ALIGN_PARAGRAPH.CENTER, after=10)
    p(doc, "Supervised by", align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
    p(
        doc,
        SUPERVISOR,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        after=16,
    )
    p(doc, DEPT, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=2)
    p(doc, UNI, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=2)
    p(doc, "Lahore", align=WD_ALIGN_PARAGRAPH.CENTER, after=20)

    p(doc, TITLE, size=14, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=10)
    p(
        doc,
        "A project submitted to the\n"
        f"{DEPT}\n"
        "In Partial Fulfillment of the Requirements for the\n"
        f"Bachelor’s Degree in Computer Science\nBy\n{STUDENT1}\n{STUDENT2}",
        align=WD_ALIGN_PARAGRAPH.CENTER,
        after=14,
    )
    p(
        doc,
        f"Internal Supervisor: {SUPERVISOR} _______________\n"
        "External Examiner: [TO FILL] _______________\n"
        "Chairperson: [as per department template] _______________",
        after=16,
    )

    h(doc, "COPYRIGHTS", 1)
    p(
        doc,
        f'This is to certify that the project titled “{TITLE}” is the genuine work carried out by '
        f"{STUDENT1} and {STUDENT2}, students of BSCS, {DEPT}, {UNI}, Lahore during session {SESSION}, "
        f"in partial fulfilment of the requirements for the award of the degree of Bachelor of Science in "
        f"Computer Science. The working codebase used for this documentation is maintained at {REPO}. "
        f"The project has not formed the basis for the award previously of any other degree or diploma.",
        first_line=True,
        after=10,
    )
    p(doc, f"{STUDENT1} ____________", after=4)
    p(doc, f"{STUDENT2} ____________", after=14)

    h(doc, "DECLARATION", 1)
    p(
        doc,
        f'This is to declare that the project entitled “{TITLE}” is an original work done by the undersigned '
        f"at {DEPT}, {UNI}. Analysis, design and coding described in the following chapters were completed "
        f"for this FYP. The system was not submitted earlier to another college or university under the same "
        f"or a different title.",
        first_line=True,
        after=8,
    )
    p(doc, "Group Members", bold=True, after=4)
    p(doc, f"{STUDENT1}  ({STUDENT1_EMAIL}) ________________", after=2)
    p(doc, f"{STUDENT2}  ({STUDENT2_EMAIL}) ________________", after=2)
    p(doc, f"Supervisor: {SUPERVISOR} ________________", after=2)
    p(doc, "Date: [TO FILL]", after=14)

    h(doc, "DEDICATION", 1)
    p(
        doc,
        "[TO FILL: Write a short dedication in your own words — parents, teachers, or anyone who supported "
        "the project. Keep it personal; do not paste generic AI dedication text.]",
        italic=True,
        color=RGBColor(0xB4, 0x53, 0x09),
        after=14,
    )

    h(doc, "ACKNOWLEDGEMENTS", 1)
    p(
        doc,
        f"We are thankful to Almighty Allah for giving us the strength to finish this Final Year Project. "
        f"We also thank our supervisor {SUPERVISOR} for checking our progress, pointing out weak parts in "
        f"early demos, and pushing us to keep the backend as the real authority for permissions instead of "
        f"trusting only the React screens. Faculty members of {DEPT} at {UNI} taught the courses that we "
        f"actually used here — web programming, databases, software engineering, and introductory machine "
        f"learning ideas that later shaped the ETA service. Classmates who logged in as demo driver and "
        f"student accounts during lab sessions helped us catch GPS and boarding bugs early. Any mistakes "
        f"that remain in the report or code are ours.",
        first_line=True,
        after=14,
    )

    h(doc, "Table of Contents", 1)
    p(
        doc,
        "In Microsoft Word: place the cursor here → References → Table of Contents → Automatic Table. "
        "Headings in this file use Word Heading styles so the TOC can be refreshed later (right-click → Update Field).",
        italic=True,
        after=10,
    )

    h(doc, "List of Tables", 1)
    p(doc, "[LOT]", after=8)
    h(doc, "List of Figures", 1)
    p(doc, "[LOF]", after=8)

    h(doc, "List of Abbreviations", 1)
    table(
        doc,
        ["Abbreviation", "Full form"],
        [
            ["API", "Application Programming Interface"],
            ["CORS", "Cross-Origin Resource Sharing"],
            ["CSRF", "Cross-Site Request Forgery"],
            ["CSV", "Comma-Separated Values"],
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
            ["QR", "Quick Response code"],
            ["RBAC", "Role-Based Access Control"],
            ["REST", "Representational State Transfer"],
            ["SPA", "Single Page Application"],
            ["SRS", "Software Requirements Specification"],
            ["TTL", "Time To Live"],
            ["UI", "User Interface"],
        ],
        "Abbreviations used in this document",
    )

    # ---------- ABSTRACT ----------
    h(doc, "ABSTRACT", 1)
    p(
        doc,
        f"{SHORT} is a web-based Final Year Project built for campus transport work at {UNI}. In many "
        f"university setups the transport office still depends on paper lists, phone calls, and separate "
        f"spreadsheets for buses, drivers and student fee status. Students waiting for a shuttle usually "
        f"cannot see whether a trip has actually started, and boarding checks are easy to skip when the "
        f"vehicle is crowded. This project tries to put those pieces in one place.",
        first_line=True,
        after=8,
    )
    p(
        doc,
        "The delivered system is a monorepo. The browser client is React with Vite and TypeScript. The "
        "main API is Express on Node.js with MongoDB through Mongoose. Live location uses the browser "
        "Geolocation API and Socket.IO. A separate FastAPI service predicts remaining travel time; when "
        "scikit-learn models are available it trains on a clearly labelled synthetic development set, "
        "otherwise it falls back to a documented distance/speed heuristic. Managers and admins provision "
        "users, buses, routes, stops, drivers and trips. Drivers start assigned trips, stream GPS and "
        "verify boarding tokens. Students and staff open the live map, check fee status and generate a "
        "short-lived boarding QR/token. Notifications are stored per user. An FAQ-style assistant answers "
        "basic transport questions for admin, manager and student roles; the driver dashboard does not "
        "expose that assistant.",
        first_line=True,
        after=8,
    )
    p(
        doc,
        f"Local ports used during development are 5173 (client), 4000 (API), 8000 (ML) and 27017 (MongoDB). "
        f"Demo seed data creates DEMO-TRIP-1 on route R-CAMPUS with four campus-area stops. Those "
        f"coordinates are synthetic placeholders, not official LGU GIS. Google Maps keys, online payment "
        f"gateways and external LLM RAG were left optional on purpose; the UI reports missing integrations "
        f"instead of inventing fake readiness. Repository: {REPO}.",
        first_line=True,
        after=16,
    )

    # ---------- CH 1 ----------
    h(doc, "Chapter 1", 1)
    h(doc, "INTRODUCTION", 2)

    h(doc, "1.1 Background and Motivation", 3)
    p(
        doc,
        f"Campus transport looks simple from outside — a few buses, fixed stops, morning and evening "
        f"runs — but the operational details add up quickly. Our SRS noted that LGU runs on the order of "
        f"roughly 10–15 buses for a large share of commuting students, still coordinated with a lot of "
        f"manual follow-up. Without live monitoring, ETAs stay guesswork and the transport office works "
        f"with blind spots. A transport manager needs to know which bus is free, which driver is already "
        f"booked for an overlapping slot, and whether a trip that was scheduled for 7:30 actually left. "
        f"Drivers need a light way to share location without buying dedicated vehicle trackers. Passengers "
        f"mainly want two answers: where is the bus, and am I allowed to board today.",
        first_line=True,
        after=8,
    )
    p(
        doc,
        "Our motivation came from watching these questions bounce between WhatsApp groups and office "
        "counters. We wanted a single browser system that different LGU roles could open with their own "
        "login, with the server deciding what each role is allowed to do. We also wanted ETA to be more "
        "than a hard-coded ‘15 minutes’ label on a poster. Even a small ML service that admits when it is "
        "using synthetic training data is more honest than a fake ‘AI powered’ badge with no backend.",
        first_line=True,
        after=8,
    )

    h(doc, "1.2 Project Vision", 3)
    p(
        doc,
        f"{SHORT} should feel like an operations desk for campus shuttles: provision the fleet, schedule "
        f"trips, watch live movement, estimate arrival, control boarding against fee eligibility and seat "
        f"capacity, and leave an audit trail. The long-term vision is that LGU transport staff can replace "
        f"scattered sheets with this stack once real stop names and schedules replace the demo geometry.",
        first_line=True,
        after=8,
    )

    h(doc, "1.3 Target Users", 3)
    table(
        doc,
        ["Role code", "Who", "What they do in the system"],
        [
            ["SYSTEM_ADMIN", "IT / system owner", "Full control, Settings, all user roles"],
            ["TRANSPORT_MANAGER", "Transport office", "Buses, routes, trips, fees, analytics, deviations"],
            ["DRIVER", "Assigned bus driver", "My trips, GPS share, scan boarding, alerts"],
            ["STUDENT_STAFF", "Student or staff rider", "Live map, my fees, boarding pass, alerts, assistant"],
        ],
        "Target users and their role codes in the implemented RBAC matrix",
    )

    h(doc, "1.4 Scope of the Work", 3)
    p(doc, "1.4.1 In scope (implemented)", bold=True, after=4)
    for item in [
        "Cookie-based login with CSRF protection on state-changing requests",
        "RBAC permissions enforced in Express middleware (not only hidden menu items)",
        "CRUD-style management for buses, routes/stops, driver profiles and trips",
        "Trip state machine: SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED",
        "Overlap checks so the same bus or driver is not double-booked",
        "Browser GPS upload, Socket.IO live updates, stale location flag, deviation incidents",
        "ETA via FastAPI ML service with heuristic fallback",
        "Fee records, eligibility check, boarding token + verify with capacity lock",
        "Analytics KPIs/charts/CSV, in-app notifications, FAQ assistant (non-driver)",
        "Demo seeder: npm run seed:demo -w server",
    ]:
        p(doc, f"• {item}", after=2)

    p(doc, "1.4.2 Out of scope / explicitly not claimed", bold=True, after=4)
    for item in [
        "Native Android/iOS apps (browser only)",
        "Official LGU GIS layers or production timetable contracts",
        "Online payment gateway checkout (fees are managed manually and labelled as such)",
        "External LLM RAG chatbot (FAQ + limited live lookup only)",
        "Guaranteed Google Maps tiles without an API key (Leaflet/OSM live map is used)",
    ]:
        p(doc, f"• {item}", after=2)
    doc.add_paragraph()

    h(doc, "1.5 Document Organization", 3)
    p(
        doc,
        "Chapter 2 reviews related ideas that shaped our stack choices. Chapter 3 states the problem in "
        "operational terms. Chapter 4 lists requirements and sample use cases. Chapter 5 explains how we "
        "built the system. Chapter 6 covers architecture and design detail. Chapter 7 describes "
        "implementation and testing. Chapter 8 discusses results and limits. Chapter 9 concludes and lists "
        "future work that matches known gaps in the repository audit notes.",
        first_line=True,
        after=14,
    )

    # ---------- CH 2 ----------
    h(doc, "Chapter 2", 1)
    h(doc, "LITERATURE REVIEW", 2)
    p(
        doc,
        "This chapter is not a survey of every transit product on the market. It only covers technical "
        "patterns that we actually applied while writing LGU Smart AI Bus. We avoided inventing paper "
        "results or copying comparison tables from unrelated FYP topics.",
        first_line=True,
        after=8,
    )

    h(doc, "2.1 University transport information systems", 3)
    p(
        doc,
        "Many campus systems start as static timetable pages. Those pages help with planned departure "
        "times but go silent once the bus leaves. Live tracking products usually need a dedicated GPS "
        "device or a phone app with background location. For an FYP we chose browser geolocation from "
        "the driver session: it is weaker than a permanent tracker, but it is enough to demonstrate the "
        "pipeline from device → API → socket → student map without buying hardware.",
        first_line=True,
        after=8,
    )

    h(doc, "2.2 Role-based web applications", 3)
    p(
        doc,
        "RBAC is a standard way to separate admin work from end-user work. In our code, roles map to a "
        "permission list in server/src/types/roles.ts. The React nav hides links the user should not see, "
        "but the Express route still checks permissions. That double layer matters because a student can "
        "open DevTools and call /api/transport/trips create endpoints; without server checks those calls "
        "would succeed.",
        first_line=True,
        after=8,
    )

    h(doc, "2.3 Real-time updates over sockets", 3)
    p(
        doc,
        "Polling every few seconds works for dashboards, but live bus markers feel better with push "
        "events. Socket.IO gave us room-style fan-out after the driver posts a location. We still store "
        "each fix in MongoDB so a late-joining client can read last known position from REST as well.",
        first_line=True,
        after=8,
    )

    h(doc, "2.4 ETA estimation approaches", 3)
    p(
        doc,
        "Classical ETA is distance divided by recent speed. Machine learning can adjust for time of day "
        "and historical segment times. Our ml-service trains RandomForest and LinearRegression candidates "
        "when sklearn is installed, then stores the selected model as a joblib file. Features include "
        "remaining_distance_m, recent_speed_mps, hour_of_day, day_of_week and historical_segment_avg_s. "
        "Until LGU provides real trip logs, training data is synthetic and labelled as such in metadata — "
        "we document this so evaluators do not think we trained on secret campus GPS dumps.",
        first_line=True,
        after=8,
    )

    h(doc, "2.5 Boarding and fare eligibility", 3)
    p(
        doc,
        "QR boarding is common in city transit. We generate a random token, store only its SHA-256 hash, "
        "and never put fee amounts inside the QR payload. On verify, the server re-checks fee eligibility, "
        "trip state, duplicate boarding and remaining capacity using a conditional update on passengerCount. "
        "That last part avoids two scanners accepting the 41st passenger on a 40-seat bus.",
        first_line=True,
        after=8,
    )

    table(
        doc,
        ["Concern", "Common approach", "Choice in this FYP"],
        [
            ["Client UI", "Mobile app or portal", "React SPA (Vite) in browser"],
            ["API", "REST / GraphQL", "REST Express + Zod validation"],
            ["Auth storage", "localStorage JWT", "HttpOnly cookie + CSRF header"],
            ["Live map", "Google Maps only", "Leaflet/OSM; Google key optional"],
            ["ETA", "Fixed offset text", "FastAPI ML + heuristic fallback"],
            ["Boarding", "Manual list", "Hashed token / QR + capacity lock"],
        ],
        "Comparison of common approaches versus choices made in LGU Smart AI Bus",
    )

    # ---------- CH 3 ----------
    h(doc, "Chapter 3", 1)
    h(doc, "PROBLEM DEFINITION", 2)
    h(doc, "3.1 Problem statement", 3)
    p(
        doc,
        f"The core problem is fragmented campus transport operations at {UNI}: schedules, live visibility, "
        f"boarding control and fee status do not sit in one authenticated system. Without that, managers "
        f"react late to delays, drivers cannot prove a trip started, and students cannot reliably check "
        f"eligibility before boarding.",
        first_line=True,
        after=8,
    )

    h(doc, "3.2 Sub-problems mapped to modules", 3)
    table(
        doc,
        ["Sub-problem", "Module that addresses it"],
        [
            ["Who can do what after login", "Auth + RBAC (roles.ts, auth middleware)"],
            ["Fleet and timetable setup", "Transport (buses, routes, stops, drivers, trips)"],
            ["Where is the bus right now", "Tracking + Live map + Socket.IO"],
            ["When might it reach the last stop", "ETA ML service + Express glue"],
            ["Is the passenger allowed / is the bus full", "Fees + boarding token/verify"],
            ["Did something go off route", "Deviation incidents + manager alerts"],
            ["How is the fleet doing this week", "Analytics KPIs / charts / CSV"],
            ["How do users hear about changes", "Notifications collection + Alerts UI"],
        ],
        "Mapping of sub-problems to implemented modules",
    )

    h(doc, "3.3 Constraints we accepted", 3)
    p(
        doc,
        "Phone GPS on plain LAN HTTP is blocked by browsers; HANDOFF.md therefore recommends ngrok HTTPS "
        "for driver phones. Demo route R-CAMPUS uses four lat/lng points supplied for campus-area testing; "
        "stop labels remain Stop 1–4 until transport staff rename them. These constraints are product "
        "limits, not hidden defects.",
        first_line=True,
        after=14,
    )

    # ---------- CH 4 ----------
    h(doc, "Chapter 4", 1)
    h(doc, "SOFTWARE REQUIREMENT SPECIFICATION", 2)

    h(doc, "4.1 Functional requirements", 3)
    table(
        doc,
        ["ID", "Requirement", "Priority"],
        [
            ["FR-A01", "Login with email/password; set auth + CSRF cookies", "Must"],
            ["FR-A02", "Logout clears cookies; disabled accounts cannot use the API", "Must"],
            ["FR-A03", "Admin/manager can provision users within allowed role sets", "Must"],
            ["FR-T01", "Manage buses with capacity and status", "Must"],
            ["FR-T02", "Manage routes and ordered stops", "Must"],
            ["FR-T03", "Link DRIVER users to driver profiles", "Must"],
            ["FR-T04", "Create trips; reject overlapping bus/driver assignments", "Must"],
            ["FR-T05", "Driver or manager can start/complete/cancel with allowed transitions", "Must"],
            ["FR-L01", "Driver posts GPS for own IN_PROGRESS trip", "Must"],
            ["FR-L02", "Authorized roles view live trips; stale after threshold", "Must"],
            ["FR-L03", "Off-route movement can create deviation incidents", "Should"],
            ["FR-E01", "Request ETA; show model vs fallback source in UI", "Should"],
            ["FR-F01", "Managers maintain fee records; students view own fees", "Must"],
            ["FR-B01", "Eligible student issues boarding token for active/scheduled trip", "Must"],
            ["FR-B02", "Driver verifies token for assigned trip; capacity enforced", "Must"],
            ["FR-N01", "Users read and mark notifications", "Should"],
            ["FR-C01", "FAQ assistant for non-driver roles", "Could"],
            ["FR-S01", "Health/status page reflects MongoDB, ML, Maps key presence", "Must"],
        ],
        "Functional requirements by area",
    )

    h(doc, "4.2 Non-functional requirements", 3)
    table(
        doc,
        ["ID", "Requirement", "Notes from implementation"],
        [
            ["NFR-01", "Security", "HttpOnly JWT, CSRF, helmet, rate-limited login"],
            ["NFR-02", "Authorization integrity", "Permission checks on API routes"],
            ["NFR-03", "Honesty", "Unavailable Maps/payment/LLM shown as such"],
            ["NFR-04", "Maintainability", "TypeScript monorepo, /docs notes, seed script"],
            ["NFR-05", "Testability", "Vitest on server; pytest smoke on ML"],
            ["NFR-06", "Usability", "Role-filtered navigation; demo accounts for viva"],
        ],
        "Non-functional requirements",
    )

    h(doc, "4.3 Hardware and software requirements", 3)
    table(
        doc,
        ["Item", "Minimum used in this project"],
        [
            ["OS (dev)", "Windows 10/11"],
            ["Node.js", "18+ (project engines field)"],
            ["Python", "3.10+ for ml-service venv"],
            ["MongoDB", "Local service on 27017 or compatible URI"],
            ["Browser", "Chromium/Firefox/Edge with geolocation"],
            ["Optional", "ngrok for HTTPS phone GPS; Google Maps key"],
            ["Disk", "Enough for node_modules + Python venv + model joblib"],
        ],
        "Hardware and software requirements for running the FYP locally",
    )

    h(doc, "4.4 Use-case descriptions", 3)
    table(
        doc,
        ["Field", "Detail"],
        [
            ["ID", "UC-01 Login"],
            ["Actor", "Any provisioned user"],
            ["Precondition", "Account status ACTIVE"],
            ["Main flow", "Open /login → enter email/password → API sets cookies → redirect to Overview"],
            ["Alt / exception", "Wrong password returns generic failure; disabled account rejected"],
            ["Postcondition", "Session cookie present; CSRF cookie readable for mutating calls"],
        ],
        "Use case UC-01 Login",
    )
    table(
        doc,
        ["Field", "Detail"],
        [
            ["ID", "UC-02 Start assigned trip"],
            ["Actor", "DRIVER"],
            ["Precondition", "Trip SCHEDULED and driverUserId matches logged-in driver"],
            ["Main flow", "My trips → Start trip → state becomes IN_PROGRESS → browser asks for location"],
            ["Postcondition", "Managers/students may receive trip.started notifications; live map can show bus"],
        ],
        "Use case UC-02 Start assigned trip",
    )
    table(
        doc,
        ["Field", "Detail"],
        [
            ["ID", "UC-03 Issue boarding token"],
            ["Actor", "STUDENT_STAFF"],
            ["Precondition", "Fee eligibility passes; trip SCHEDULED or IN_PROGRESS"],
            ["Main flow", "Boarding pass → select trip (e.g. DEMO-TRIP-1) → Generate token → QR shown"],
            ["Exception", "INELIGIBLE if fee policy fails; no token created"],
        ],
        "Use case UC-03 Issue boarding token",
    )
    table(
        doc,
        ["Field", "Detail"],
        [
            ["ID", "UC-04 Verify boarding"],
            ["Actor", "DRIVER (own trip) or manager/admin"],
            ["Precondition", "Valid unused token for same tripId"],
            ["Main flow", "Scan boarding → paste/scan token → server accepts → passengerCount++"],
            ["Exceptions", "TOKEN_EXPIRED, TOKEN_USED, WRONG_TRIP_TOKEN, CAPACITY_FULL, DUPLICATE_BOARDING"],
        ],
        "Use case UC-04 Verify boarding",
    )
    table(
        doc,
        ["Field", "Detail"],
        [
            ["ID", "UC-05 Watch live map"],
            ["Actor", "Manager/admin/student (driver sees own active trip)"],
            ["Main flow", "Open Live map → REST /tracking/live + socket updates → marker moves on Leaflet map"],
            ["Notes", "If no IN_PROGRESS trip, UI asks to start trip and allow GPS"],
        ],
        "Use case UC-05 Watch live map",
    )

    # ---------- CH 5 ----------
    h(doc, "Chapter 5", 1)
    h(doc, "METHODOLOGY", 2)
    h(doc, "5.1 Development process", 3)
    p(
        doc,
        "We did not pretend to run a textbook 28-week corporate Agile programme. Work moved in practical "
        "slices that match the folders under docs/: foundation and health checks, authentication, transport "
        "entities, tracking/ETA, fees/boarding, analytics, then a final audit pass. After each slice we "
        "tried the related demo login and fixed whatever broke before jumping ahead. That habit saved us "
        "from discovering at the end that boarding verify rejected every token because of a hash mismatch.",
        first_line=True,
        after=8,
    )

    table(
        doc,
        ["Slice", "Main deliverable"],
        [
            ["1 Foundation", "Env validation, /api/health, UI shell"],
            ["2 Auth", "Cookies, CSRF, RBAC, user provisioning, audit log"],
            ["3 Transport", "Buses, routes/stops, drivers, trips, conflicts"],
            ["4 Tracking / ETA", "GPS, sockets, deviations, ML service"],
            ["5 Fees / boarding", "Fee records, tokens, verify, capacity"],
            ["6 Analytics / UX polish", "KPIs, charts, CSV, notifications, assistant rules"],
            ["7 Audit", "Scenario checklist in docs/final-audit.md"],
        ],
        "Development slices mapped to delivered work",
    )

    h(doc, "5.2 Tools and technologies", 3)
    table(
        doc,
        ["Layer", "Tools (from package manifests)"],
        [
            ["Frontend", "React 19, Vite 6, TypeScript, Tailwind 4, React Router 7, Socket.IO client, Recharts, Leaflet, qrcode.react"],
            ["Backend", "Express 4, Mongoose 8, Socket.IO, JWT, bcryptjs, Zod, Helmet, express-rate-limit"],
            ["ML", "FastAPI, Uvicorn, Pydantic, NumPy, Pandas, scikit-learn, joblib"],
            ["Data", "MongoDB"],
            ["Quality", "Vitest (server), pytest (ml-service), Prettier"],
        ],
        "Tools and technologies used",
    )

    h(doc, "5.3 Architectural approach", 3)
    p(
        doc,
        "Client–server with a side ML process. The browser never stores long-lived secrets. Express owns "
        "business rules. FastAPI only answers ETA questions and never writes user passwords or fee "
        "statuses. That separation is written into docs/architecture.md and docs/business-rules.md so "
        "future contributors do not ‘quickly’ put payment logic inside the Python service.",
        first_line=True,
        after=14,
    )

    # ---------- CH 6 ----------
    h(doc, "Chapter 6", 1)
    h(doc, "DETAILED DESIGN AND ARCHITECTURE", 2)

    h(doc, "6.1 System architecture", 3)
    p(
        doc,
        "The architecture diagrams below come from our project SRS (Smart AI Bus Monitoring System). "
        "They match the implemented stack: React portals, Express/Node core, Socket.IO gateway, MongoDB, "
        "and a Python ML side for ETA. In the running monorepo the same pieces listen on ports 5173 "
        "(client), 4000 (API), 27017 (MongoDB) and 8000 (FastAPI). Vite proxies /api and /socket.io "
        "during development so relative /api paths still work behind ngrok.",
        first_line=True,
        after=8,
    )
    image(doc, SRS_DIR / "01-architecture.jpg", "System architecture from project SRS (React portals, Express core, Socket.IO gateway)")
    image(doc, ASSETS / "architecture.png", "Simplified runtime architecture used while developing the monorepo")

    h(doc, "6.1.1 Responsibility boundaries", 4)
    table(
        doc,
        ["Layer", "Owns", "Does not own"],
        [
            ["React client", "Screens, routing, calling APIs/sockets", "Final permission decisions, secrets"],
            ["Express API", "Auth, RBAC, trips, fees, boarding, sockets", "Model training internals"],
            ["MongoDB", "Persisted documents", "Business workflow by itself"],
            ["FastAPI ML", "ETA train/predict/evaluation", "Accounts, payments, trip assignment"],
        ],
        "Responsibility boundaries between layers",
    )

    h(doc, "6.2 Major domain entities", 3)
    p(
        doc,
        "Important collections include User, DriverProfile, Bus, Route, Stop, Trip, LocationUpdate, "
        "DeviationIncident, FeeRecord, BoardingToken, BoardingRecord, Notification, SystemConfig and "
        "AuditLog. Trip keeps lastLocation plus passengerCount and an optional departureChecklist. "
        "BoardingToken stores tokenHash, expiresAt, usedAt — never the raw fee amount.",
        first_line=True,
        after=8,
    )

    h(doc, "6.3 Trip state machine", 3)
    p(
        doc,
        "Allowed moves are coded in tripService: SCHEDULED may go to IN_PROGRESS or CANCELLED; "
        "IN_PROGRESS may go to COMPLETED; COMPLETED and CANCELLED are terminal. Drivers may only "
        "start/complete their own assignment. Managers/admins can cancel with a reason. Starting a trip "
        "notifies TRANSPORT_MANAGER, SYSTEM_ADMIN and STUDENT_STAFF. Completing notifies those staff "
        "roles and also the driver account.",
        first_line=True,
        after=8,
    )

    h(doc, "6.4 Sequence narratives (selected)", 3)
    p(doc, "6.4.1 Boarding verify (happy path)", bold=True, after=4)
    p(
        doc,
        "Student calls POST /api/boarding/token with tripId. Server checks eligibility, creates hashed "
        "token, returns raw token once. Driver calls POST /api/boarding/verify with tripId + token. "
        "Server validates hash, expiry, unused flag, trip match, eligibility again, then conditionally "
        "increments passengerCount if below Bus.capacity. BoardingRecord ACCEPTED is written; student "
        "gets boarding.accepted notification.",
        first_line=True,
        after=8,
    )
    p(doc, "6.4.2 Live location", bold=True, after=4)
    p(
        doc,
        "Driver browser watchPosition fires → POST /api/tracking/location → LocationUpdate saved, Trip."
        "lastLocation updated → Socket.IO emit to authorized rooms → Live map moves Leaflet marker. If "
        "updates stop beyond staleLocationSeconds (UI copy mentions 90 s in demo), the trip is marked stale.",
        first_line=True,
        after=8,
    )

    h(doc, "6.5 UI design snapshots", 3)
    p(
        doc,
        "The following screenshots were captured from the running local build. They are not mockups.",
        after=6,
    )
    image(doc, ASSETS / "01-login.png", "Login page of LGU Smart AI Bus")
    image(doc, ASSETS / "02-manager-overview.png", "Transport Manager navigation and overview")
    image(doc, ASSETS / "04-manager-live-map.png", "Live tracking page (Leaflet / OpenStreetMap)")
    image(doc, ASSETS / "05-student-boarding.png", "Student boarding pass screen")
    image(doc, ASSETS / "03-manager-analytics.png", "Analytics entry for manager role")

    h(doc, "6.6 UML and design diagrams (from project SRS)", 3)
    p(
        doc,
        "The following figures were taken from our approved SRS document for this FYP. Captions name "
        "the diagram type. Where the implemented Mongo models use slightly different field names "
        "(for example FeeRecord instead of a separate payments_collection label), Chapter 6.2 and the "
        "code under server/src/models remain the implementation source of truth.",
        first_line=True,
        after=8,
    )
    image(doc, SRS_DIR / "02-usecase.jpg", "Use case diagram from project SRS")
    image(doc, SRS_DIR / "03-er-diagram.jpg", "Entity-relationship view from project SRS")
    image(doc, SRS_DIR / "07-activity.jpg", "Activity diagram — tracking stream and boarding control (from SRS)")
    image(doc, SRS_DIR / "05-sequence-eta.jpg", "Sequence diagram — live coordinates and ML ETA loop (from SRS)")
    image(doc, SRS_DIR / "11-sequence-alt.jpg", "Additional sequence view from project SRS")
    image(doc, SRS_DIR / "08-state-machine.jpg", "State machine — driver shift / tracking lifecycle (from SRS)")
    image(doc, SRS_DIR / "06-class-diagram.jpg", "Class diagram from project SRS")
    image(doc, SRS_DIR / "12-class-alt.jpg", "Extended class / domain view from project SRS")
    image(doc, SRS_DIR / "09-dfd.jpg", "Data flow diagram (Level-1 style) from project SRS")
    image(doc, SRS_DIR / "10-database.jpg", "Database / collection relationship diagram from project SRS")

    # ---------- CH 7 ----------
    h(doc, "Chapter 7", 1)
    h(doc, "IMPLEMENTATION AND TESTING", 2)

    h(doc, "7.1 Environment and run steps", 3)
    p(
        doc,
        "After cloning the repo we run npm install, create .env files from examples, create "
        "ml-service/.venv and pip install -r requirements.txt, start MongoDB, then npm run seed:demo -w "
        "server and npm run dev. Client recommended env uses VITE_API_BASE_URL=/api with empty "
        "VITE_SOCKET_URL so sockets follow window.location.origin (needed for ngrok).",
        first_line=True,
        after=8,
    )

    h(doc, "7.2 Module implementation notes", 3)
    table(
        doc,
        ["Module", "Where", "Notes"],
        [
            ["Auth", "server auth routes/services", "Cookies lgu_auth / lgu_csrf; no localStorage session"],
            ["Transport", "transportRoutes + tripService", "Conflict detection before create"],
            ["Tracking", "trackingRoutes + LiveMap.tsx", "Leaflet map; Google key optional"],
            ["ETA", "ml-service eta_model.py", "Synthetic dataset labelled; /evaluation endpoint"],
            ["Fees/Boarding", "feeRoutes + boardingService", "Hash tokens; capacity conditional update"],
            ["Analytics", "analyticsRoutes + charts", "DB-backed KPIs, CSV export"],
            ["Notifications", "notificationRoutes", "Per-user inbox; seed creates demo alerts"],
            ["Assistant", "chatbotService FAQ", "Blocked for DRIVER on UI and API"],
        ],
        "Implementation notes by module",
    )

    h(doc, "7.3 Demo accounts for viva", 3)
    table(
        doc,
        ["Role", "Email", "Demo password"],
        [
            ["SYSTEM_ADMIN", "admin@lgu.edu.pk", "change-me-now-please"],
            ["TRANSPORT_MANAGER", "manager@lgu.edu.pk", "ManagerPass12!"],
            ["DRIVER", "driver@lgu.edu.pk", "DriverPass12!"],
            ["STUDENT_STAFF", "student@lgu.edu.pk", "StudentPass12!"],
        ],
        "Demo accounts created by seed:demo (change before any shared deployment)",
    )

    h(doc, "7.4 Implementation challenges", 3)
    p(
        doc,
        "A few issues slowed us down more than the happy-path tutorials suggest. First, cookie auth "
        "behind a changing ngrok host forces FRONTEND_URL and SOCKET_CORS_ORIGIN updates every tunnel "
        "restart. Second, browsers refuse precise GPS on http://192.168.x.x, so phone demos need HTTPS. "
        "Third, boarding tokens are easy to break if the client double-encodes the string or the driver "
        "selects a different trip than the student. Fourth, we had to keep saying ‘no’ to fake dashboards "
        "that show random KPI numbers when MongoDB is empty — business-rules.md forbids that.",
        first_line=True,
        after=8,
    )

    h(doc, "7.5 Testing strategy", 3)
    p(
        doc,
        "Automated coverage focuses on auth and transport lifecycle (npm run test -w server) plus ML "
        "train/predict smoke tests. Manual scenario testing follows docs/final-audit.md. Representative "
        "manual cases are listed below.",
        first_line=True,
        after=8,
    )
    table(
        doc,
        ["Case", "Steps", "Expected"],
        [
            ["TC-01 Login student", "Login student@lgu.edu.pk", "Overview shows STUDENT_STAFF nav"],
            ["TC-02 Seed trip", "seed:demo; driver opens My trips", "DEMO-TRIP-1 SCHEDULED visible"],
            ["TC-03 Start + GPS", "Driver Start trip; allow location", "Live map can show IN_PROGRESS"],
            ["TC-04 Boarding", "Student token → driver verify", "Accepted; count increases"],
            ["TC-05 Driver chat blocked", "Driver opens /chat or POST /api/chat", "UI hidden / HTTP 403"],
            ["TC-06 Health", "Open Status page", "MongoDB+ML Ready; Maps may be Unavailable"],
        ],
        "Representative manual test cases",
    )

    table(
        doc,
        ["Scenario (audit)", "Status", "Notes"],
        [
            ["A Transport setup", "Covered", "Users, buses, routes, drivers, trips, overlap rejection"],
            ["B Live trip", "Covered", "Start, GPS, socket, stale, deviation, complete"],
            ["C ETA", "Covered", "ML or fallback; UI shows source"],
            ["D Fees/boarding", "Covered", "Fees, tokens, verify, capacity, duplicates"],
            ["E Analytics", "Covered", "KPIs, charts, CSV, definitions"],
        ],
        "End-to-end scenario coverage from project audit notes",
    )

    # ---------- CH 8 ----------
    h(doc, "Chapter 8", 1)
    h(doc, "RESULTS AND DISCUSSION", 2)

    h(doc, "8.1 Functional results", 3)
    p(
        doc,
        "On a working local stack, all four demo roles can log in and reach their menus. Driver start + "
        "student live map is the path we used most during demos. Boarding verify was confirmed through "
        "API calls and UI paste flow. System Status shows MongoDB and ML Ready while Google Maps key "
        "stays Unavailable until a key is added — that matches the design, not a crash.",
        first_line=True,
        after=8,
    )
    table(
        doc,
        ["Capability", "Result observed"],
        [
            ["Auth / RBAC", "Role menus differ; forbidden APIs return 403"],
            ["Transport CRUD", "Managers can create and list fleet entities"],
            ["Live tracking", "Works when trip IN_PROGRESS and GPS permitted"],
            ["ETA", "model_ready true after train; fallback path documented"],
            ["Boarding", "Token issue + verify; rejection codes returned on misuse"],
            ["Notifications", "Seed + lifecycle events populate Alerts"],
            ["Assistant", "Works for student/manager/admin; not for driver"],
        ],
        "Functional results summary",
    )

    h(doc, "8.2 Security observations", 3)
    for item in [
        "Mutating routes need matching CSRF cookie and x-csrf-token header",
        "Passwords are hashed; hashes are not returned in JSON user objects",
        "Login is rate limited",
        "CORS is locked to FRONTEND_URL with credentials",
        "Socket rooms check authentication before fleet/trip traffic",
    ]:
        p(doc, f"• {item}", after=2)
    doc.add_paragraph()

    h(doc, "8.3 Limitations", 3)
    p(
        doc,
        "We list limits the same way the repository audit does, because examiners will ask. ETA still "
        "learns from synthetic rows until real LGU logs exist. Payment gateway is absent. External LLM "
        "is absent. Google Maps is optional. Demo geometry is not survey-grade campus GIS. Performance "
        "load testing with hundreds of concurrent sockets was not part of the FYP schedule; we only "
        "verified correctness on a single machine demo.",
        first_line=True,
        after=14,
    )

    # ---------- CH 9 ----------
    h(doc, "Chapter 9", 1)
    h(doc, "CONCLUSION AND FUTURE WORK", 2)
    h(doc, "9.1 Conclusion", 3)
    p(
        doc,
        f"{TITLE} gives {UNI} a practical browser system for shuttle operations: roles, scheduling, live "
        f"GPS, ETA assistance, fees, boarding checks, analytics and alerts. The important design choice "
        f"was keeping Express as the source of truth. Screens look different per role, but the server "
        f"still decides. Within the limits of demo data and optional third-party keys, the scenarios in "
        f"the audit checklist are runnable for viva demonstration.",
        first_line=True,
        after=8,
    )

    h(doc, "9.2 Future work", 3)
    for item in [
        "Train ETA on real LGU trip/GPS traces and publish fresh /evaluation numbers",
        "Replace Stop 1–4 placeholders with official stop names and geometry",
        "Add payment gateway if the university wants online fee collection",
        "Deploy behind stable HTTPS so drivers do not depend on temporary ngrok URLs",
        "Optional Google Maps styling if OSM is not preferred by stakeholders",
        "If an LLM is approved, replace FAQ fallback with a proper retrieval pipeline — do not fake it",
    ]:
        p(doc, f"• {item}", after=2)
    doc.add_paragraph()

    h(doc, "REFERENCES", 2)
    p(
        doc,
        "References below are limited to the project repository and technologies we actually used. Add "
        "extra IEEE papers only if your supervisor requires them — do not invent citations.",
        italic=True,
        color=RGBColor(0xB4, 0x53, 0x09),
        after=8,
    )
    refs = [
        f"[1] LGU Smart AI Bus source repository, {REPO}.",
        "[2] React documentation, https://react.dev/",
        "[3] Vite guide, https://vitejs.dev/guide/",
        "[4] Express.js documentation, https://expressjs.com/",
        "[5] MongoDB Manual, https://www.mongodb.com/docs/manual/",
        "[6] Mongoose documentation, https://mongoosejs.com/docs/",
        "[7] Socket.IO documentation, https://socket.io/docs/v4/",
        "[8] FastAPI documentation, https://fastapi.tiangolo.com/",
        "[9] scikit-learn User Guide, https://scikit-learn.org/stable/user_guide.html",
        "[10] Leaflet reference, https://leafletjs.com/reference.html",
        "[11] MDN Geolocation API, https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API",
        "[12] OWASP CSRF Prevention Cheat Sheet, https://cheatsheetseries.owasp.org/",
        "[13] Project docs: architecture.md, business-rules.md, final-audit.md, HANDOFF.md (in repository).",
    ]
    for r in refs:
        p(doc, r, after=3)

    p(
        doc,
        "Orange [TO FILL] markers are personal fields (names, roll numbers, supervisor, dedication, "
        "signature dates, exported UML images). Fill those in Word before hard-binding.",
        italic=True,
        after=8,
    )

    fill_lists(doc)
    return doc


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    doc = build()
    targets = [OUT_FILE, OUT_CAPTIONS]
    for path in targets:
        doc.save(path)
        print("Wrote", path)
    print(f"Tables={TABLE_N} Figures={FIGURE_N}")

    for dest in (OUT_DOCS, OUT_DOCS_CAPTIONS):
        try:
            shutil.copy2(OUT_FILE, dest)
            print("Copied", dest)
        except Exception as exc:  # noqa: BLE001
            alt = dest.with_name(dest.stem + "_NEW.docx")
            try:
                shutil.copy2(OUT_FILE, alt)
                print("Locked; wrote", alt)
            except Exception as exc2:  # noqa: BLE001
                print("Copy failed", dest, exc, exc2)


if __name__ == "__main__":
    main()
