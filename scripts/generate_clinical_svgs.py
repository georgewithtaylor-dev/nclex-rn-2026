"""生成 21 张原创专业临床医学 SVG 矢量图至 frontend/public/clinical-media/。

包含：
- 12 张心电图（ECG）标准粉红 1mm/5mm 网格走纸图（25 mm/s, 10 mm/mV）
- 4 张胎心监护（EFM/FHR）双通道图（上胎心 30-240 bpm + 下宫缩 TOCO）
- 5 张临床护理与解剖示意图
"""

import math
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "frontend" / "public" / "clinical-media"


def _ecg_shell(title: str, subtitle: str, wave_paths: list[str], extra_svg: str = "", width: int = 860, height: int = 240) -> str:
    # 5 mm = 20 px, 1 mm = 4 px (standard 25 mm/s, 10 mm/mV visual grid)
    gx0, gy0, gw, gh = 20, 44, width - 40, 160
    grid_lines = []
    for x in range(gx0, gx0 + gw + 1, 4):
        is_major = (x - gx0) % 20 == 0
        stroke = "#e5a0ad" if is_major else "#f4d2d9"
        sw = "1.0" if is_major else "0.5"
        grid_lines.append(f'<line x1="{x}" y1="{gy0}" x2="{x}" y2="{gy0 + gh}" stroke="{stroke}" stroke-width="{sw}"/>')
    for y in range(gy0, gy0 + gh + 1, 4):
        is_major = (y - gy0) % 20 == 0
        stroke = "#e5a0ad" if is_major else "#f4d2d9"
        sw = "1.0" if is_major else "0.5"
        grid_lines.append(f'<line x1="{gx0}" y1="{y}" x2="{gx0 + gw}" y2="{y}" stroke="{stroke}" stroke-width="{sw}"/>')

    # Calibration pulse (10 mm tall = 40 px, 5 mm wide = 20 px)
    base_y = gy0 + 100
    cal = (
        f'<path d="M {gx0 + 4} {base_y} L {gx0 + 10} {base_y} L {gx0 + 10} {base_y - 40} '
        f'L {gx0 + 30} {base_y - 40} L {gx0 + 30} {base_y} L {gx0 + 36} {base_y}" '
        f'fill="none" stroke="#111827" stroke-width="2" stroke-linejoin="miter"/>'
    )
    # 1-second tick marks along bottom of grid (every 25 mm = 100 px)
    ticks = []
    for sec, x in enumerate(range(gx0 + 60, gx0 + gw + 1, 100)):
        ticks.append(f'<line x1="{x}" y1="{gy0 + gh}" x2="{x}" y2="{gy0 + gh + 6}" stroke="#64748b" stroke-width="1"/>')
        ticks.append(f'<text x="{x}" y="{gy0 + gh + 17}" font-size="9" text-anchor="middle" fill="#64748b" font-family="Arial, sans-serif">{sec}s</text>')

    waves_str = "\n  ".join(wave_paths)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}" role="img" aria-label="{title}">
  <rect width="{width}" height="{height}" fill="#ffffff"/>
  <rect x="{gx0}" y="{gy0}" width="{gw}" height="{gh}" fill="#fff7f8" stroke="#d88292" stroke-width="1.2"/>
  <g>{"".join(grid_lines)}</g>
  <text x="{gx0}" y="22" font-size="14" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">{title}</text>
  <text x="{gx0}" y="36" font-size="11" fill="#475569" font-family="Arial, sans-serif">{subtitle}</text>
  <text x="{gx0 + gw}" y="36" font-size="10" text-anchor="end" fill="#475569" font-family="Arial, sans-serif">25 mm/s | 10 mm/mV | 1 small box = 0.04 s | 1 large box = 0.20 s</text>
  {cal}
  {waves_str}
  {extra_svg}
  {"".join(ticks)}
