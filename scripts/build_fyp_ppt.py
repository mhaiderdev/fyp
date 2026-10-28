"""Build 10-slide FYP presentation for LGU Smart AI Bus (project-only content)."""
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "docs" / "fyp-doc-assets"
OUT = ROOT / "docs" / "LGU_Smart_AI_Bus_FYP_Presentation_10_Slides.pptx"

# App brand colors (from client theme)
PRIMARY = RGBColor(0x1F, 0x4E, 0x79)
ACCENT = RGBColor(0x0B, 0x5D, 0x3B)
MUTED = RGBColor(0x5B, 0x6B, 0x7C)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
INK = RGBColor(0x1A, 0x1A, 0x1A)
LIGHT = RGBColor(0xF1, 0xF5, 0xF9)


def set_run(run, text, size=18, bold=False, color=INK):
    run.text = text
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    run.font.name = "Calibri"


def add_bar(slide, prs):
    shape = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, Inches(0.55)
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = PRIMARY
    shape.line.fill.background()
    tf = shape.text_frame
    tf.clear()
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.LEFT
    set_run(p.add_run(), "  LGU Smart AI Bus  ·  Final Year Project", size=12, bold=True, color=WHITE)


def add_footer(slide, prs, n, total=10):
    box = slide.shapes.add_textbox(
        Inches(0.4), prs.slide_height - Inches(0.4), Inches(12), Inches(0.3)
    )
    tf = box.text_frame
    p = tf.paragraphs[0]
    set_run(
        p.add_run(),
        f"Lahore Garrison University  ·  Smart AI Bus Monitoring & Management  ·  {n}/{total}",
        size=10,
        color=MUTED,
    )


def title_block(slide, title, subtitle=None):
    box = slide.shapes.add_textbox(Inches(0.5), Inches(0.75), Inches(12.3), Inches(0.7))
    tf = box.text_frame
    p = tf.paragraphs[0]
    set_run(p.add_run(), title, size=28, bold=True, color=PRIMARY)
    if subtitle:
        box2 = slide.shapes.add_textbox(Inches(0.5), Inches(1.35), Inches(12.3), Inches(0.4))
        p2 = box2.text_frame.paragraphs[0]
        set_run(p2.add_run(), subtitle, size=14, color=MUTED)


def bullets(slide, items, top=1.9, left=0.55, width=12.2, size=16):
    box = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(5.2))
    tf = box.text_frame
    tf.word_wrap = True
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.level = 0
        p.space_after = Pt(10)
        set_run(p.add_run(), f"•  {item}", size=size, color=INK)


def add_image_fit(slide, path: Path, left, top, max_w, max_h):
    if not path.exists():
        return
    # python-pptx uses inches; keep aspect by letting height float with width cap
    slide.shapes.add_picture(str(path), Inches(left), Inches(top), width=Inches(max_w))


