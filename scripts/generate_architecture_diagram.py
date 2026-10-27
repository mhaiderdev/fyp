"""Generate a simple architecture PNG from known project topology."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[1] / "docs" / "fyp-doc-assets" / "architecture.png"
OUT.parent.mkdir(parents=True, exist_ok=True)

W, H = 1100, 620
img = Image.new("RGB", (W, H), "#f8fafc")
draw = ImageDraw.Draw(img)
try:
    font = ImageFont.truetype("arial.ttf", 18)
    font_sm = ImageFont.truetype("arial.ttf", 14)
    font_title = ImageFont.truetype("arial.ttf", 22)
except OSError:
    font = ImageFont.load_default()
    font_sm = font
    font_title = font


def box(xy, text, fill, outline="#0f172a"):
    draw.rounded_rectangle(xy, radius=12, fill=fill, outline=outline, width=2)
    x0, y0, x1, y1 = xy
    draw.text((x0 + 16, y0 + 18), text, fill="#0f172a", font=font)


def arrow(a, b, label=""):
    draw.line([a, b], fill="#334155", width=3)
    if label:
        mx, my = (a[0] + b[0]) // 2, (a[1] + b[1]) // 2 - 18
        draw.text((mx - 40, my), label, fill="#475569", font=font_sm)


draw.text((30, 20), "LGU Smart AI Bus — System Architecture", fill="#0f172a", font=font_title)

box((60, 90, 320, 190), "React Client (Vite)\nPort 5173\nUI + Socket.IO client", "#dbeafe")
box((420, 90, 760, 190), "Express API (Node.js)\nPort 4000\nAuth, RBAC, trips, fees", "#dcfce7")
box((860, 90, 1040, 190), "MongoDB\nPort 27017", "#fef3c7")
box((420, 300, 760, 400), "FastAPI ML Service\nPort 8000\nETA predict/train", "#fce7f3")
box((60, 300, 320, 400), "Browser Geolocation\nDriver GPS updates", "#e2e8f0")

arrow((320, 140), (420, 140), "REST /api")
arrow((760, 140), (860, 140), "Mongoose")
arrow((590, 190), (590, 300), "HTTP ETA")
arrow((190, 190), (190, 300), "")
arrow((320, 350), (420, 350), "POST /location")
arrow((420, 165), (320, 165), "")
draw.text((330, 155), "Socket.IO", fill="#475569", font=font_sm)

draw.text(
    (60, 460),
    "Source of truth: Express backend (permissions, trip state, capacity, fee eligibility).\n"
    "ML service does not change accounts, payments, or trip assignments.\n"
    "Repo: https://github.com/mhaiderdev/fyp.git",
    fill="#334155",
    font=font_sm,
)

img.save(OUT)
print("wrote", OUT)