</svg>
'''


def _pts(points: list[tuple[float, float]]) -> str:
    return " ".join(f"{'M' if i == 0 else 'L'} {x:.1f} {y:.1f}" for i, (x, y) in enumerate(points))


def _add_pqrst(
    pts: list[tuple[float, float]],
    x0: float,
    base_y: float,
    *,
    show_p: bool = True,
    p_amp: float = 8.0,
    pr_len: float = 16.0,
    qrs_w: float = 8.0,
    r_amp: float = 48.0,
    s_amp: float = 12.0,
    q_amp: float = 5.0,
    st_elev: float = 0.0,
    t_amp: float = 15.0,
    t_width: float = 20.0,
    t_delay: float = 16.0,
    peaked_t: bool = False,
    scooped_st: bool = False,
) -> float:
    x = x0
    if show_p:
        pts.extend([
            (x, base_y),
            (x + 3, base_y - p_amp * 0.55),
            (x + 6, base_y - p_amp),
            (x + 9, base_y - p_amp * 0.55),
            (x + 12, base_y),
        ])
        x += pr_len
    else:
        pts.append((x, base_y))
    # QRS
    pts.extend([
        (x, base_y),
        (x + qrs_w * 0.2, base_y + q_amp),
        (x + qrs_w * 0.5, base_y - r_amp),
        (x + qrs_w * 0.8, base_y + s_amp),
        (x + qrs_w, base_y - st_elev),
    ])
    x += qrs_w
    # ST segment
    if scooped_st:
        pts.extend([
            (x + 4, base_y + 7),
            (x + 10, base_y + 11),
            (x + 16, base_y + 8),
            (x + 20, base_y + 1),
        ])
        x += 20
    elif st_elev != 0:
        pts.extend([
            (x + 6, base_y - st_elev * 1.1),
            (x + 14, base_y - st_elev * 0.95),
            (x + 20, base_y - st_elev * 0.65),
        ])
        x += 20
    else:
        pts.append((x + t_delay, base_y))
        x += t_delay
    # T wave
    if peaked_t:
        pts.extend([
            (x + t_width * 0.25, base_y - t_amp * 0.45),
            (x + t_width * 0.5, base_y - t_amp),
            (x + t_width * 0.75, base_y - t_amp * 0.45),
            (x + t_width, base_y),
        ])
    else:
        pts.extend([
            (x + t_width * 0.25, base_y - t_amp * 0.6),
            (x + t_width * 0.55, base_y - t_amp),
            (x + t_width * 0.8, base_y - t_amp * 0.5),
            (x + t_width, base_y),
        ])
    return x + t_width


def _add_pvc(pts: list[tuple[float, float]], x0: float, base_y: float, inverted: bool = True) -> float:
    x = x0
    if inverted:
        pts.extend([
            (x, base_y),
            (x + 4, base_y - 10),
            (x + 10, base_y + 44),
            (x + 18, base_y - 6),
            (x + 24, base_y - 18),
            (x + 32, base_y - 12),
            (x + 38, base_y),
        ])
    else:
        pts.extend([
            (x, base_y),
            (x + 4, base_y + 10),
            (x + 10, base_y - 46),
            (x + 18, base_y + 14),
            (x + 26, base_y + 20),
            (x + 34, base_y + 8),
            (x + 40, base_y),
        ])
    return x + 40


def make_ecg_afib() -> str:
    rng = random.Random(101)
    base_y = 144.0
    pts: list[tuple[float, float]] = [(60.0, base_y)]
    rr_list = [78, 128, 66, 108, 144, 72, 96, 118]
    x = 68.0
    for rr in rr_list:
        target = x + rr - 44
        if target > 820:
            break
        # fibrillatory baseline
        fx = x
        while fx < target:
            pts.append((fx, base_y + rng.uniform(-4.0, 4.0)))
            fx += 6.0
        _add_pqrst(pts, target, base_y, show_p=False, qrs_w=8.0, r_amp=46.0, s_amp=10.0, t_amp=12.0, t_delay=14.0)
        x = pts[-1][0]
    while x < 832:
        pts.append((x, base_y + rng.uniform(-4.0, 4.0)))
        x += 6.0
    return _ecg_shell(
        "Lead II Rhythm Strip — Telemetry Monitor",
        "Continuous bedside strip (6-second sample)",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="1.9" stroke-linejoin="round"/>'],
    )


def make_ecg_aflutter() -> str:
    base_y = 144.0
    pts: list[tuple[float, float]] = []
    # Sawtooth flutter waves every 24 px (~250/min atrial rate), QRS every 4th wave (~63/min)
    x = 60.0
    idx = 0
    while x < 810:
        if idx % 4 == 0 and x < 775:
            pts.extend([
                (x, base_y + 10),
                (x + 4, base_y - 46),
                (x + 8, base_y + 12),
                (x + 14, base_y - 9),
                (x + 22, base_y + 10),
            ])
        else:
            pts.extend([
                (x, base_y + 10),
                (x + 12, base_y - 10),
                (x + 22, base_y + 10),
            ])
        x += 24.0
        idx += 1
    return _ecg_shell(
        "Lead II Rhythm Strip — Telemetry Monitor",
        "Continuous bedside strip (regular atrial activity)",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="1.9" stroke-linejoin="round"/>'],
    )


def make_ecg_vtach() -> str:
    base_y = 136.0
    pts: list[tuple[float, float]] = []
    # Wide monomorphic QRS ~180 bpm -> cycle = 33 px (1.65 large boxes)
    x = 60.0
    while x < 828:
        pts.extend([
            (x, base_y + 14),
            (x + 6, base_y - 44),
            (x + 14, base_y - 50),
            (x + 20, base_y + 4),
            (x + 26, base_y + 42),
            (x + 33, base_y + 14),
        ])
        x += 33.0
    return _ecg_shell(
        "Lead II Rhythm Strip — Rapid Response Monitor",
        "Acute rhythm change — wide-complex tachycardia",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="2.1" stroke-linejoin="round"/>'],
    )


def make_ecg_vfib() -> str:
    rng = random.Random(202)
    base_y = 128.0
    pts: list[tuple[float, float]] = []
    x = 60.0
    phase = 0.0
    while x <= 832:
        amp = 28 + 16 * math.sin(phase * 0.27)
        y = base_y + amp * math.sin(phase) + rng.uniform(-12, 12)
        pts.append((x, y))
        x += 5.5
        phase += rng.uniform(0.7, 1.35)
    return _ecg_shell(
        "Lead II Rhythm Strip — Code Blue Monitor",
        "No palpable pulse — chaotic electrical tracing",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="2.0" stroke-linejoin="round"/>'],
    )


def make_ecg_torsades() -> str:
    base_y = 128.0
    pts: list[tuple[float, float]] = []
    # Amplitude spindle twisting around baseline
    x = 60.0
    t = 0.0
    while x <= 832:
        envelope = 10 + 46 * abs(math.sin(t * 0.14))
        carrier = math.sin(t * 1.18 + 0.25 * math.sin(t * 0.28))
        y = base_y + envelope * carrier
        pts.append((x, y))
        x += 3.5
        t += 0.22
    return _ecg_shell(
        "Lead II Rhythm Strip — Polymorphic Tracing",
        "Continuous telemetry during acute syncope episode",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="1.95" stroke-linejoin="round"/>'],
    )


def make_ecg_chb() -> str:
    base_y = 144.0
    # Regular P waves every 72 px (~83/min), regular wide ventricular escape QRS every 182 px (~33/min)
    p_centers = [80 + i * 72 for i in range(11)]
    qrs_starts = [110, 292, 474, 656]
    pts: list[tuple[float, float]] = []
    x = 60.0
    while x <= 830:
        y = base_y
        # Add P wave if not obscured completely
        for pc in p_centers:
            dx = x - pc
            if abs(dx) < 8:
                y -= 10.0 * math.cos(dx / 8.0 * math.pi / 2.0)
        # Add wide escape QRS + discordant T
        for qs in qrs_starts:
            dx = x - qs
            if 0 <= dx < 6:
                y += dx * 1.2
            elif 6 <= dx < 12:
                y -= (dx - 6) * 8.0 - 7
            elif 12 <= dx < 18:
                y += (dx - 12) * 11.0 - 41
            elif 18 <= dx < 24:
                y -= (dx - 18) * 4.2 - 25
            elif 34 <= dx < 60:
                y -= 14.0 * math.sin((dx - 34) / 26.0 * math.pi)
        pts.append((x, y))
        x += 2.0
    return _ecg_shell(
        "Lead II Rhythm Strip — Telemetry Monitor",
        "Dizziness and syncope — AV dissociation tracing",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="1.9" stroke-linejoin="round"/>'],
    )


def make_ecg_hyperkalemia() -> str:
    base_y = 148.0
    pts: list[tuple[float, float]] = [(60.0, base_y)]
    x = 76.0
    while x < 760:
        # Flattened/absent P wave, widened QRS (18 px), tall narrow peaked tented T wave (42 px)
        pts.append((x, base_y))
        x = _add_pqrst(
            pts,
            x,
            base_y,
            show_p=True,
            p_amp=2.5,
            pr_len=24.0,
            qrs_w=18.0,
            r_amp=44.0,
            s_amp=14.0,
            t_amp=42.0,
            t_width=22.0,
            t_delay=8.0,
            peaked_t=True,
        )
        x += 48.0
    pts.append((832.0, base_y))
    return _ecg_shell(
        "12-Lead Strip (Lead V3) — Electrolyte Alert",
        "Client with acute kidney injury and oliguria",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="2.0" stroke-linejoin="round"/>'],
    )


def make_ecg_stemi() -> str:
    base_y = 148.0
    pts: list[tuple[float, float]] = [(60.0, base_y)]
    x = 78.0
    while x < 765:
        x = _add_pqrst(
            pts,
            x,
            base_y,
            show_p=True,
            p_amp=7.0,
            pr_len=16.0,
            qrs_w=10.0,
            q_amp=9.0,
            r_amp=46.0,
            s_amp=4.0,
            st_elev=22.0,
            t_amp=30.0,
            t_width=20.0,
            t_delay=12.0,
        )
        x += 58.0
    pts.append((832.0, base_y))
    return _ecg_shell(
        "Anterior Precordial Lead (V2–V4)",
        "Client reporting crushing substernal chest pressure and diaphoresis",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="2.05" stroke-linejoin="round"/>'],
    )


def make_ecg_sinus_brady() -> str:
    base_y = 144.0
    pts: list[tuple[float, float]] = [(60.0, base_y)]
    # ~44 bpm => ~136 px per beat
    x = 80.0
    for _ in range(5):
        if x > 760:
            break
        pts.append((x, base_y))
        x = _add_pqrst(pts, x, base_y, show_p=True, p_amp=8.0, pr_len=18.0, qrs_w=8.0, r_amp=48.0, s_amp=10.0, t_amp=14.0, t_delay=18.0)
        x += 92.0
    pts.append((832.0, base_y))
    return _ecg_shell(
        "Lead II Rhythm Strip — Regular Slow Rhythm",
        "Constant P-P and R-R intervals with 1:1 AV conduction",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="1.9" stroke-linejoin="round"/>'],
    )


def make_ecg_pacemaker_ftc() -> str:
    base_y = 144.0
    pts: list[tuple[float, float]] = [(60.0, base_y)]
    # Every 105 px emit pacemaker spike; beats 1, 2, 4, 6 capture; beats 3 and 5 fail to capture (no QRS)
    spikes_captured = [True, True, False, True, False, True, True]
    x = 88.0
    for cap in spikes_captured:
        if x > 780:
            break
        # pacing spike
        pts.extend([(x, base_y), (x, base_y - 26), (x + 1.5, base_y + 12), (x + 2.5, base_y)])
        if cap:
            _add_pqrst(pts, x + 3.0, base_y, show_p=False, qrs_w=16.0, r_amp=44.0, s_amp=12.0, t_amp=14.0, t_delay=10.0)
        else:
            pts.append((x + 65.0, base_y))
        x += 105.0
    pts.append((832.0, base_y))
    return _ecg_shell(
        "Lead II Rhythm Strip — Permanent Pacemaker Evaluation",
        "Ventricular demand pacemaker set at 60 pulses/min",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="1.9" stroke-linejoin="round"/>'],
    )


def make_ecg_digoxin_pvcs() -> str:
    base_y = 144.0
    pts: list[tuple[float, float]] = [(60.0, base_y)]
    # Sinus beat with scooped ST segment ("reverse check mark") alternating with PVC (bigeminy)
    x = 74.0
    for _ in range(4):
        if x > 740:
            break
        pts.append((x, base_y))
        x = _add_pqrst(
            pts,
            x,
            base_y,
            show_p=True,
            p_amp=7.0,
            pr_len=16.0,
            qrs_w=8.0,
            r_amp=46.0,
            s_amp=8.0,
            t_amp=10.0,
            t_delay=12.0,
            scooped_st=True,
        )
        x += 22.0
        pts.append((x, base_y))
        x = _add_pvc(pts, x, base_y, inverted=False)
        x += 62.0
    pts.append((832.0, base_y))
    return _ecg_shell(
        "Lead II Rhythm Strip — Cardiac Glycoside Therapy",
        "Client reporting nausea, anorexia, and yellow-green visual halos",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="1.9" stroke-linejoin="round"/>'],
    )


def make_ecg_pvc_trigeminy() -> str:
    base_y = 144.0
    pts: list[tuple[float, float]] = [(60.0, base_y)]
    # Two normal sinus beats followed by 1 PVC + compensatory pause
    x = 72.0
    for _ in range(2):
        pts.append((x, base_y))
        x = _add_pqrst(pts, x, base_y, show_p=True, p_amp=8.0, pr_len=16.0, qrs_w=8.0, r_amp=48.0, s_amp=10.0, t_amp=14.0, t_delay=14.0)
        x += 40.0
        pts.append((x, base_y))
        x = _add_pqrst(pts, x, base_y, show_p=True, p_amp=8.0, pr_len=16.0, qrs_w=8.0, r_amp=48.0, s_amp=10.0, t_amp=14.0, t_delay=14.0)
        x += 26.0
        pts.append((x, base_y))
        x = _add_pvc(pts, x, base_y, inverted=True)
        x += 78.0
    if x < 760:
        pts.append((x, base_y))
        _add_pqrst(pts, x, base_y, show_p=True, p_amp=8.0, pr_len=16.0, qrs_w=8.0, r_amp=48.0, s_amp=10.0, t_amp=14.0, t_delay=14.0)
    pts.append((832.0, base_y))
    return _ecg_shell(
        "Lead II Rhythm Strip — Telemetry Monitor",
        "Client with palpitations after acute myocardial infarction",
        [f'<path d="{_pts(pts)}" fill="none" stroke="#111827" stroke-width="1.9" stroke-linejoin="round"/>'],
    )


def _fhr_shell(title: str, subtitle: str, fhr_pts: list[tuple[float, float]], toco_pts: list[tuple[float, float]]) -> str:
    width, height = 860, 320
    gx0, gw = 56, 774
    fhr_y0, fhr_h = 46, 150  # maps 240 -> y0, 30 -> y0+150
    toco_y0, toco_h = 216, 76  # maps 100 -> y0, 0 -> y0+76
    grid = []
    # horizontal lines FHR (every 30 bpm)
    for bpm in range(30, 241, 30):
        y = fhr_y0 + (240 - bpm) / 210.0 * fhr_h
        is_band = bpm in (120, 150, 180)
        stroke = "#d99aa6" if is_band else "#f2cfd6"
        grid.append(f'<line x1="{gx0}" y1="{y:.1f}" x2="{gx0 + gw}" y2="{y:.1f}" stroke="{stroke}" stroke-width="0.9"/>')
        grid.append(f'<text x="{gx0 - 6}" y="{y + 3:.1f}" font-size="9" text-anchor="end" fill="#475569" font-family="Arial, sans-serif">{bpm}</text>')
    # horizontal lines TOCO
    for val in (0, 25, 50, 75, 100):
        y = toco_y0 + (100 - val) / 100.0 * toco_h
        grid.append(f'<line x1="{gx0}" y1="{y:.1f}" x2="{gx0 + gw}" y2="{y:.1f}" stroke="#e7c6cd" stroke-width="0.8"/>')
        grid.append(f'<text x="{gx0 - 6}" y="{y + 3:.1f}" font-size="9" text-anchor="end" fill="#475569" font-family="Arial, sans-serif">{val}</text>')
    # vertical minute grid (10-min strip, 1 min = gw/10)
    for m in range(11):
        x = gx0 + m * (gw / 10.0)
        grid.append(f'<line x1="{x:.1f}" y1="{fhr_y0}" x2="{x:.1f}" y2="{fhr_y0 + fhr_h}" stroke="#e9b4be" stroke-width="0.8"/>')
        grid.append(f'<line x1="{x:.1f}" y1="{toco_y0}" x2="{x:.1f}" y2="{toco_y0 + toco_h}" stroke="#e9b4be" stroke-width="0.8"/>')
        grid.append(f'<text x="{x:.1f}" y="{toco_y0 + toco_h + 14}" font-size="9" text-anchor="middle" fill="#64748b" font-family="Arial, sans-serif">{m} min</text>')

    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}" role="img" aria-label="{title}">
  <rect width="{width}" height="{height}" fill="#ffffff"/>
  <text x="{gx0}" y="22" font-size="14" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">{title}</text>
  <text x="{gx0}" y="36" font-size="11" fill="#475569" font-family="Arial, sans-serif">{subtitle}</text>
  <rect x="{gx0}" y="{fhr_y0}" width="{gw}" height="{fhr_h}" fill="#fff7f8" stroke="#c97b89" stroke-width="1.2"/>
  <rect x="{gx0}" y="{toco_y0}" width="{gw}" height="{toco_h}" fill="#fff7f8" stroke="#c97b89" stroke-width="1.2"/>
  <rect x="{gx0}" y="{fhr_y0 + (240 - 160)/210*fhr_h:.1f}" width="{gw}" height="{(160 - 110)/210*fhr_h:.1f}" fill="#10b981" fill-opacity="0.08"/>
  <g>{"".join(grid)}</g>
  <text x="16" y="{fhr_y0 + fhr_h/2:.1f}" font-size="10" font-weight="700" fill="#0f172a" transform="rotate(-90 16 {fhr_y0 + fhr_h/2:.1f})" text-anchor="middle" font-family="Arial, sans-serif">FHR (bpm)</text>
  <text x="16" y="{toco_y0 + toco_h/2:.1f}" font-size="10" font-weight="700" fill="#0f172a" transform="rotate(-90 16 {toco_y0 + toco_h/2:.1f})" text-anchor="middle" font-family="Arial, sans-serif">TOCO (mm Hg)</text>
  <path d="{_pts(fhr_pts)}" fill="none" stroke="#1d4ed8" stroke-width="2.0" stroke-linejoin="round"/>
  <path d="{_pts(toco_pts)}" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linejoin="round"/>
</svg>
'''