def build():
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    # ---- 1 Title ----
    s = prs.slides.add_slide(blank)
    bg = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, prs.slide_height)
    bg.fill.solid()
    bg.fill.fore_color.rgb = PRIMARY
    bg.line.fill.background()
    t = s.shapes.add_textbox(Inches(0.8), Inches(2.0), Inches(11.5), Inches(1.2))
    p = t.text_frame.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    set_run(p.add_run(), "LGU Smart AI Bus", size=40, bold=True, color=WHITE)
    t2 = s.shapes.add_textbox(Inches(0.8), Inches(3.2), Inches(11.5), Inches(1.2))
    p2 = t2.text_frame.paragraphs[0]
    p2.alignment = PP_ALIGN.CENTER
    set_run(
        p2.add_run(),
        "Monitoring and Management System\nWeb-based campus transport: tracking, boarding, fees & ETA",
        size=18,
        color=WHITE,
    )
    t3 = s.shapes.add_textbox(Inches(0.8), Inches(5.2), Inches(11.5), Inches(1.0))
    p3 = t3.text_frame.paragraphs[0]
    p3.alignment = PP_ALIGN.CENTER
    set_run(
        p3.add_run(),
        "Lahore Garrison University  ·  Final Year Project Presentation\nRoles: Admin  ·  Driver  ·  Student/Staff",
        size=14,
        color=WHITE,
    )

    # ---- 2 Introduction ----
    s = prs.slides.add_slide(blank)
    add_bar(s, prs)
    title_block(s, "2. Introduction", "What this project is")
    bullets(
        s,
        [
            "LGU Smart AI Bus is a web system for university bus operations at Lahore Garrison University.",
            "It connects Admin, Drivers, and Students/Staff in one portal (React client + Express API + MongoDB).",
            "Core idea: live bus location from the driver’s phone GPS, QR boarding, transport fees, and ETA support.",
            "Socket.IO pushes live location updates; a separate ML service supports arrival-time prediction.",
            "The backend enforces authentication, RBAC permissions, trip state, capacity, and fee eligibility.",
        ],
    )
    add_footer(s, prs, 2)

    # ---- 3 Problem ----
    s = prs.slides.add_slide(blank)
    add_bar(s, prs)
    title_block(s, "3. Problem Statement", "Gaps without a unified system")
    bullets(
        s,
        [
            "Students often do not know where the campus bus is or when it will reach their stop.",
            "Boarding and fee/pass checks are hard to verify consistently without a shared digital record.",
            "Admins lack one place to manage buses, routes, drivers, trips, fees, and live operations.",
            "Guardians need boarding/location alerts; manual WhatsApp sharing is unreliable.",
            "Cancelled/reassigned trips and multi-driver routes need clear, per-trip notifications—not mixed alerts.",
        ],
    )
    add_footer(s, prs, 3)

    # ---- 4 Why needed ----
    s = prs.slides.add_slide(blank)
    add_bar(s, prs)
    title_block(s, "4. Why This System Is Needed", "Objectives for LGU transport")
    bullets(
        s,
        [
            "Give students a Live map with the bus, their registered stop, and estimated time to that stop.",
            "Let drivers start assigned trips, share GPS, show a boarding QR, and see student check-ins.",
            "Let Admin create trips, manage fleet/routes/users, mark fees Paid, and monitor analytics.",
            "Digitize boarding: student scans driver trip QR; seat counted once; re-scan still notifies driver/guardian.",
            "Keep fee vouchers, challans, and pass validity (1-month) under My fees; pass + scan under Boarding.",
        ],
    )
    add_footer(s, prs, 4)

    # ---- 5 Architecture ----
    s = prs.slides.add_slide(blank)
    add_bar(s, prs)
    title_block(s, "5. System Architecture", "From project architecture docs")
    bullets(
        s,
        [
            "Client: React (Vite) UI — portals for Admin, Driver, Student/Staff.",
            "Server: Express API — auth (cookies/JWT/CSRF), RBAC, trips, fees, boarding, tracking, Socket.IO.",
            "Database: MongoDB via Mongoose (users, buses, routes, stops, trips, fees, boarding records).",
            "ML service: FastAPI ETA inference used by the tracking/ETA endpoints.",
            "Live flow: Driver GPS → API → Socket.IO rooms → Live map for Admin / Driver / Student.",
        ],
        top=1.85,
        size=15,
    )
    arch = ASSETS / "architecture.png"
    if arch.exists():
        add_image_fit(s, arch, 8.6, 2.0, 4.2, 4.0)
    add_footer(s, prs, 5)

    # ---- 6 Features ----
    s = prs.slides.add_slide(blank)
    add_bar(s, prs)
    title_block(s, "6. Key Features (Implemented)", "What the web project delivers")
    bullets(
        s,
        [
            "Admin: users, buses, routes, drivers, trips, fees (mark Paid), analytics, settings, live fleet map.",
            "Driver: My trips — start trip, share GPS (up to 6h auto-end), trip QR, boarding alerts, live map.",
            "Student: My fees (voucher/challan/history), Boarding pass, QR scan/verify, Live map + stop ETA.",
            "Boarding QR: first scan counts seat; re-scan updates check-in and notifies the assigned driver.",
            "Guardian WhatsApp boarding/location alert path; notifications scoped to route/trip participants.",
            "ETA: remaining time from live bus GPS toward the student’s registered stop (and route end).",
        ],
        size=15,
    )
    add_footer(s, prs, 6)

    # ---- 7 Screenshot Login / Admin ----
    s = prs.slides.add_slide(blank)
    add_bar(s, prs)
    title_block(s, "7. System UI — Login & Admin Overview", "Screenshots from this project")
    add_image_fit(s, ASSETS / "01-login.png", 0.5, 1.9, 5.8, 4.5)
    add_image_fit(s, ASSETS / "02-manager-overview.png", 6.7, 1.9, 5.8, 4.5)
    cap = s.shapes.add_textbox(Inches(0.5), Inches(6.55), Inches(12), Inches(0.35))
    set_run(
        cap.text_frame.paragraphs[0].add_run(),
        "Left: Sign-in portal  ·  Right: Admin / manager overview dashboard",
        size=12,
        color=MUTED,
    )
    add_footer(s, prs, 7)

    # ---- 8 Screenshot Live map / analytics ----
    s = prs.slides.add_slide(blank)
    add_bar(s, prs)
    title_block(s, "8. System UI — Analytics & Live Map", "Operational visibility")
    add_image_fit(s, ASSETS / "03-manager-analytics.png", 0.5, 1.9, 5.8, 4.5)
    add_image_fit(s, ASSETS / "04-manager-live-map.png", 6.7, 1.9, 5.8, 4.5)
    cap = s.shapes.add_textbox(Inches(0.5), Inches(6.55), Inches(12), Inches(0.35))
    set_run(
        cap.text_frame.paragraphs[0].add_run(),
        "Left: Analytics view  ·  Right: Live tracking map (OpenStreetMap + bus GPS)",
        size=12,
        color=MUTED,
    )
    add_footer(s, prs, 8)

    # ---- 9 Screenshot Student boarding ----
    s = prs.slides.add_slide(blank)
    add_bar(s, prs)
    title_block(s, "9. System UI — Student Boarding", "Pass, fees path & QR boarding")
    add_image_fit(s, ASSETS / "05-student-boarding.png", 1.8, 1.85, 9.5, 4.6)
    cap = s.shapes.add_textbox(Inches(0.5), Inches(6.55), Inches(12), Inches(0.35))
    set_run(
        cap.text_frame.paragraphs[0].add_run(),
        "Student boarding area: digital pass / fee-related boarding workflow in the live system",
        size=12,
        color=MUTED,
    )
    add_footer(s, prs, 9)

    # ---- 10 Conclusion ----
    s = prs.slides.add_slide(blank)
    add_bar(s, prs)
    title_block(s, "10. Conclusion", "Summary for evaluators")
    bullets(
        s,
        [
            "Delivered an end-to-end LGU campus bus web system: Admin control, driver live GPS, student boarding.",
            "Solves visibility (live map + ETA to registered stop), boarding verification (QR), and fee/pass lifecycle.",
            "Uses a clear architecture: React + Express + MongoDB + Socket.IO + ML ETA service.",
            "Security/ops basics: cookie sessions, CSRF, role permissions, trip-scoped alerts, capacity rules.",
            "Ready for demo: login by role → Admin trip → Driver start/GPS/QR → Student scan + Live map.",
            "Thank you — Questions welcome.",
        ],
        size=15,
    )
    add_footer(s, prs, 10)

    prs.save(OUT)
    print(f"Wrote {OUT}")
    print(f"Slides: {len(prs.slides)}")


if __name__ == "__main__":
    # Fix conclusion label before save — rewrite conclusion section cleanly by regenerating.
    build()
