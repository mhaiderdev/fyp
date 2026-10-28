from pathlib import Path

ROOT = Path(r"C:\Users\Home\fyp")
b64 = (ROOT / "docs/flex/logo_b64.txt").read_text(encoding="utf-8").strip()

html = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Smart AI Bus Monitoring System — FYP Flex</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: "Segoe UI", "Trebuchet MS", Arial, sans-serif;
    background: #d1d5db;
    display: flex;
    justify-content: center;
    padding: 24px;
  }
  .flex {
    width: 720px;
    height: 1800px;
    background: #ffffff;
    position: relative;
    overflow: hidden;
    box-shadow: 0 12px 40px rgba(0,0,0,.25);
    color: #102a22;
  }
  .corner-tr {
    position: absolute; top: 0; right: 0; width: 0; height: 0;
    border-top: 160px solid #0b5d3b;
    border-left: 220px solid transparent;
    z-index: 1;
  }
  .header {
    padding: 36px 40px 18px;
    display: flex;
    align-items: center;
    gap: 18px;
    border-bottom: 3px solid #0b5d3b;
    position: relative;
    z-index: 2;
    background: #fff;
  }
  .header img { width: 92px; height: 92px; object-fit: contain; }
  .header-text h1 {
    font-size: 22px; letter-spacing: .04em; color: #0b5d3b;
    font-weight: 800; line-height: 1.15;
  }
  .header-text p { margin-top: 6px; font-size: 13px; color: #4b5563; font-weight: 600; }
  .title-block { padding: 28px 40px 10px; text-align: center; }
  .title-block h2 {
    font-size: 40px; line-height: 1.05; color: #0b5d3b; font-weight: 900;
  }
  .title-block .sub { margin-top: 10px; font-size: 17px; color: #374151; font-weight: 600; }
  .members {
    margin: 14px auto 0; width: fit-content; background: #ecfdf5;
    border: 1px solid #a7f3d0; border-radius: 10px; padding: 8px 16px;
    font-size: 13px; color: #065f46; font-weight: 700; text-align: center; line-height: 1.45;
  }
  .section { padding: 16px 40px 6px; }
  .pill {
    display: inline-block; background: linear-gradient(90deg, #0b5d3b, #147a4e);
    color: #fff; font-size: 15px; font-weight: 800; padding: 7px 22px;
    border-radius: 999px; margin-bottom: 12px; letter-spacing: .03em;
  }
  .row { display: flex; gap: 18px; align-items: stretch; }
  .abstract-text {
    flex: 1; font-size: 14.5px; line-height: 1.45; color: #1f2937; text-align: justify;
  }
  .bus-card {
    width: 170px; border-radius: 16px;
    background: linear-gradient(160deg, #0b5d3b 0%, #0f766e 55%, #134e4a 100%);
    color: #fff; padding: 16px 14px; display: flex; flex-direction: column;
    justify-content: center; gap: 8px; box-shadow: 0 8px 20px rgba(11,93,59,.25);
  }
  .bus-card .icon { font-size: 34px; line-height: 1; }
  .bus-card strong { font-size: 14px; }
  .bus-card span { font-size: 11px; opacity: .9; line-height: 1.3; }
  .features { display: grid; grid-template-columns: 1.15fr .85fr; gap: 16px; align-items: center; }
  .feat-list { list-style: none; display: grid; gap: 10px; }
  .feat-list li {
    display: flex; align-items: center; gap: 12px; background: #f8fafc;
    border-left: 5px solid #0b5d3b; padding: 10px 12px; border-radius: 8px;
    font-size: 15px; font-weight: 700; color: #111827;
  }
  .feat-ico {
    width: 34px; height: 34px; border-radius: 50%; background: #0b5d3b; color: #fff;
    display: grid; place-items: center; font-size: 16px; flex-shrink: 0;
  }
  .map-panel {
    height: 210px; border-radius: 16px;
    background:
      linear-gradient(0deg, rgba(11,93,59,.12), rgba(11,93,59,.12)),
      repeating-linear-gradient(90deg, #e5e7eb 0 1px, transparent 1px 28px),
      repeating-linear-gradient(0deg, #e5e7eb 0 1px, transparent 1px 28px),
      #f3f4f6;
    border: 2px solid #d1d5db; position: relative; overflow: hidden;
  }
  .route {
    position: absolute; left: 18px; right: 18px; top: 50%; height: 6px;
    background: #0b5d3b; border-radius: 6px; transform: rotate(-8deg);
  }
  .bus-dot {
    position: absolute; left: 42%; top: 38%; width: 46px; height: 28px; border-radius: 8px;
    background: #f59e0b; border: 2px solid #92400e; box-shadow: 0 4px 10px rgba(0,0,0,.2);
  }
  .bus-dot::before {
    content: "BUS"; position: absolute; inset: 0; display: grid; place-items: center;
    font-size: 10px; font-weight: 900; color: #78350f;
  }
  .pin {
    position: absolute; width: 12px; height: 12px; border-radius: 50%;
    background: #dc2626; border: 2px solid #fff;
  }
  .method {
    display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 6px;
  }
  .step { flex: 1; text-align: center; }
  .circle {
    width: 74px; height: 74px; margin: 0 auto 8px; border-radius: 50%;
    background: radial-gradient(circle at 30% 30%, #19a463, #0b5d3b);
    color: #fff; display: grid; place-items: center; font-size: 26px; font-weight: 800;
    box-shadow: 0 6px 14px rgba(11,93,59,.28);
  }
  .step label { display: block; font-size: 12px; font-weight: 800; color: #065f46; line-height: 1.25; }
  .arrow { font-size: 28px; color: #0b5d3b; font-weight: 900; padding-bottom: 28px; }
  .results { display: grid; grid-template-columns: 1.1fr .9fr; gap: 16px; align-items: center; }
  .chart {
    background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 14px; padding: 14px 16px 10px;
  }
  .chart h4 { font-size: 13px; margin-bottom: 10px; color: #374151; }
  .bars { display: flex; align-items: flex-end; gap: 28px; height: 150px; padding: 0 10px; }
  .bar-wrap { flex: 1; text-align: center; }
  .bar {
    margin: 0 auto 8px; width: 54px; border-radius: 10px 10px 4px 4px;
    display: flex; align-items: flex-start; justify-content: center;
    color: #fff; font-size: 12px; font-weight: 800; padding-top: 8px;
  }
  .bar.a { height: 95px; background: #9ca3af; }
  .bar.b { height: 145px; background: #0b5d3b; }
  .bar-wrap span { font-size: 11px; font-weight: 700; color: #4b5563; }
  .checks { list-style: none; display: grid; gap: 9px; }
  .checks li {
    font-size: 14px; font-weight: 700; color: #111827;
    display: flex; gap: 8px; align-items: center;
  }
  .checks li::before {
    content: "✓"; width: 22px; height: 22px; border-radius: 50%;
    background: #0b5d3b; color: #fff; display: grid; place-items: center;
    font-size: 13px; flex-shrink: 0;
  }
  .conclusion { font-size: 14.5px; line-height: 1.45; color: #1f2937; text-align: justify; }
  .footer {
    position: absolute; left: 0; right: 0; bottom: 0; height: 120px;
    background: linear-gradient(180deg, #0b5d3b 0%, #064e3b 100%);
    color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
  }
  .footer .wave {
    position: absolute; top: -18px; left: 0; right: 0; height: 24px;
    background: radial-gradient(circle at 10px 0, transparent 10px, #0b5d3b 11px) 0 0/28px 24px repeat-x;
  }
  .footer .yr { font-size: 22px; font-weight: 900; letter-spacing: .12em; }
  .footer .tiny { font-size: 12px; opacity: .92; }
</style>
</head>
<body>
  <div class="flex" id="flex">
    <div class="corner-tr"></div>
    <div class="header">
      <img src="data:image/jpeg;base64,__LOGO__" alt="LGU Logo" />
      <div class="header-text">
        <h1>LAHORE GARRISON<br/>UNIVERSITY</h1>
        <p>Discipline | Knowledge | Excellence</p>
      </div>
    </div>

    <div class="title-block">
      <h2>Smart AI Bus<br/>Monitoring System</h2>
      <div class="sub">Live Tracking, ML ETA &amp; Campus Transport Operations</div>
      <div class="members">
        Muhammad Haider (Sp-23/BSCS/009)<br/>
        Muhammad Ali (Sp-23/BSCS/070)
      </div>
    </div>

    <div class="section">
      <div class="pill">Abstract</div>
      <div class="row">
        <p class="abstract-text">
          Smart AI Bus Monitoring System is a web-based campus transport platform for Lahore Garrison University.
          It replaces manual coordination with role-based dashboards, live browser GPS tracking, ML-assisted ETA,
          QR boarding verification, fee awareness, analytics and alerts—keeping the server as the authority for
          permissions and trip state.
        </p>
        <div class="bus-card">
          <div class="icon">🚌</div>
          <strong>Campus Fleet Ops</strong>
          <span>GPS · ETA · Boarding · RBAC</span>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="pill">Key Features</div>
      <div class="features">
        <ul class="feat-list">
          <li><span class="feat-ico">📍</span> Live GPS Tracking</li>
          <li><span class="feat-ico">⏱</span> ML-Based ETA</li>
          <li><span class="feat-ico">▦</span> QR Boarding Verify</li>
          <li><span class="feat-ico">🛡</span> Role-Based Dashboards</li>
        </ul>
        <div class="map-panel" aria-hidden="true">
          <div class="route"></div>
          <div class="bus-dot"></div>
          <div class="pin" style="left:18%; top:58%"></div>
          <div class="pin" style="left:72%; top:34%"></div>
          <div class="pin" style="left:88%; top:62%"></div>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="pill">Methodology</div>
      <div class="method">
        <div class="step"><div class="circle">1</div><label>Fleet<br/>Setup</label></div>
        <div class="arrow">→</div>
        <div class="step"><div class="circle">2</div><label>Live GPS<br/>Stream</label></div>
        <div class="arrow">→</div>
        <div class="step"><div class="circle">3</div><label>ML ETA<br/>Engine</label></div>
        <div class="arrow">→</div>
        <div class="step"><div class="circle">4</div><label>Boarding<br/>&amp; Alerts</label></div>
      </div>
    </div>

    <div class="section">
      <div class="pill">Results</div>
      <div class="results">
        <div class="chart">
          <h4>Operational Visibility (illustrative)</h4>
          <div class="bars">
            <div class="bar-wrap"><div class="bar a">62%</div><span>Manual System</span></div>
            <div class="bar-wrap"><div class="bar b">95%</div><span>Proposed System</span></div>
          </div>
        </div>
        <ul class="checks">
          <li>Live trip visibility</li>
          <li>Faster coordination</li>
          <li>Secure RBAC access</li>
          <li>Honest integrations</li>
        </ul>
      </div>
    </div>

    <div class="section" style="padding-bottom: 140px;">
      <div class="pill">Conclusion</div>
      <p class="conclusion">
        The proposed system improves campus bus monitoring at LGU by unifying live tracking, ETA assistance,
        boarding control and management analytics into one authenticated web platform suitable for FYP demonstration
        and future institutional adoption.
      </p>
    </div>

    <div class="footer">
      <div class="wave"></div>
      <div class="yr">FYP - 2026</div>
      <div class="tiny">Department of Computer Science · Lahore Garrison University</div>
    </div>
  </div>
</body>
</html>
"""

html = html.replace("__LOGO__", b64)
out = ROOT / "docs/flex/Smart_AI_Bus_FYP_Flex.html"
out.write_text(html, encoding="utf-8")
print("wrote", out)