def _fhr_y(bpm: float) -> float:
    return 46.0 + (240.0 - bpm) / 210.0 * 150.0


def _toco_y(val: float) -> float:
    return 216.0 + (100.0 - val) / 100.0 * 76.0


def _build_fhr_strip(kind: str) -> str:
    rng = random.Random({"late": 301, "variable": 302, "early": 303, "accel": 304}[kind])
    gx0, gw = 56.0, 774.0
    fhr_pts, toco_pts = [], []
    # Contractions centered at t=2.0, 5.2, 8.2 min
    uc_centers = [2.0, 5.2, 8.2]
    for i in range(260):
        t = i / 259.0 * 10.0
        x = gx0 + (t / 10.0) * gw
        uc = 12.0
        for c in uc_centers:
            d = (t - c) / 0.72
            if abs(d) < 1.35:
                uc += 58.0 * math.exp(-d * d * 2.1)
        bpm = 140.0 + (rng.uniform(-2.0, 2.0) if kind == "late" else rng.uniform(-5.5, 5.5))
        if kind == "late":
            # Minimal variability + deceleration nadir delayed 0.55 min after contraction peak
            for c in uc_centers:
                d = (t - (c + 0.55)) / 0.65
                if abs(d) < 1.4:
                    bpm -= 38.0 * math.exp(-d * d * 2.3)
        elif kind == "early":
            # Mirror image of contractions (nadir aligns with peak)
            for c in uc_centers:
                d = (t - c) / 0.62
                if abs(d) < 1.35:
                    bpm -= 28.0 * math.exp(-d * d * 2.4)
        elif kind == "variable":
            # Abrupt V/W shaped drops independent of contraction peak
            drops = [(1.6, 58.0), (4.85, 62.0), (7.6, 52.0)]
            for c, depth in drops:
                dist = abs(t - c)
                if dist < 0.36:
                    bpm -= depth * (1.0 - dist / 0.36)
        elif kind == "accel":
            bpm = 135.0 + rng.uniform(-7.0, 7.0)
            for ac in (1.5, 4.4, 7.2):
                d = (t - ac) / 0.35
                if abs(d) < 1.5:
                    bpm += 24.0 * math.exp(-d * d * 2.2)
            uc = 10.0 + rng.uniform(-1.5, 1.5)
        fhr_pts.append((x, _fhr_y(max(45.0, min(225.0, bpm)))))
        toco_pts.append((x, _toco_y(max(0.0, min(98.0, uc)))))

    titles = {
        "late": ("Electronic Fetal Monitoring Strip — Active Labor", "External ultrasound and TOCO tracing (10-minute window)"),
        "variable": ("Electronic Fetal Monitoring Strip — Second Stage Labor", "External ultrasound and TOCO tracing (10-minute window)"),
        "early": ("Electronic Fetal Monitoring Strip — Active Phase Labor", "External ultrasound and TOCO tracing (10-minute window)"),
        "accel": ("Nonstress Test (NST) Tracing — 34 Weeks' Gestation", "20-minute window compressed to 10-division display"),
    }
    return _fhr_shell(titles[kind][0], titles[kind][1], fhr_pts, toco_pts)


def make_chest_tube_svg() -> str:
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 340" width="820" height="340" role="img" aria-label="Three-Chamber Chest Tube Drainage System">
  <rect width="820" height="340" fill="#ffffff"/>
  <text x="24" y="28" font-size="16" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">Three-Chamber Water-Seal Chest Drainage System</text>
  <text x="24" y="46" font-size="11" fill="#475569" font-family="Arial, sans-serif">Bedside observation 4 hours post-insertion for spontaneous pneumothorax</text>

  <!-- Main unit casing -->
  <rect x="60" y="70" width="700" height="230" rx="12" fill="#f8fafc" stroke="#334155" stroke-width="2.2"/>

  <!-- Tubing from client -->
  <path d="M 20 100 L 145 100 L 145 130" fill="none" stroke="#64748b" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="24" y="90" font-size="10" font-weight="700" fill="#334155" font-family="Arial, sans-serif">From Client</text>

  <!-- Chamber C: Collection Chamber (Right? Let's place Collection Left, Water Seal Center, Suction Right) -->
  <rect x="85" y="100" width="210" height="176" rx="6" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/>
  <rect x="86" y="220" width="208" height="55" rx="4" fill="#fca5a5" fill-opacity="0.65"/>
  <line x1="86" y1="220" x2="294" y2="220" stroke="#b91c1c" stroke-width="1.5"/>
  <text x="190" y="122" font-size="12" font-weight="700" text-anchor="middle" fill="#0f172a" font-family="Arial, sans-serif">Collection Chamber</text>
  <text x="190" y="142" font-size="10" text-anchor="middle" fill="#475569" font-family="Arial, sans-serif">Serosanguinous output:</text>
  <text x="190" y="158" font-size="11" font-weight="700" text-anchor="middle" fill="#991b1b" font-family="Arial, sans-serif">65 mL over past 4 hours</text>
  <text x="190" y="252" font-size="10" text-anchor="middle" fill="#7f1d1d" font-family="Arial, sans-serif">Fluid level marked hourly</text>

  <!-- Connector tube -->
  <path d="M 295 145 L 345 145 L 345 245" fill="none" stroke="#94a3b8" stroke-width="5"/>

  <!-- Chamber B: Water-Seal Chamber (Center) -->
  <rect x="315" y="100" width="190" height="176" rx="6" fill="#ffffff" stroke="#0284c7" stroke-width="2"/>
  <rect x="316" y="210" width="188" height="65" rx="4" fill="#bae6fd" fill-opacity="0.78"/>
  <text x="410" y="122" font-size="12" font-weight="700" text-anchor="middle" fill="#0369a1" font-family="Arial, sans-serif">Water-Seal Chamber</text>
  <text x="410" y="140" font-size="10" text-anchor="middle" fill="#475569" font-family="Arial, sans-serif">2 cm sterile water mark</text>
  <!-- Submerged tube + continuous bubbles -->
  <line x1="370" y1="150" x2="370" y2="256" stroke="#475569" stroke-width="6"/>
  <circle cx="370" cy="240" r="4.5" fill="#ffffff" stroke="#0284c7" stroke-width="1.3"/>
  <circle cx="379" cy="229" r="5" fill="#ffffff" stroke="#0284c7" stroke-width="1.3"/>
  <circle cx="364" cy="221" r="4" fill="#ffffff" stroke="#0284c7" stroke-width="1.3"/>
  <circle cx="385" cy="215" r="5.5" fill="#ffffff" stroke="#0284c7" stroke-width="1.3"/>
  <circle cx="374" cy="203" r="4" fill="#ffffff" stroke="#0284c7" stroke-width="1.3"/>
  <circle cx="395" cy="224" r="3.5" fill="#ffffff" stroke="#0284c7" stroke-width="1.3"/>
  <text x="415" y="182" font-size="10.5" font-weight="700" text-anchor="middle" fill="#b91c1c" font-family="Arial, sans-serif">Continuous vigorous</text>
  <text x="415" y="196" font-size="10.5" font-weight="700" text-anchor="middle" fill="#b91c1c" font-family="Arial, sans-serif">bubbling (nonstop)</text>
  <text x="410" y="264" font-size="10" text-anchor="middle" fill="#0369a1" font-family="Arial, sans-serif">Tidaling absent</text>

  <!-- Connector to Suction -->
  <path d="M 505 145 L 555 145" fill="none" stroke="#94a3b8" stroke-width="5"/>

  <!-- Chamber A: Wet Suction Control -->
  <rect x="525" y="100" width="210" height="176" rx="6" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/>
  <rect x="526" y="170" width="208" height="105" rx="4" fill="#dbeafe" fill-opacity="0.72"/>
  <text x="630" y="122" font-size="12" font-weight="700" text-anchor="middle" fill="#0f172a" font-family="Arial, sans-serif">Suction Control Chamber</text>
  <text x="630" y="140" font-size="10" text-anchor="middle" fill="#475569" font-family="Arial, sans-serif">Prescribed: -20 cm H2O</text>
  <circle cx="622" cy="235" r="3.5" fill="#ffffff" stroke="#2563eb" stroke-width="1.2"/>
  <circle cx="634" cy="212" r="3.5" fill="#ffffff" stroke="#2563eb" stroke-width="1.2"/>
  <circle cx="626" cy="186" r="3.5" fill="#ffffff" stroke="#2563eb" stroke-width="1.2"/>
  <text x="630" y="255" font-size="10" font-weight="700" text-anchor="middle" fill="#1e40af" font-family="Arial, sans-serif">Gentle steady bubbling</text>

  <!-- Wall suction outlet -->
  <path d="M 735 120 L 795 120" fill="none" stroke="#0f766e" stroke-width="6" stroke-linecap="round"/>
  <text x="770" y="108" font-size="10" font-weight="700" text-anchor="middle" fill="#0f766e" font-family="Arial, sans-serif">To Wall</text>
  <text x="770" y="138" font-size="10" font-weight="700" text-anchor="middle" fill="#0f766e" font-family="Arial, sans-serif">Suction</text>

  <text x="410" y="322" font-size="11" text-anchor="middle" fill="#334155" font-family="Arial, sans-serif">Note: All tubing connections appear intact externally; chest dressing is dry and occlusive.</text>
</svg>
'''


def make_rule_of_nines_svg() -> str:
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 360" width="760" height="360" role="img" aria-label="Adult Burn Distribution Diagram">
  <rect width="760" height="360" fill="#ffffff"/>
  <text x="24" y="28" font-size="16" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">Adult Burn Assessment — Shaded Regions Indicate Deep Partial-Thickness Burns</text>
  <text x="24" y="46" font-size="11" fill="#475569" font-family="Arial, sans-serif">Client weight: 70 kg | Shaded area = burned skin (calculate TBSA using Adult Rule of Nines)</text>

  <!-- Anterior view (left) -->
  <g transform="translate(130, 74)">
    <text x="70" y="0" font-size="13" font-weight="700" text-anchor="middle" fill="#0f172a" font-family="Arial, sans-serif">ANTERIOR VIEW</text>
    <!-- Head (unburned) -->
    <ellipse cx="70" cy="36" rx="22" ry="25" fill="#f1f5f9" stroke="#334155" stroke-width="1.8"/>
    <!-- Anterior Trunk (BURNED = shaded red-orange) -->
    <rect x="42" y="66" width="56" height="96" rx="6" fill="#fb923c" stroke="#9a3412" stroke-width="2"/>
    <text x="70" y="114" font-size="10" font-weight="700" text-anchor="middle" fill="#7c2d12" font-family="Arial, sans-serif">Anterior</text>
    <text x="70" y="128" font-size="10" font-weight="700" text-anchor="middle" fill="#7c2d12" font-family="Arial, sans-serif">Trunk</text>
    <!-- Client Right Arm (viewer's LEFT, BURNED) -->
    <rect x="16" y="68" width="22" height="90" rx="10" fill="#fb923c" stroke="#9a3412" stroke-width="2"/>
    <text x="27" y="116" font-size="9" font-weight="700" text-anchor="middle" fill="#7c2d12" transform="rotate(-90 27 116)" font-family="Arial, sans-serif">R Arm (Ant.)</text>
    <!-- Client Left Arm (unburned) -->
    <rect x="102" y="68" width="22" height="90" rx="10" fill="#f1f5f9" stroke="#334155" stroke-width="1.8"/>
    <!-- Perineum (unburned) -->
    <polygon points="62,162 78,162 70,176" fill="#f1f5f9" stroke="#334155" stroke-width="1.5"/>
    <!-- Client Right Leg (viewer's LEFT, BURNED anterior) -->
    <rect x="44" y="166" width="24" height="106" rx="10" fill="#fb923c" stroke="#9a3412" stroke-width="2"/>
    <text x="56" y="220" font-size="9" font-weight="700" text-anchor="middle" fill="#7c2d12" transform="rotate(-90 56 220)" font-family="Arial, sans-serif">R Leg (Ant.)</text>
    <!-- Client Left Leg (unburned) -->
    <rect x="72" y="166" width="24" height="106" rx="10" fill="#f1f5f9" stroke="#334155" stroke-width="1.8"/>
  </g>

  <!-- Posterior view (right) -->
  <g transform="translate(360, 74)">
    <text x="70" y="0" font-size="13" font-weight="700" text-anchor="middle" fill="#0f172a" font-family="Arial, sans-serif">POSTERIOR VIEW</text>
    <!-- Head -->
    <ellipse cx="70" cy="36" rx="22" ry="25" fill="#f1f5f9" stroke="#334155" stroke-width="1.8"/>
    <!-- Posterior Trunk (unburned) -->
    <rect x="42" y="66" width="56" height="96" rx="6" fill="#f1f5f9" stroke="#334155" stroke-width="1.8"/>
    <!-- Client Right Arm posterior (viewer's RIGHT, BURNED -> full R arm!) -->
    <rect x="102" y="68" width="22" height="90" rx="10" fill="#fb923c" stroke="#9a3412" stroke-width="2"/>
    <text x="113" y="116" font-size="9" font-weight="700" text-anchor="middle" fill="#7c2d12" transform="rotate(-90 113 116)" font-family="Arial, sans-serif">R Arm (Post.)</text>
    <!-- Client Left Arm posterior (unburned) -->
    <rect x="16" y="68" width="22" height="90" rx="10" fill="#f1f5f9" stroke="#334155" stroke-width="1.8"/>
    <!-- Legs (both posterior unburned) -->
    <rect x="44" y="166" width="24" height="106" rx="10" fill="#f1f5f9" stroke="#334155" stroke-width="1.8"/>
    <rect x="72" y="166" width="24" height="106" rx="10" fill="#f1f5f9" stroke="#334155" stroke-width="1.8"/>
  </g>

  <!-- Legend -->
  <rect x="550" y="96" width="186" height="156" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.4"/>
  <text x="566" y="120" font-size="12" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">Legend</text>
  <rect x="566" y="136" width="18" height="14" rx="3" fill="#fb923c" stroke="#9a3412" stroke-width="1.5"/>
  <text x="592" y="147" font-size="11" fill="#334155" font-family="Arial, sans-serif">Deep partial-thickness</text>
  <rect x="566" y="162" width="18" height="14" rx="3" fill="#f1f5f9" stroke="#334155" stroke-width="1.4"/>
  <text x="592" y="173" font-size="11" fill="#334155" font-family="Arial, sans-serif">Unburned skin</text>
  <text x="566" y="202" font-size="10.5" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">Affected zones:</text>
  <text x="566" y="218" font-size="10.5" fill="#334155" font-family="Arial, sans-serif">• Entire right arm</text>
  <text x="566" y="233" font-size="10.5" fill="#334155" font-family="Arial, sans-serif">• Entire anterior trunk</text>
  <text x="566" y="248" font-size="10.5" fill="#334155" font-family="Arial, sans-serif">• Anterior right leg only</text>
</svg>
'''


def make_pressure_injury_svg() -> str:
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 320" width="800" height="320" role="img" aria-label="Cross-Sectional Pressure Injury Diagram">
  <rect width="800" height="320" fill="#ffffff"/>
  <text x="24" y="28" font-size="16" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">Sacral Wound — Cross-Sectional Skin Layer Assessment</text>
  <text x="24" y="46" font-size="11" fill="#475569" font-family="Arial, sans-serif">Use tissue depth to identify the pressure injury stage and appropriate wound care</text>

  <!-- Skin layers -->
  <!-- Epidermis -->
  <rect x="60" y="92" width="520" height="22" fill="#f6c7a8" stroke="#9a6b4f" stroke-width="1"/>
  <!-- Dermis -->
  <rect x="60" y="114" width="520" height="44" fill="#eab090" stroke="#9a6b4f" stroke-width="1"/>
  <!-- Subcutaneous Fat -->
  <rect x="60" y="158" width="520" height="62" fill="#fde68a" stroke="#b45309" stroke-width="1"/>
  <!-- Muscle / Fascia -->
  <rect x="60" y="220" width="520" height="40" fill="#dc6b6b" stroke="#7f1d1d" stroke-width="1"/>
  <!-- Bone -->
  <rect x="60" y="260" width="520" height="28" fill="#e2e8f0" stroke="#475569" stroke-width="1.2"/>

  <!-- Wound crater extending into subcutaneous fat (NOT into muscle or bone) -->
  <path d="M 190 92 C 210 140, 225 198, 285 204 L 365 204 C 425 198, 435 140, 455 92 Z" fill="#fef3c7" stroke="#991b1b" stroke-width="2"/>
  <!-- Granulation & small slough patches inside base -->
  <ellipse cx="305" cy="196" rx="44" ry="11" fill="#ef4444" fill-opacity="0.72"/>
  <ellipse cx="355" cy="194" rx="26" ry="8" fill="#fef08a" stroke="#ca8a04" stroke-width="1"/>
  <!-- Undermining note arrow -->
  <text x="325" y="148" font-size="11" font-weight="700" text-anchor="middle" fill="#7f1d1d" font-family="Arial, sans-serif">Full-thickness skin loss</text>
  <text x="325" y="164" font-size="10.5" text-anchor="middle" fill="#78350f" font-family="Arial, sans-serif">Adipose tissue &amp; minimal slough visible</text>
  <text x="325" y="244" font-size="10.5" font-weight="700" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif">Intact fascia / muscle — NOT exposed</text>
  <text x="325" y="279" font-size="10.5" font-weight="700" text-anchor="middle" fill="#1e293b" font-family="Arial, sans-serif">Sacral Bone — NOT exposed</text>

  <!-- Right-side labels -->
  <g font-family="Arial, sans-serif" font-size="12" fill="#0f172a">
    <line x1="580" y1="103" x2="608" y2="103" stroke="#64748b" stroke-width="1.2"/>
    <text x="615" y="107" font-weight="700">Epidermis</text>
    <line x1="580" y1="136" x2="608" y2="136" stroke="#64748b" stroke-width="1.2"/>
    <text x="615" y="140" font-weight="700">Dermis</text>
    <line x1="580" y1="189" x2="608" y2="189" stroke="#64748b" stroke-width="1.2"/>
    <text x="615" y="193" font-weight="700">Subcutaneous Fat</text>
    <line x1="580" y1="240" x2="608" y2="240" stroke="#64748b" stroke-width="1.2"/>
    <text x="615" y="244" font-weight="700">Fascia / Muscle</text>
    <line x1="580" y1="274" x2="608" y2="274" stroke="#64748b" stroke-width="1.2"/>
    <text x="615" y="278" font-weight="700">Bone</text>
  </g>
</svg>
'''


def make_ventrogluteal_svg() -> str:
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 780 340" width="780" height="340" role="img" aria-label="Ventrogluteal Intramuscular Injection Landmarks">
  <rect width="780" height="340" fill="#ffffff"/>
  <text x="24" y="28" font-size="16" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">Intramuscular Injection Site — Anatomical Landmarks (Left Hip, Lateral View)</text>
  <text x="24" y="46" font-size="11" fill="#475569" font-family="Arial, sans-serif">Right palm over greater trochanter; index finger toward ASIS; middle finger splayed toward iliac crest</text>

  <!-- Hip silhouette -->
  <path d="M 140 86 C 240 60, 410 70, 500 130 C 540 160, 535 245, 495 292 L 220 292 C 165 240, 120 155, 140 86 Z" fill="#fef3c7" fill-opacity="0.45" stroke="#475569" stroke-width="2"/>

  <!-- Iliac crest arc -->
  <path d="M 215 112 C 295 82, 410 88, 465 130" fill="none" stroke="#334155" stroke-width="3" stroke-dasharray="6 4"/>
  <text x="345" y="84" font-size="11" font-weight="700" text-anchor="middle" fill="#0f172a" font-family="Arial, sans-serif">Iliac Crest</text>

  <!-- Sciatic nerve (safe away from triangle) -->
  <path d="M 455 170 C 448 215, 438 250, 428 292" fill="none" stroke="#d97706" stroke-width="4" stroke-dasharray="7 4"/>
  <text x="488" y="254" font-size="10.5" font-weight="700" fill="#92400e" font-family="Arial, sans-serif">Sciatic Nerve</text>

  <!-- Triangle (ASIS, Iliac Crest, Greater Trochanter) -->
  <polygon points="242,130 375,112 315,232" fill="#0284c7" fill-opacity="0.22" stroke="#0369a1" stroke-width="2.5"/>

  <!-- Landmarks -->
  <circle cx="242" cy="130" r="8" fill="#005A9C"/>
  <circle cx="375" cy="112" r="8" fill="#005A9C"/>
  <circle cx="315" cy="232" r="10" fill="#0f172a"/>
  <!-- Target injection center (center of V triangle) -->
  <circle cx="310" cy="156" r="11" fill="#10b981" stroke="#065f46" stroke-width="2.2"/>
  <line x1="303" y1="156" x2="317" y2="156" stroke="#ffffff" stroke-width="2.2"/>
  <line x1="310" y1="149" x2="310" y2="163" stroke="#ffffff" stroke-width="2.2"/>

  <!-- Callouts -->
  <text x="150" y="135" font-size="11" font-weight="700" text-anchor="end" fill="#005A9C" font-family="Arial, sans-serif">Index Finger (ASIS)</text>
  <line x1="156" y1="131" x2="233" y2="130" stroke="#005A9C" stroke-width="1.4"/>

  <text x="488" y="116" font-size="11" font-weight="700" fill="#005A9C" font-family="Arial, sans-serif">Middle Finger (Iliac Crest)</text>
  <line x1="384" y1="112" x2="480" y2="112" stroke="#005A9C" stroke-width="1.4"/>

  <text x="200" y="238" font-size="11" font-weight="700" text-anchor="end" fill="#0f172a" font-family="Arial, sans-serif">Palm (Greater Trochanter)</text>
  <line x1="206" y1="234" x2="304" y2="232" stroke="#0f172a" stroke-width="1.4"/>

  <rect x="556" y="142" width="198" height="96" rx="10" fill="#ecfdf5" stroke="#10b981" stroke-width="1.5"/>
  <text x="572" y="166" font-size="12" font-weight="700" fill="#065f46" font-family="Arial, sans-serif">Target Zone (Green +)</text>
  <text x="572" y="186" font-size="10.5" fill="#064e3b" font-family="Arial, sans-serif">• Deep muscle layer</text>
  <text x="572" y="203" font-size="10.5" fill="#064e3b" font-family="Arial, sans-serif">• Away from major nerves</text>
  <text x="572" y="220" font-size="10.5" fill="#064e3b" font-family="Arial, sans-serif">• 90° Z-track needle angle</text>
</svg>
'''


def make_iv_comparison_svg() -> str:
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 290" width="820" height="290" role="img" aria-label="Peripheral IV Site Assessment Comparison">
  <rect width="820" height="290" fill="#ffffff"/>
  <text x="24" y="28" font-size="16" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">Peripheral IV Complication Comparison — Bedside Assessment</text>

  <!-- Panel A: Infiltration / Extravasation -->
  <g transform="translate(28, 54)">
    <rect width="368" height="214" rx="12" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.6"/>
    <text x="184" y="26" font-size="13" font-weight="700" text-anchor="middle" fill="#0369a1" font-family="Arial, sans-serif">Site A (Left Forearm — Vesicant Infusion)</text>
    <!-- Forearm -->
    <rect x="44" y="54" width="280" height="72" rx="34" fill="#f6d5c0" stroke="#a67c63" stroke-width="1.6"/>
    <!-- Pale cool edematous swelling -->
    <ellipse cx="188" cy="88" rx="64" ry="26" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.6" stroke-dasharray="4 3"/>
    <!-- Catheter -->
    <line x1="120" y1="88" x2="180" y2="88" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="180" cy="88" r="3" fill="#0369a1"/>
    <text x="20" y="152" font-size="11.5" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">Findings:</text>
    <text x="20" y="170" font-size="11" fill="#334155" font-family="Arial, sans-serif">• Cool, blanched, taut, swollen tissue</text>
    <text x="20" y="187" font-size="11" fill="#334155" font-family="Arial, sans-serif">• Burning pain; no blood return</text>
    <text x="20" y="204" font-size="11" fill="#334155" font-family="Arial, sans-serif">• Slowed/stopped norepinephrine drip</text>
  </g>

  <!-- Panel B: Phlebitis -->
  <g transform="translate(424, 54)">
    <rect width="368" height="214" rx="12" fill="#fff7f7" stroke="#f87171" stroke-width="1.6"/>
    <text x="184" y="26" font-size="13" font-weight="700" text-anchor="middle" fill="#b91c1c" font-family="Arial, sans-serif">Site B (Right Forearm — Antibiotic Drip)</text>
    <!-- Forearm -->
    <rect x="44" y="54" width="280" height="72" rx="34" fill="#f6d5c0" stroke="#a67c63" stroke-width="1.6"/>
    <!-- Red warm palpable venous streak -->
    <path d="M 164 88 L 288 88" stroke="#dc2626" stroke-width="10" stroke-linecap="round" stroke-opacity="0.72"/>
    <path d="M 168 88 L 280 88" stroke="#991b1b" stroke-width="3.5" stroke-linecap="round"/>
    <!-- Catheter -->
    <line x1="116" y1="88" x2="170" y2="88" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>
    <text x="20" y="152" font-size="11.5" font-weight="700" fill="#0f172a" font-family="Arial, sans-serif">Findings:</text>
    <text x="20" y="170" font-size="11" fill="#334155" font-family="Arial, sans-serif">• Warm, erythematous streak along vein</text>
    <text x="20" y="187" font-size="11" fill="#334155" font-family="Arial, sans-serif">• Firm, cord-like, tender palpable vein</text>
    <text x="20" y="204" font-size="11" fill="#334155" font-family="Arial, sans-serif">• Minimal diffuse edema</text>
  </g>
</svg>
'''


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    files = {
        "ecg_afib.svg": make_ecg_afib(),
        "ecg_aflutter.svg": make_ecg_aflutter(),
        "ecg_vtach.svg": make_ecg_vtach(),
        "ecg_vfib.svg": make_ecg_vfib(),
        "ecg_torsades.svg": make_ecg_torsades(),
        "ecg_chb.svg": make_ecg_chb(),
        "ecg_hyperkalemia.svg": make_ecg_hyperkalemia(),
        "ecg_stemi.svg": make_ecg_stemi(),
        "ecg_sinus_brady.svg": make_ecg_sinus_brady(),
        "ecg_pacemaker_ftc.svg": make_ecg_pacemaker_ftc(),
        "ecg_digoxin_pvcs.svg": make_ecg_digoxin_pvcs(),
        "ecg_pvc_trigeminy.svg": make_ecg_pvc_trigeminy(),
        "fhr_late_decel.svg": _build_fhr_strip("late"),
        "fhr_variable_decel.svg": _build_fhr_strip("variable"),
        "fhr_early_decel.svg": _build_fhr_strip("early"),
        "fhr_accelerations.svg": _build_fhr_strip("accel"),
        "chest_tube_3chamber.svg": make_chest_tube_svg(),
        "rule_of_nines_adult.svg": make_rule_of_nines_svg(),
        "pressure_injury_stages.svg": make_pressure_injury_svg(),
        "injection_ventrogluteal.svg": make_ventrogluteal_svg(),
        "iv_extravasation_vs_phlebitis.svg": make_iv_comparison_svg(),
    }
    for name, content in files.items():
        (OUT_DIR / name).write_text(content, encoding="utf-8")
    print(f"OK: generated {len(files)} clinical SVGs in {OUT_DIR}")


if __name__ == "__main__":
    main()
