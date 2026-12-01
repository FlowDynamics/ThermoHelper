/**
 * Alle 28 hochauflösenden Thermodynamik-Vektor-Diagramme (600×340 virtuelles Koordinatensystem)
 * 1:1 Port von Android `ThermoDrawHelpers.kt`, `DiagramsGrundlagenCanvas.kt`,
 * `DiagramsProzesseCanvas.kt` & `DiagramsWaermeDampfCanvas.kt` auf HTML5 2D Canvas (HiDPI Retina).
 */
(function (global) {
  'use strict';

  function thermoPaletteFor(isDark) {
    if (isDark) {
      return {
        ink: '#E2E8F0',
        muted: '#94A3B8',
        canvasBg: '#0C1826',
        cardTint: '#16273B',
        navy: '#60A5FA',
        cyan: '#38BDF8',
        hot: '#F87171',
        warm: '#FB923C',
        cold: '#38BDF8',
        green: '#34D399',
        violet: '#A78BFA',
        grid: '#2B3F56'
      };
    }
    return {
      ink: '#0F172A',
      muted: '#475569',
      canvasBg: '#FFFFFF',
      cardTint: '#F1F7FB',
      navy: '#002B49',
      cyan: '#0080A4',
      hot: '#DC2626',
      warm: '#E87722',
      cold: '#0284C7',
      green: '#059669',
      violet: '#7C3AED',
      grid: '#CBD5E1'
    };
  }

  function alpha(hex, a) {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  class ThermoCanvas {
    constructor(ctx, width, height, palette) {
      this.ctx = ctx;
      this.palette = palette;
      const virtualW = 600;
      const virtualH = 340;
      this.scale = Math.min(width / virtualW, height / virtualH);
      this.offsetX = (width - virtualW * this.scale) / 2;
      this.offsetY = (height - virtualH * this.scale) / 2;

      ctx.fillStyle = palette.canvasBg;
      ctx.fillRect(0, 0, width, height);
    }

    px(x) { return this.offsetX + x * this.scale; }
    py(y) { return this.offsetY + y * this.scale; }
    sw(w) { return Math.max(1, w * this.scale); }

    text(x, y, value, size = 14, color = this.palette.ink, bold = false, align = 'center') {
      const ctx = this.ctx;
      const baseSize = size * this.scale;
      const scriptSize = baseSize * 0.72;
      const weight = bold ? '700' : '400';
      const fontFamily = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif';
      const baseFont = `${weight} ${baseSize}px ${fontFamily}`;
      const scriptFont = `${weight} ${scriptSize}px ${fontFamily}`;

      const segments = global.ThermoMath ? global.ThermoMath.parse(value) : [{ text: String(value), style: 'normal' }];
      ctx.fillStyle = color;
      ctx.textBaseline = 'middle';

      if (segments.length <= 1 && (segments.length === 0 || segments[0].style === 'normal')) {
        ctx.font = baseFont;
        ctx.textAlign = align;
        ctx.fillText(segments.length ? segments[0].text : String(value), this.px(x), this.py(y));
        return;
      }

      const widths = [];
      let totalWidth = 0;
      for (const seg of segments) {
        ctx.font = seg.style === 'normal' ? baseFont : scriptFont;
        const w = ctx.measureText(seg.text).width;
        widths.push(w);
        totalWidth += w;
      }

      let cursorX = this.px(x);
      if (align === 'center') cursorX -= totalWidth / 2;
      else if (align === 'right') cursorX -= totalWidth;

      ctx.textAlign = 'left';
      const cy = this.py(y);
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg.style === 'normal') {
          ctx.font = baseFont;
          ctx.fillText(seg.text, cursorX, cy);
        } else if (seg.style === 'sub') {
          ctx.font = scriptFont;
          ctx.fillText(seg.text, cursorX, cy + baseSize * 0.25);
        } else {
          ctx.font = scriptFont;
          ctx.fillText(seg.text, cursorX, cy - baseSize * 0.30);
        }
        cursorX += widths[i];
      }
    }

    header(title, subtitle = null) {
      this.text(300, 20, title, 15.5, this.palette.navy, true);
      if (subtitle) {
        this.text(300, 38, subtitle, 11.5, this.palette.muted, false);
      }
    }

    line(x1, y1, x2, y2, color = this.palette.ink, width = 2.5) {
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = this.sw(width);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(this.px(x1), this.py(y1));
      ctx.lineTo(this.px(x2), this.py(y2));
      ctx.stroke();
      ctx.restore();
    }

    dashedLine(x1, y1, x2, y2, color = this.palette.muted, width = 1.8, dash = 6) {
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = this.sw(width);
      ctx.lineCap = 'round';
      ctx.setLineDash([this.sw(dash), this.sw(dash * 0.8)]);
      ctx.beginPath();
      ctx.moveTo(this.px(x1), this.py(y1));
      ctx.lineTo(this.px(x2), this.py(y2));
      ctx.stroke();
      ctx.restore();
    }

    arrow(x1, y1, x2, y2, color = this.palette.ink, labelTop = null, labelBottom = null, width = 2.5, headLen = 9.5) {
      this.line(x1, y1, x2, y2, color, width);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const leftAngle = angle + Math.PI * 0.82;
      const rightAngle = angle - Math.PI * 0.82;
      this.line(x2, y2, x2 + headLen * Math.cos(leftAngle), y2 + headLen * Math.sin(leftAngle), color, width);
      this.line(x2, y2, x2 + headLen * Math.cos(rightAngle), y2 + headLen * Math.sin(rightAngle), color, width);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      if (labelTop) this.text(mx, my - 13, labelTop, 11.5, color, true);
      if (labelBottom) this.text(mx, my + 14, labelBottom, 11, this.palette.muted, false);
    }

    axes(ox, oy, xEnd, yTop, xLabel, yLabel) {
      this.arrow(ox, oy, xEnd, oy, this.palette.ink, null, null, 2.2, 8);
      this.arrow(ox, oy, ox, yTop, this.palette.ink, null, null, 2.2, 8);
      this.text(xEnd - 4, oy + 16, xLabel, 12.5, this.palette.ink, true, 'right');
      this.text(ox - 10, yTop + 6, yLabel, 12.5, this.palette.ink, true, 'right');
    }

    _roundRectPath(x, y, w, h, r) {
      const ctx = this.ctx;
      const rx = this.px(x), ry = this.py(y), rw = w * this.scale, rh = h * this.scale;
      const rad = Math.min(r * this.scale, rw / 2, rh / 2);
      ctx.beginPath();
      ctx.moveTo(rx + rad, ry);
      ctx.lineTo(rx + rw - rad, ry);
      ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
      ctx.lineTo(rx + rw, ry + rh - rad);
      ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
      ctx.lineTo(rx + rad, ry + rh);
      ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
      ctx.lineTo(rx, ry + rad);
      ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
      ctx.closePath();
    }

    box(x, y, w, h, fill, stroke, corner = 11, strokeWidth = 1.8) {
      const ctx = this.ctx;
      ctx.save();
      this._roundRectPath(x, y, w, h, corner);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = this.sw(strokeWidth);
        ctx.stroke();
      }
      ctx.restore();
    }

    rect(x, y, w, h, fill, stroke = null) {
      const ctx = this.ctx;
      ctx.save();
      const rx = this.px(x), ry = this.py(y), rw = w * this.scale, rh = h * this.scale;
      ctx.fillStyle = fill;
      ctx.fillRect(rx, ry, rw, rh);
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = this.sw(1.6);
        ctx.strokeRect(rx, ry, rw, rh);
      }
      ctx.restore();
    }

    pill(cx, cy, w, h, fill, stroke = null, label = null, textColor = this.palette.ink, fontSize = 12, bold = true) {
      const ctx = this.ctx;
      ctx.save();
      this._roundRectPath(cx - w / 2, cy - h / 2, w, h, h / 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = this.sw(1.6);
        ctx.stroke();
      }
      ctx.restore();
      if (label) this.text(cx, cy, label, fontSize, textColor, bold);
    }

    dot(x, y, radius = 5, color = this.palette.navy, label = null, dx = 0, dy = -12) {
      const ctx = this.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.arc(this.px(x), this.py(y), (radius + 1.8) * this.scale, 0, Math.PI * 2);
      ctx.fillStyle = this.palette.canvasBg;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(this.px(x), this.py(y), radius * this.scale, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
      if (label) this.text(x + dx, y + dy, label, 12, color, true);
    }

    circle(cx, cy, r, fill = null, stroke = null, strokeWidth = 2) {
      const ctx = this.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.arc(this.px(cx), this.py(cy), r * this.scale, 0, Math.PI * 2);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = this.sw(strokeWidth); ctx.stroke(); }
      ctx.restore();
    }

    polyline(points, color, width = 2.6, dashed = false) {
      if (!points || points.length < 2) return;
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = this.sw(width);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (dashed) ctx.setLineDash([this.sw(6), this.sw(5)]);
      ctx.beginPath();
      points.forEach(([x, y], idx) => {
        if (idx === 0) ctx.moveTo(this.px(x), this.py(y));
        else ctx.lineTo(this.px(x), this.py(y));
      });
      ctx.stroke();
      ctx.restore();
    }

    filledPolygon(points, fill, stroke = null, strokeWidth = 2) {
      if (!points || points.length < 3) return;
      const ctx = this.ctx;
      ctx.save();
      ctx.beginPath();
      points.forEach(([x, y], idx) => {
        if (idx === 0) ctx.moveTo(this.px(x), this.py(y));
        else ctx.lineTo(this.px(x), this.py(y));
      });
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = this.sw(strokeWidth);
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }

    quadCurve(x1, y1, cx, cy, x2, y2, color, width = 2.8, dashed = false) {
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = this.sw(width);
      ctx.lineCap = 'round';
      if (dashed) ctx.setLineDash([this.sw(6), this.sw(5)]);
      ctx.beginPath();
      ctx.moveTo(this.px(x1), this.py(y1));
      ctx.quadraticCurveTo(this.px(cx), this.py(cy), this.px(x2), this.py(y2));
      ctx.stroke();
      ctx.restore();
    }

    sampleHyperbolaBetween(start, end, ox, oy, steps = 28) {
      const v1 = Math.max(4, start[0] - ox);
      const v2 = Math.max(4, end[0] - ox);
      const p1 = Math.max(4, oy - start[1]);
      const p2 = Math.max(4, oy - end[1]);
      if (Math.abs(v2 - v1) < 1e-3 || Math.abs(p2 - p1) < 1e-3) return [start, end];
      const k = -Math.log(p2 / p1) / Math.log(v2 / v1);
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const v = v1 + (v2 - v1) * t;
        const p = p1 * Math.pow(v1 / v, k);
        pts.push([ox + v, oy - p]);
      }
      return pts;
    }

    sampleExpBetween(start, end, oy, steps = 28) {
      const t1 = Math.max(6, oy - start[1]);
      const t2 = Math.max(6, oy - end[1]);
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const x = start[0] + (end[0] - start[0]) * frac;
        const tVal = t1 * Math.pow(t2 / t1, frac);
        pts.push([x, oy - tVal]);
      }
      return pts;
    }

    sampleQuadCurve(x1, y1, cx, cy, x2, y2, steps = 28) {
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        pts.push([u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2]);
      }
      return pts;
    }

    midArrow(points, color, width = 2.4, headLen = 6.5, fraction = 0.52) {
      if (!points || points.length < 2) return;
      const idx = Math.max(1, Math.min(points.length - 1, Math.floor((points.length - 1) * fraction)));
      const [x1, y1] = points[idx - 1];
      const [x2, y2] = points[idx];
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const leftAngle = angle + Math.PI * 0.80;
      const rightAngle = angle - Math.PI * 0.80;
      this.line(x2, y2, x2 + headLen * Math.cos(leftAngle), y2 + headLen * Math.sin(leftAngle), color, width);
      this.line(x2, y2, x2 + headLen * Math.cos(rightAngle), y2 + headLen * Math.sin(rightAngle), color, width);
    }
  }

  // ==================== ALL 28 DIAGRAM RENDERERS ====================
  const RENDERERS = {
    // --- K0-K2: Grundlagen & Stoffe ---
    SI_UNITS_SYSTEM(tc) {
      const p = tc.palette;
      tc.header('SI-Basiseinheiten & Thermodynamik-Einheiten', 'Konsistente Umrechnung nach dem 9-Stufen-Fahrplan');
      const base = [['Länge l', 'm', 'Meter'], ['Masse m', 'kg', 'Kilogramm'], ['Zeit t', 's', 'Sekunde'], ['Temp. T', 'K', 'Kelvin'], ['Stoff n', 'mol', 'Mol']];
      base.forEach(([name, sym, unit], idx) => {
        const x = 26 + idx * 112;
        tc.box(x, 60, 102, 76, p.cardTint, alpha(p.cyan, 0.6));
        tc.text(x + 51, 78, name, 11.5, p.muted, true);
        tc.text(x + 51, 102, sym, 19, p.navy, true);
        tc.text(x + 51, 123, unit, 10.5, p.cyan, true);
      });
      tc.arrow(300, 140, 300, 168, p.warm, null, null, 2.6);
      tc.pill(300, 154, 190, 22, p.canvasBg, null, null);
      tc.pill(300, 154, 190, 22, alpha(p.warm, 0.16), p.warm, 'Abgeleitete SI-Größen', p.warm, 11);
      const derived = [
        ['Kraft F', '1 N = kg·m/s²', p.navy],
        ['Druck p', '1 Pa = N/m² (1 bar = 10⁵ Pa)', p.cyan],
        ['Energie Q, W', '1 J = N·m = W·s', p.warm],
        ['Leistung P, Q̇', '1 W = 1 J/s', p.green]
      ];
      derived.forEach(([title, formula, col], i) => {
        const bx = 26 + (i % 2) * 280;
        const by = 176 + Math.floor(i / 2) * 66;
        tc.box(bx, by, 268, 54, p.cardTint, alpha(col, 0.55));
        tc.text(bx + 134, by + 19, title, 13, col, true);
        tc.text(bx + 134, by + 39, formula, 12, p.ink, true);
      });
      tc.text(300, 322, 'Merke: T [K] = t [°C] + 273,15  |  ΔT [K] = Δt [°C]', 12, p.hot, true);
    },

    PRESSURE_LEVELS(tc) {
      const p = tc.palette;
      tc.header('Druckniveaus & U-Rohr-Manometer', 'p_abs = p_amb + p_ü  |  Δp = ρ · g · Δh');
      tc.box(24, 58, 308, 262, p.cardTint, alpha(p.cyan, 0.45));
      const baseLineY = 294, ambY = 192, overY = 104, underY = 242;
      tc.line(44, baseLineY, 314, baseLineY, p.ink, 2.5);
      tc.text(179, baseLineY + 13, 'Absolutes Vakuum (p_abs = 0 bar)', 11, p.ink, true);
      tc.dashedLine(44, ambY, 314, ambY, p.cyan, 2.2);
      tc.pill(242, ambY - 13, 130, 20, alpha(p.cyan, 0.16), p.cyan, 'p_amb ≈ 1,013 bar', p.cyan, 10.5);
      tc.rect(72, overY, 44, baseLineY - overY, alpha(p.warm, 0.25), p.warm);
      tc.arrow(94, ambY, 94, overY, p.warm, null, null, 2.4);
      tc.text(118, overY - 12, 'Überdruck p_ü', 11, p.warm, true);
      tc.arrow(56, baseLineY, 56, overY, p.navy, null, null, 2.2);
      tc.text(46, 82, 'p_abs', 11.5, p.navy, true);
      tc.rect(164, underY, 44, baseLineY - underY, alpha(p.cold, 0.25), p.cold);
      tc.arrow(186, ambY, 186, underY, p.cold, null, null, 2.4);
      tc.text(244, 224, 'Unterdruck p_u', 11, p.cold, true);
      tc.text(186, 268, 'p_abs', 11, p.navy, true);

      tc.box(348, 58, 228, 262, p.cardTint, alpha(p.navy, 0.45));
      tc.text(462, 78, 'Offenes U-Rohr-Manometer', 12.5, p.navy, true);
      tc.circle(392, 128, 26, alpha(p.warm, 0.18), p.warm, 2.2);
      tc.text(392, 128, 'p_abs', 12, p.warm, true);
      tc.line(418, 128, 444, 128, p.ink, 2.4);
      tc.line(444, 128, 444, 250, p.ink, 2.6);
      tc.line(460, 144, 460, 236, p.ink, 2.6);
      tc.line(444, 250, 520, 250, p.ink, 2.6);
      tc.line(460, 236, 504, 236, p.ink, 2.6);
      tc.line(504, 114, 504, 236, p.ink, 2.6);
      tc.line(520, 114, 520, 250, p.ink, 2.6);
      tc.rect(445, 206, 14, 43, alpha(p.cyan, 0.45));
      tc.rect(445, 237, 74, 12, alpha(p.cyan, 0.45));
      tc.rect(505, 134, 14, 115, alpha(p.cyan, 0.45));
      tc.dashedLine(460, 206, 550, 206, p.hot, 1.5);
      tc.dashedLine(520, 134, 550, 134, p.hot, 1.5);
      tc.arrow(542, 206, 542, 134, p.hot, null, null, 2);
      tc.text(558, 170, 'Δh', 13, p.hot, true);
      tc.text(512, 102, 'p_amb', 11, p.muted, true);
      tc.pill(462, 290, 196, 34, alpha(p.navy, 0.1), p.navy, 'p_ü = ρ_Fl · g · Δh', p.navy, 12.5);
    },

    AGGREGATE_STATES(tc) {
      const p = tc.palette;
      tc.header('Aggregatzustände & Kontinuitätsgleichung', 'Molekulare Ordnung · Dichte ρ = m/V · Massenstrom ṁ = ρ·A·w');
      const cols = [
        ['1. Fest', 'Gitterstruktur, feste Form', p.navy],
        ['2. Flüssig', 'Gleitend, inkompressibel', p.cyan],
        ['3. Gasförmig', 'Frei, stark kompressibel', p.warm]
      ];
      cols.forEach(([t, sub, col], idx) => {
        const bx = 26 + idx * 186;
        tc.box(bx, 58, 174, 140, p.cardTint, alpha(col, 0.55));
        tc.text(bx + 87, 76, t, 13.5, col, true);
        if (idx === 0) {
          for (let r = 0; r <= 2; r++) for (let c = 0; c <= 3; c++) tc.circle(bx + 44 + c * 28, 104 + r * 24, 6.5, col);
        } else if (idx === 1) {
          [[42,132],[68,138],[94,130],[120,136],[52,154],[80,156],[108,152],[134,154],[62,114],[102,116]].forEach(([dx, dy]) => tc.circle(bx + dx, dy, 6.5, col));
        } else {
          [[40,102],[130,108],[82,124],[52,154],[128,152]].forEach(([dx, dy]) => {
            tc.circle(bx + dx, dy, 6, col);
            tc.arrow(dx + bx + 6, dy, dx + bx + 20, dy - 8, alpha(col, 0.7), null, null, 1.6, 5);
          });
        }
        tc.text(bx + 87, 184, sub, 10.5, p.muted, true);
      });
      tc.box(26, 212, 548, 108, p.cardTint, alpha(p.green, 0.55));
      tc.text(155, 232, 'Kontinuitätsgleichung (ṁ = const.)', 13, p.green, true);
      tc.line(62, 248, 240, 248, p.navy, 2.4); tc.line(240, 248, 300, 264, p.navy, 2.4); tc.line(300, 264, 520, 264, p.navy, 2.4);
      tc.line(62, 304, 240, 304, p.navy, 2.4); tc.line(240, 304, 300, 288, p.navy, 2.4); tc.line(300, 288, 520, 288, p.navy, 2.4);
      tc.arrow(90, 276, 180, 276, p.cyan, 'A₁ groß · w₁ klein', null, 2.6);
      tc.arrow(330, 276, 470, 276, p.hot, 'A₂ klein · w₂ groß', null, 2.6);
      tc.text(435, 232, 'ṁ = ρ₁·A₁·w₁ = ρ₂·A₂·w₂', 12.5, p.navy, true);
    },

    THERMAL_EXPANSION(tc) {
      const p = tc.palette;
      tc.header('Thermische Längenausdehnung & Wärmespannung', 'Δl = α_m · l₁ · ΔT   |   σ = E · α_m · ΔT');
      tc.box(24, 58, 552, 118, p.cardTint, alpha(p.cyan, 0.55));
      tc.pill(110, 78, 148, 22, alpha(p.cyan, 0.16), null, '1. Freie Dehnung', p.cyan, 11.5);
      tc.rect(46, 102, 14, 54, alpha(p.muted, 0.5), p.ink);
      tc.rect(60, 116, 250, 26, alpha(p.navy, 0.25), p.navy);
      tc.text(185, 129, 'Ausgangslänge l₁ (kalt)', 12, p.navy, true);
      tc.rect(310, 116, 86, 26, alpha(p.warm, 0.35), p.warm);
      tc.text(353, 129, '+ Δl', 13, p.warm, true);
      tc.circle(396, 150, 7, alpha(p.cyan, 0.3), p.cyan, 2);
      tc.text(484, 112, 'Δl = α_m · l₁ · ΔT', 13.5, p.navy, true);
      tc.text(484, 134, 'Loslager / U-Bogen', 11.5, p.green, true);
      tc.text(484, 152, '→ spannungsfrei!', 11.5, p.green, true);

      tc.box(24, 190, 552, 130, p.cardTint, alpha(p.hot, 0.55));
      tc.pill(122, 210, 174, 22, alpha(p.hot, 0.15), null, '2. Starre Einspannung', p.hot, 11.5);
      tc.rect(46, 232, 14, 58, alpha(p.muted, 0.5), p.ink);
      tc.rect(310, 232, 14, 58, alpha(p.muted, 0.5), p.ink);
      tc.rect(60, 248, 250, 26, alpha(p.hot, 0.25), p.hot);
      tc.arrow(105, 261, 68, 261, p.hot, null, null, 2.6);
      tc.arrow(265, 261, 302, 261, p.hot, null, null, 2.6);
      tc.text(185, 261, 'Druckspannung σ', 12.5, p.hot, true);
      tc.text(452, 236, 'σ_th = E · α_m · ΔT', 14.5, p.hot, true);
      tc.text(452, 260, 'Unabhängig von Länge l₁!', 11.5, p.ink, true);
      tc.text(452, 282, 'Bsp. Stahl (ΔT = 185 K):', 11, p.muted);
      tc.text(452, 299, 'σ = 448 N/mm² > R_eH (235)!', 11.5, p.hot, true);
    },

    PHASE_HEATING_CURVE(tc) {
      const p = tc.palette;
      tc.header('Erwärmungskurve von Wasser (p = 1 bar)', 'Fühlbare Wärme (m·c·ΔT) vs. Latente Haltepunkte (σ & r)');
      tc.axes(74, 296, 560, 58, 'Zugeführte Wärme Q →', 'T [°C]');
      tc.dashedLine(74, 238, 535, 238, p.grid, 1.4);
      tc.text(66, 238, '0 °C', 11, p.cold, true, 'right');
      tc.dashedLine(74, 128, 535, 128, p.grid, 1.4);
      tc.text(66, 128, '100 °C', 11, p.hot, true, 'right');
      const pts = [[86,278],[130,238],[204,238],[282,128],[466,128],[536,74]];
      tc.polyline([pts[0], pts[1]], p.cold, 3.2);
      tc.polyline([pts[1], pts[2]], p.cyan, 3.8);
      tc.polyline([pts[2], pts[3]], p.navy, 3.2);
      tc.polyline([pts[3], pts[4]], p.warm, 3.8);
      tc.polyline([pts[4], pts[5]], p.hot, 3.2);
      pts.forEach(([x, y]) => tc.dot(x, y, 4.2, p.navy));
      tc.text(96, 250, 'Eis', 11, p.cold, true);
      tc.pill(167, 214, 108, 22, alpha(p.cyan, 0.16), p.cyan, 'Schmelzen σ', p.cyan, 11);
      tc.text(167, 255, '333,5 kJ/kg', 10.5, p.muted, true);
      tc.text(224, 174, 'Wasser', 11.5, p.navy, true);
      tc.text(218, 190, 'c_p = 4,18', 10.5, p.muted);
      tc.pill(374, 102, 152, 24, alpha(p.warm, 0.18), p.warm, 'Verdampfen r = 2257 kJ/kg', p.warm, 11);
      tc.text(374, 146, 'T = const. (Haltepunkt!)', 11, p.warm, true);
      tc.text(516, 102, 'Heißdampf', 11.5, p.hot, true);
      tc.text(374, 274, 'Latente Verdampfungswärme r ≈ 6,8 × Schmelzwärme σ', 11.5, p.navy, true);
    },

    RICHMANN_MIXING(tc) {
      const p = tc.palette;
      tc.header('Richmannsche Mischungsregel (Adiabates System)', 'Energiebilanz: ∑ Q_i = 0  →  Abgegebene Wärme = Aufgenommene Wärme');
      tc.box(30, 72, 144, 134, alpha(p.hot, 0.10), p.hot);
      tc.text(102, 96, 'Heißer Stoff 1', 13, p.hot, true);
      tc.text(102, 122, 'm₁, c_p,1, t₁', 13, p.ink, true);
      tc.text(102, 148, 'z. B. 80 °C', 12, p.hot, true);
      tc.text(102, 180, 'gibt Wärme ab', 11, p.muted);

      tc.box(426, 72, 144, 134, alpha(p.cold, 0.10), p.cold);
      tc.text(498, 96, 'Kalter Stoff 2', 13, p.cold, true);
      tc.text(498, 122, 'm₂, c_p,2, t₂', 13, p.ink, true);
      tc.text(498, 148, 'z. B. 20 °C', 12, p.cold, true);
      tc.text(498, 180, 'nimmt Wärme auf', 11, p.muted);

      tc.arrow(176, 138, 224, 138, p.hot, 'Q₁ < 0');
      tc.arrow(424, 138, 376, 138, p.cold, 'Q₂ > 0');

      tc.box(228, 68, 144, 142, alpha(p.green, 0.12), p.green, 11, 2.4);
      tc.text(300, 96, 'Gleichgewicht', 13.5, p.green, true);
      tc.circle(300, 140, 28, alpha(p.green, 0.22), p.green, 2.2);
      tc.text(300, 140, 't_m', 17, p.navy, true);
      tc.text(300, 188, 'Q₁ + Q₂ = 0', 12.5, p.ink, true);

      tc.box(48, 228, 504, 90, p.cardTint, alpha(p.navy, 0.5));
      tc.text(300, 254, 't_m = (m₁ · c_p,1 · t₁ + m₂ · c_p,2 · t₂) / (m₁ · c_p,1 + m₂ · c_p,2)', 13.5, p.navy, true);
      tc.text(300, 282, 'Achtung bei Eis oder Dampf: Zuerst prüfen, ob die Wärme', 11.5, p.warm, true);
      tc.text(300, 299, 'zum vollständigen Schmelzen (m·σ) bzw. Kondensieren (m·r) ausreicht!', 11.5, p.warm, true);
    },

    THERMO_SYSTEMS(tc) {
      const p = tc.palette;
      tc.header('Thermodynamische Systeme & Systemgrenzen', 'Stoffaustausch (ṁ) & Energieaustausch (Q, W)');
      const specs = [
        ['Offenes System', 'Turbine · Kaffeetasse', p.warm],
        ['Geschlossenes System', 'Kolben-Zylinder · Topf mit Deckel', p.cyan],
        ['Isoliertes System', 'Perfekte Thermoskanne', p.navy]
      ];
      specs.forEach(([title, ex, col], i) => {
        const bx = 22 + i * 190;
        tc.box(bx, 58, 176, 258, p.cardTint, alpha(col, 0.55));
        tc.text(bx + 88, 78, title, 12.5, col, true);
        tc.text(bx + 88, 96, ex, 10, p.muted);
        const sx = bx + 36, sy = 122, sw = 104, sh = 94;
        tc.box(sx, sy, sw, sh, alpha(col, 0.12), col, 10, i === 2 ? 3.6 : 2);
        tc.text(bx + 88, sy + 47, i === 0 ? 'H, W_t' : (i === 1 ? 'U, W_V' : 'ΔU = 0'), 13.5, col, true);
        if (i === 0) {
          tc.arrow(bx + 6, sy + 30, sx + 4, sy + 30, p.green, 'ṁ', null, 2.2, 6);
          tc.arrow(sx + sw - 4, sy + 30, bx + 170, sy + 30, p.green, 'ṁ', null, 2.2, 6);
          tc.arrow(bx + 6, sy + 72, sx + 4, sy + 72, p.hot, null, 'Q', 2.2, 6);
          tc.arrow(sx + sw - 4, sy + 72, bx + 170, sy + 72, p.warm, null, 'W_t', 2.2, 6);
          tc.text(bx + 88, 250, 'Stoffstrom: JA (ṁ ≠ 0)', 11, p.green, true);
          tc.text(bx + 88, 268, 'Wärme/Arbeit: JA', 11, p.ink);
          tc.text(bx + 88, 294, 'Bilanz mit Enthalpie H', 11, col, true);
        } else if (i === 1) {
          tc.arrow(bx + 6, sy + 47, sx + 4, sy + 47, p.hot, 'Q', null, 2.2, 6);
          tc.arrow(sx + sw - 4, sy + 47, bx + 170, sy + 47, p.cyan, 'W_V', null, 2.2, 6);
          tc.text(bx + 88, 250, 'Stoffstrom: NEIN (m = const.)', 11, p.hot, true);
          tc.text(bx + 88, 268, 'Wärme/Arbeit: JA', 11, p.ink);
          tc.text(bx + 88, 294, 'Bilanz mit Inn. Energie U', 11, col, true);
        } else {
          tc.text(bx + 88, 250, 'Stoffstrom: NEIN', 11, p.hot, true);
          tc.text(bx + 88, 268, 'Wärme (adiabat): Q = 0', 11, p.hot, true);
          tc.text(bx + 88, 294, 'Keine Wechselwirkung!', 11, col, true);
        }
      });
    },

    FIRST_LAW_PISTON(tc) {
      const p = tc.palette;
      tc.header('1. Hauptsatz & Volumenarbeit im p,V-Diagramm', 'Q₁₂ + W_V12 = U₂ − U₁   |   W_V12 = −∫ p dV');
      tc.box(24, 58, 240, 260, p.cardTint, alpha(p.navy, 0.45));
      tc.text(144, 78, 'Kolben-Zylinder (geschlossen)', 12, p.navy, true);
      tc.line(66, 102, 66, 244, p.ink, 3); tc.line(66, 244, 198, 244, p.ink, 3); tc.line(198, 102, 198, 244, p.ink, 3);
      tc.rect(68, 166, 128, 76, alpha(p.warm, 0.18));
      tc.text(132, 204, 'Gas (U, p, V, T)', 12.5, p.navy, true);
      tc.rect(68, 148, 128, 18, alpha(p.muted, 0.55), p.ink);
      tc.line(132, 148, 132, 102, p.ink, 4);
      tc.arrow(152, 142, 152, 104, p.cyan, null, null, 2.4);
      tc.text(184, 118, 'W_V < 0', 11, p.cyan, true);
      tc.text(184, 132, '(Exp.)', 10, p.muted);
      tc.arrow(132, 286, 132, 248, p.hot, null, null, 2.8);
      tc.text(132, 300, 'Wärme Q₁₂ > 0 (rein)', 11.5, p.hot, true);

      tc.box(282, 58, 294, 260, p.cardTint, alpha(p.cyan, 0.45));
      const ox = 324, oy = 276;
      tc.axes(ox, oy, 554, 82, 'V', 'p');
      const curvePts = tc.sampleHyperbolaBetween([360, 118], [516, 220], ox, oy);
      tc.filledPolygon([[360, oy], ...curvePts, [516, oy]], alpha(p.cyan, 0.24));
      tc.polyline(curvePts, p.navy, 3);
      tc.midArrow(curvePts, p.navy, 2.4, 7);
      tc.dashedLine(360, 118, 360, oy, p.muted);
      tc.dashedLine(516, 220, 516, oy, p.muted);
      tc.dot(360, 118, 5, p.hot, '1', 12, -10);
      tc.dot(516, 220, 5, p.green, '2', 12, -10);
      tc.text(438, 242, '|W_V12| = ∫ p dV', 13, p.navy, true);
      tc.text(360, 292, 'V₁', 11.5, p.muted, true);
      tc.text(516, 292, 'V₂', 11.5, p.muted, true);
      tc.pill(440, 102, 152, 24, alpha(p.warm, 0.16), p.warm, 'Q₁₂ + W_V12 = ΔU', p.warm, 11.5);
    },

    IDEAL_GAS_DALTON(tc) {
      const p = tc.palette;
      tc.header('Ideales Gasgesetz, Mayer & Dalton-Gemische', 'p·V = m·R_i·T  |  c_p − c_v = R_i  |  p = ∑ p_i');
      tc.box(24, 58, 270, 122, p.cardTint, alpha(p.navy, 0.55));
      tc.text(159, 78, 'Ideales Gasgesetz', 13, p.navy, true);
      tc.pill(159, 112, 210, 32, alpha(p.navy, 0.12), p.navy, 'p · V = m · R_i · T', p.navy, 15);
      tc.text(159, 146, 'Luft: R_Luft = 287,058 J/(kg·K)', 11.5, p.cyan, true);
      tc.text(159, 164, 'Immer p_abs [Pa] & T [K]!', 11, p.hot, true);

      tc.box(306, 58, 270, 122, p.cardTint, alpha(p.warm, 0.55));
      tc.text(441, 78, 'Mayersche Beziehung', 13, p.warm, true);
      tc.pill(441, 112, 216, 32, alpha(p.warm, 0.15), p.warm, 'c_p − c_v = R_i  |  κ = c_p / c_v', p.warm, 13);
      tc.text(441, 146, 'Luft: c_p = 1,005 · c_v = 0,718 kJ/(kg·K)', 11, p.ink, true);
      tc.text(441, 164, 'κ_Luft = 1,40  (c_p > c_v wegen Expansion!)', 11, p.muted);

      tc.box(24, 194, 552, 126, p.cardTint, alpha(p.green, 0.55));
      tc.text(300, 214, 'Daltonsches Gesetz der Gasgemische (p_ges = p₁ + p₂ + ...)', 12.5, p.green, true);
      tc.box(46, 234, 110, 68, alpha(p.cyan, 0.15), p.cyan);
      tc.text(101, 256, '79 % N₂', 13, p.cyan, true);
      tc.text(101, 280, 'p_N2 = 0,79 bar', 11, p.ink);
      tc.text(176, 268, '+', 20, p.ink, true);
      tc.box(196, 234, 110, 68, alpha(p.hot, 0.14), p.hot);
      tc.text(251, 256, '21 % O₂', 13, p.hot, true);
      tc.text(251, 280, 'p_O2 = 0,21 bar', 11, p.ink);
      tc.arrow(314, 268, 360, 268, p.ink, null, null, 2.4);
      tc.box(368, 234, 190, 68, alpha(p.green, 0.14), p.green);
      tc.text(463, 254, 'Gemisch (Luft): 1,00 bar', 12, p.green, true);
      tc.text(463, 274, 'p_i = y_i · p  |  M_m = ∑ y_i·M_i', 11, p.ink, true);
      tc.text(463, 291, 'ξ_i = y_i · (M_i / M_m)', 10.5, p.muted);
    },

    // --- K3-K4: Prozesse & Maschinen ---
    FIVE_PROCESSES_PV(tc) {
      const p = tc.palette;
      tc.header('Polytropenspektrum: Die 5 Zustandsänderungen im p,V-Diagramm', 'p · Vⁿ = const.  (n = 0, 1, κ, ±∞)');
      const ox = 72, oy = 300, cx = 220, cy = 182;
      tc.axes(ox, oy, 390, 58, 'V →', 'p');
      const v0 = cx - ox, p0 = oy - cy;
      function sampleCenter(exp, xMin, xMax) {
        const pts = [];
        for (let i = 0; i <= 36; i++) {
          const x = xMin + (xMax - xMin) * (i / 36);
          const v = x - ox;
          const y = oy - p0 * Math.pow(v0 / v, exp);
          if (y >= 72 && y <= 288) pts.push([x, y]);
        }
        return pts;
      }
      tc.line(cx, 76, cx, 284, p.violet, 3);
      tc.text(cx + 8, 82, 'Isochor (n=∞)', 11, p.violet, true, 'left');
      tc.line(96, cy, 366, cy, p.green, 3);
      tc.text(366, cy - 12, 'Isobar (n=0)', 11, p.green, true, 'right');
      const isoPts = sampleCenter(1.0, 118, 360);
      tc.polyline(isoPts, p.cyan, 3);
      tc.text(364, isoPts[isoPts.length - 1][1] - 11, 'Isotherm (n=1)', 11, p.cyan, true, 'right');
      tc.polyline(sampleCenter(1.2, 132, 354), p.warm, 2.3, true);
      const isenPts = sampleCenter(1.4, 146, 344);
      tc.polyline(isenPts, p.hot, 3.2);
      tc.text(344, isenPts[isenPts.length - 1][1] + 15, 'Isentrop (n=κ)', 11, p.hot, true, 'right');
      tc.dot(cx, cy, 6, p.navy, 'Start 1', -30, 16);

      tc.box(406, 64, 174, 244, p.cardTint, alpha(p.navy, 0.45));
      tc.text(493, 84, 'Merktabelle', 13, p.navy, true);
      [
        ['Isochor (V=c)', 'n = ±∞ · W_V = 0', p.violet],
        ['Isobar (p=c)', 'n = 0 · W_t = 0', p.green],
        ['Isotherm (T=c)', 'n = 1 · ΔU = 0', p.cyan],
        ['Isentrop (Q=0)', 'n = κ · Δs = 0', p.hot],
        ['Polytrop (real)', '1 < n < κ (gekühlt)', p.warm]
      ].forEach(([a, b, col], idx) => {
        const ry = 112 + idx * 38;
        tc.text(418, ry, a, 11.5, col, true, 'left');
        tc.text(418, ry + 15, b, 10.5, p.muted, false, 'left');
      });
    },

    ISOTHERM_VS_ISENTROP(tc) {
      const p = tc.palette;
      tc.header('Verdichtung: Isotherm vs. Isentrop & Zwischenkühlung', 'Kühlen spart Kompressor-Antriebsarbeit (Fläche links zur p-Achse)');
      const ox1 = 54, oy1 = 294;
      tc.axes(ox1, oy1, 286, 66, 'V', 'p');
      tc.dashedLine(ox1, 102, 260, 102, p.grid); tc.text(48, 102, 'p₂', 11.5, p.ink, true, 'right');
      tc.dashedLine(ox1, 256, 260, 256, p.grid); tc.text(48, 256, 'p₁', 11.5, p.ink, true, 'right');
      const pStart1 = [248, 256], pEndS = [166, 102], pEndPol = [134, 102], pEndIso = [102, 102];
      const curveS = tc.sampleHyperbolaBetween(pStart1, pEndS, ox1, oy1);
      const curvePol = tc.sampleHyperbolaBetween(pStart1, pEndPol, ox1, oy1);
      const curveIso = tc.sampleHyperbolaBetween(pStart1, pEndIso, ox1, oy1);
      tc.filledPolygon([...curveS, ...curveIso.slice().reverse()], alpha(p.hot, 0.12));
      tc.polyline(curveS, p.hot, 3);
      tc.polyline(curvePol, p.warm, 2.5, true);
      tc.polyline(curveIso, p.cyan, 3);
      tc.dot(pStart1[0], pStart1[1], 5, p.navy, '1', 10, 10);
      tc.dot(pEndS[0], pEndS[1], 4.5, p.hot, '2s', 0, -12);
      tc.dot(pEndIso[0], pEndIso[1], 4.5, p.cyan, '2_iso', 0, -12);
      tc.text(206, 152, 'Isentrop', 10.5, p.hot, true);
      tc.text(94, 178, 'Isotherm', 10.5, p.cyan, true);
      tc.text(170, 314, 'W_t,iso < W_t,pol < W_t,s', 11.5, p.navy, true);

      tc.box(308, 60, 272, 254, p.cardTint, alpha(p.green, 0.5));
      tc.text(444, 78, '2-stufig mit Zwischenkühlung', 12.5, p.green, true);
      const ox2 = 344, oy2 = 264;
      tc.axes(ox2, oy2, 558, 94, 'V', 'p');
      tc.dashedLine(ox2, 186, 536, 186, p.green, 1.8);
      tc.text(338, 186, 'p_opt', 10.5, p.green, true, 'right');
      const st1Start = [536, 244], st1End = [496, 186], st1GhostTop = [456, 114], st2Start = [456, 186], st2End = [412, 114];
      const stage1Curve = tc.sampleHyperbolaBetween(st1Start, st1End, ox2, oy2);
      const ghostUpperCurve = tc.sampleHyperbolaBetween(st1End, st1GhostTop, ox2, oy2);
      const stage2Curve = tc.sampleHyperbolaBetween(st2Start, st2End, ox2, oy2);
      tc.filledPolygon([...stage2Curve, ...ghostUpperCurve.slice().reverse()], alpha(p.green, 0.26));
      tc.polyline(ghostUpperCurve, alpha(p.hot, 0.55), 2.2, true);
      tc.polyline(stage1Curve, p.navy, 3);
      tc.arrow(st1End[0], st1End[1], st2Start[0], st2Start[1], p.cyan, null, 'Kühlen', 2.8, 7);
      tc.polyline(stage2Curve, p.navy, 3);
      tc.midArrow(stage1Curve, p.navy, 2.2, 5.5);
      tc.midArrow(stage2Curve, p.navy, 2.2, 5.5);
      tc.text(456, 148, 'Ersparnis!', 11, p.green, true);
      tc.pill(444, 299, 224, 22, alpha(p.green, 0.16), p.green, 'p_opt = √(p₁ · p₃)', p.green, 11.5);
    },

    WORK_WV_VS_WT(tc) {
      const p = tc.palette;
      tc.header('Volumenarbeit W_V vs. Technische Arbeit W_t', 'Fläche zur V-Achse (geschlossen) vs. Fläche zur p-Achse (offen)');
      tc.box(24, 58, 266, 258, p.cardTint, alpha(p.cyan, 0.55));
      tc.text(157, 78, 'Geschlossenes System: W_V', 12.5, p.cyan, true);
      const ox1 = 62, oy1 = 256;
      tc.axes(ox1, oy1, 268, 96, 'V', 'p');
      const c1 = tc.sampleHyperbolaBetween([102, 122], [238, 216], ox1, oy1);
      tc.filledPolygon([[102, oy1], ...c1, [238, oy1]], alpha(p.cyan, 0.25));
      tc.polyline(c1, p.navy, 3); tc.midArrow(c1, p.navy, 2.2, 6);
      tc.dot(102, 122, 4.5, p.hot, '1', 10, -10); tc.dot(238, 216, 4.5, p.green, '2', 10, -10);
      tc.text(168, 228, 'W_V = −∫ p dV', 12.5, p.cyan, true);
      tc.text(157, 294, 'Fläche UNTER der Kurve', 11.5, p.ink, true);

      tc.box(310, 58, 266, 258, p.cardTint, alpha(p.warm, 0.55));
      tc.text(443, 78, 'Offenes System: W_t', 12.5, p.warm, true);
      const ox2 = 348, oy2 = 256;
      tc.axes(ox2, oy2, 554, 96, 'V', 'p');
      const c2 = tc.sampleHyperbolaBetween([388, 122], [524, 216], ox2, oy2);
      tc.filledPolygon([[ox2, 122], ...c2, [ox2, 216]], alpha(p.warm, 0.25));
      tc.polyline(c2, p.navy, 3); tc.midArrow(c2, p.navy, 2.2, 6);
      tc.dot(388, 122, 4.5, p.hot, '1', 10, -10); tc.dot(524, 216, 4.5, p.green, '2', 10, -10);
      tc.text(412, 186, 'W_t = ∫ V dp', 12.5, p.warm, true);
      tc.text(443, 294, 'Fläche LINKS · W_t = n · W_V', 11.5, p.warm, true);
    },

    CLOCKWISE_VS_CCW(tc) {
      const p = tc.palette;
      tc.header('Rechtslaufender vs. Linkslaufender Kreisprozess', 'Wärmekraftmaschine (η_th) vs. Wärmepumpe & Kältemaschine (COP)');
      tc.box(24, 58, 268, 260, p.cardTint, alpha(p.warm, 0.6));
      tc.text(158, 78, 'Rechtslaufend (Motor / Kraftwerk)', 12.5, p.warm, true);
      tc.pill(158, 108, 130, 26, alpha(p.hot, 0.16), p.hot, 'Heiß (T_max)', p.hot, 11.5);
      tc.arrow(158, 122, 158, 150, p.hot, null, null, 2.6);
      tc.text(192, 136, 'Q_zu', 11.5, p.hot, true);
      tc.circle(158, 182, 30, alpha(p.warm, 0.18), p.warm, 2.6);
      tc.text(158, 178, 'WKM', 12.5, p.navy, true);
      tc.text(158, 193, '↻ rechts', 11, p.warm, true);
      tc.arrow(190, 182, 256, 182, p.green, '|W_K| raus', null, 2.8);
      tc.arrow(158, 214, 158, 242, p.cold, null, null, 2.4);
      tc.text(192, 228, 'Q_ab', 11.5, p.cold, true);
      tc.pill(158, 258, 130, 26, alpha(p.cold, 0.16), p.cold, 'Umgebung (T_min)', p.cold, 11);
      tc.text(158, 298, 'η_th = |W_K| / Q_zu < 1', 12.5, p.navy, true);

      tc.box(308, 58, 268, 260, p.cardTint, alpha(p.cyan, 0.6));
      tc.text(442, 78, 'Linkslaufend (Kälte / Wärmepumpe)', 12.5, p.cyan, true);
      tc.pill(442, 108, 134, 26, alpha(p.hot, 0.16), p.hot, 'Heizung / Raum (T_H)', p.hot, 11);
      tc.arrow(442, 150, 442, 122, p.hot, null, null, 2.6);
      tc.text(476, 136, 'Q_H', 11.5, p.hot, true);
      tc.circle(442, 182, 30, alpha(p.cyan, 0.18), p.cyan, 2.6);
      tc.text(442, 178, 'WP/KM', 12, p.navy, true);
      tc.text(442, 193, '↺ links', 11, p.cyan, true);
      tc.arrow(540, 182, 474, 182, p.violet, 'W_zu rein', null, 2.8);
      tc.arrow(442, 242, 442, 214, p.cold, null, null, 2.4);
      tc.text(476, 228, 'Q₀', 11.5, p.cold, true);
      tc.pill(442, 258, 134, 26, alpha(p.cold, 0.16), p.cold, 'Kühlraum / Umwelt (T₀)', p.cold, 10.5);
      tc.text(442, 298, 'COP_WP = Q_H/W = COP_K + 1', 12, p.navy, true);
    },

    CARNOT_CYCLE_TS(tc) {
      const p = tc.palette;
      tc.header('Carnot-Kreisprozess im T,s-Diagramm', 'Maximal möglicher Wirkungsgrad: η_C = 1 − T_min / T_max');
      tc.axes(76, 294, 360, 64, 'Entropie s →', 'T [K]');
      const s1 = 136, s2 = 304, tMaxY = 104, tMinY = 216;
      tc.rect(s1, tMinY, s2 - s1, 294 - tMinY, alpha(p.cold, 0.16));
      tc.rect(s1, tMaxY, s2 - s1, tMinY - tMaxY, alpha(p.warm, 0.26), p.navy);
      tc.arrow(s1, tMaxY, s2, tMaxY, p.hot, '1→2 Isotherm (Q_zu)', null, 3);
      tc.arrow(s2, tMaxY, s2, tMinY, p.navy, null, null, 2.8);
      tc.arrow(s2, tMinY, s1, tMinY, p.cold, null, '3→4 Isotherm (Q_ab)', 3);
      tc.arrow(s1, tMinY, s1, tMaxY, p.navy, null, null, 2.8);
      tc.dashedLine(76, tMaxY, s1, tMaxY, p.hot); tc.text(70, tMaxY, 'T_max', 11.5, p.hot, true, 'right');
      tc.dashedLine(76, tMinY, s1, tMinY, p.cold); tc.text(70, tMinY, 'T_min', 11.5, p.cold, true, 'right');
      tc.dot(s1, tMaxY, 4.5, p.navy, '1', -12, -10);
      tc.dot(s2, tMaxY, 4.5, p.navy, '2', 12, -10);
      tc.dot(s2, tMinY, 4.5, p.navy, '3', 12, 12);
      tc.dot(s1, tMinY, 4.5, p.navy, '4', -12, 12);
      tc.text(220, 160, 'Nutzarbeit |W_K|', 13.5, p.navy, true);
      tc.text(220, 260, 'Abwärme |Q_ab|', 12, p.cold, true);

      tc.box(386, 68, 192, 232, p.cardTint, alpha(p.warm, 0.55));
      tc.text(482, 92, 'Carnot-Limit (1824)', 13, p.navy, true);
      tc.pill(482, 132, 164, 34, alpha(p.warm, 0.18), p.warm, 'η_C = 1 − T_min / T_max', p.warm, 13);
      tc.text(482, 174, 'T immer in KELVIN!', 12, p.hot, true);
      tc.text(482, 202, 'Je größer T_max und', 11.5, p.ink);
      tc.text(482, 219, 'je kleiner T_min,', 11.5, p.ink);
      tc.text(482, 236, 'desto höher η_C!', 11.5, p.green, true);
      tc.text(482, 274, 'Reversibel · Idealprozess', 11, p.muted);
    },

    OTTO_DIESEL_PV(tc) {
      const p = tc.palette;
      tc.header('Otto-, Diesel- & Seiliger-Prozess im p,V-Diagramm', 'Verbrennung: isochor (Otto) · isobar (Diesel) · kombiniert (Seiliger)');

      // Otto
      tc.box(16, 58, 180, 264, p.cardTint, alpha(p.cyan, 0.55));
      tc.text(106, 76, 'Otto (Gleichraum)', 12, p.cyan, true);
      const oOx = 42, oOy = 262; tc.axes(oOx, oOy, 186, 94, 'V', 'p');
      const o1 = [172,242], o2 = [76,186], o3 = [76,112], o4 = [172,198];
      const oComp = tc.sampleHyperbolaBetween(o1, o2, oOx, oOy);
      const oExp = tc.sampleHyperbolaBetween(o3, o4, oOx, oOy);
      tc.filledPolygon([...oComp, ...oExp], alpha(p.cyan, 0.24));
      tc.polyline(oComp, p.navy, 2.5); tc.midArrow(oComp, p.navy, 2, 5.5);
      tc.line(o2[0], o2[1], o3[0], o3[1], p.hot, 2.8); tc.midArrow([o2, o3], p.hot, 2.2, 5.5);
      tc.polyline(oExp, p.navy, 2.5); tc.midArrow(oExp, p.navy, 2, 5.5);
      tc.line(o4[0], o4[1], o1[0], o1[1], p.cold, 2.4); tc.midArrow([o4, o1], p.cold, 2, 5);
      tc.dot(o1[0], o1[1], 3.6, p.navy, '1', 8, 9); tc.dot(o2[0], o2[1], 3.6, p.navy, '2', -10, 3);
      tc.dot(o3[0], o3[1], 3.6, p.hot, '3', -10, -3); tc.dot(o4[0], o4[1], 3.6, p.navy, '4', 9, -5);
      tc.text(118, 184, '|W_K|', 10.5, p.navy, true);
      tc.text(132, 114, 'V = c (q_zu)', 9.8, p.hot, true);
      tc.text(106, 294, 'η_Otto = 1 − 1/ε^(κ−1)', 10.5, p.navy, true);
      tc.text(106, 310, 'Benziner (ε ≈ 10)', 9.5, p.muted);

      // Diesel
      tc.box(210, 58, 180, 264, p.cardTint, alpha(p.warm, 0.55));
      tc.text(300, 76, 'Diesel (Gleichdruck)', 12, p.warm, true);
      const dOx = 236, dOy = 262; tc.axes(dOx, dOy, 380, 94, 'V', 'p');
      const d1 = [366,242], d2 = [264,124], d3 = [308,124], d4 = [366,196];
      const dComp = tc.sampleHyperbolaBetween(d1, d2, dOx, dOy);
      const dExp = tc.sampleHyperbolaBetween(d3, d4, dOx, dOy);
      tc.filledPolygon([...dComp, ...dExp], alpha(p.warm, 0.24));
      tc.polyline(dComp, p.navy, 2.5); tc.midArrow(dComp, p.navy, 2, 5.5);
      tc.line(d2[0], d2[1], d3[0], d3[1], p.hot, 2.8); tc.midArrow([d2, d3], p.hot, 2.2, 5.5);
      tc.polyline(dExp, p.navy, 2.5); tc.midArrow(dExp, p.navy, 2, 5.5);
      tc.line(d4[0], d4[1], d1[0], d1[1], p.cold, 2.4); tc.midArrow([d4, d1], p.cold, 2, 5);
      tc.dot(d1[0], d1[1], 3.6, p.navy, '1', 8, 9); tc.dot(d2[0], d2[1], 3.6, p.navy, '2', -10, 1);
      tc.dot(d3[0], d3[1], 3.6, p.hot, '3', 10, -1); tc.dot(d4[0], d4[1], 3.6, p.navy, '4', 9, -5);
      tc.text(314, 182, '|W_K|', 10.5, p.navy, true);
      tc.text(314, 102, 'p = c (φ = V₃/V₂)', 9.5, p.hot, true);
      tc.text(300, 294, 'Hohes ε ≈ 18–22', 10.5, p.warm, true);
      tc.text(300, 310, 'Selbstzünder (q_zu isobar)', 9.5, p.muted);

      // Seiliger
      tc.box(404, 58, 180, 264, p.cardTint, alpha(p.violet, 0.55));
      tc.text(494, 76, 'Seiliger (Mischprozess)', 12, p.violet, true);
      const sOx = 430, sOy = 262; tc.axes(sOx, sOy, 574, 94, 'V', 'p');
      const s1 = [560,242], s2 = [458,176], s3 = [458,120], s4 = [498,120], s5 = [560,196];
      const sComp = tc.sampleHyperbolaBetween(s1, s2, sOx, sOy);
      const sExp = tc.sampleHyperbolaBetween(s4, s5, sOx, sOy);
      tc.filledPolygon([...sComp, s3, ...sExp], alpha(p.violet, 0.24));
      tc.polyline(sComp, p.navy, 2.5); tc.midArrow(sComp, p.navy, 2, 5.5);
      tc.line(s2[0], s2[1], s3[0], s3[1], p.hot, 2.8); tc.midArrow([s2, s3], p.hot, 2.1, 5.2);
      tc.line(s3[0], s3[1], s4[0], s4[1], p.warm, 2.8); tc.midArrow([s3, s4], p.warm, 2.1, 5.2);
      tc.polyline(sExp, p.navy, 2.5); tc.midArrow(sExp, p.navy, 2, 5.5);
      tc.line(s5[0], s5[1], s1[0], s1[1], p.cold, 2.4); tc.midArrow([s5, s1], p.cold, 2, 5);
      tc.dot(s1[0], s1[1], 3.6, p.navy, '1', 8, 9); tc.dot(s2[0], s2[1], 3.6, p.navy, '2', -10, 3);
      tc.dot(s3[0], s3[1], 3.6, p.hot, '3', -10, 0); tc.dot(s4[0], s4[1], 3.6, p.warm, '4', 10, -1);
      tc.dot(s5[0], s5[1], 3.6, p.navy, '5', 9, -5);
      tc.text(508, 182, '|W_K|', 10.5, p.navy, true);
      tc.text(514, 100, 'V=c (Π_v) + p=c (φ)', 9.2, p.violet, true);
      tc.text(494, 294, 'φ=1→Otto · Π_v=1→Diesel', 10, p.violet, true);
      tc.text(494, 310, 'Realer Motor (Dual Cycle)', 9.5, p.muted);
    },

    GASTURBINE_PV(tc) {
      const p = tc.palette;
      tc.header('Gas- & Flugzeugturbine (Joule-Brayton-Prozess)', 'Offener Strömungsprozess: 2 Isentropen + 2 Isobaren · η_Joule = 1 − Π^(-(κ−1)/κ)');
      tc.box(20, 58, 272, 264, p.cardTint, alpha(p.warm, 0.55));
      tc.text(156, 76, 'p,V-Diagramm (Strahltriebwerk / GT)', 12, p.warm, true);
      const ox1 = 54, oy1 = 266; tc.axes(ox1, oy1, 276, 96, 'V', 'p');
      const j1 = [152,238], j2 = [100,126], j3 = [160,126], j4 = [258,238];
      const jComp = tc.sampleHyperbolaBetween(j1, j2, ox1, oy1);
      const jExp = tc.sampleHyperbolaBetween(j3, j4, ox1, oy1);
      tc.filledPolygon([...jComp, ...jExp], alpha(p.warm, 0.24));
      tc.polyline(jComp, p.navy, 2.8); tc.midArrow(jComp, p.navy, 2.2, 6);
      tc.line(j2[0], j2[1], j3[0], j3[1], p.hot, 3); tc.midArrow([j2, j3], p.hot, 2.4, 6);
      tc.polyline(jExp, p.navy, 2.8); tc.midArrow(jExp, p.navy, 2.2, 6);
      tc.line(j4[0], j4[1], j1[0], j1[1], p.cold, 2.6); tc.midArrow([j4, j1], p.cold, 2.2, 6);
      tc.dashedLine(ox1, j2[1], j2[0], j2[1], p.grid, 1.3); tc.text(ox1 - 6, j2[1], 'p₂', 10.5, p.ink, true, 'right');
      tc.dashedLine(ox1, j1[1], j1[0], j1[1], p.grid, 1.3); tc.text(ox1 - 6, j1[1], 'p₁', 10.5, p.ink, true, 'right');
      tc.dot(j1[0], j1[1], 4, p.navy, '1', -2, 12); tc.dot(j2[0], j2[1], 4, p.navy, '2', -12, 1);
      tc.dot(j3[0], j3[1], 4, p.hot, '3', 12, 0); tc.dot(j4[0], j4[1], 4, p.navy, '4', 6, 12);
      tc.text(154, 190, '|W_K|', 11.5, p.navy, true);
      tc.text(142, 105, 'Brennkammer (p = c)', 9.8, p.hot, true);
      tc.text(230, 166, 'Turbine /', 9.6, p.navy, true);
      tc.text(230, 179, 'Schubdüse', 9.6, p.navy, true);
      tc.text(156, 294, '1→2 Verdichter · 3→4 Turbine/Düse', 10.2, p.navy, true);
      tc.text(156, 310, 'Druckverhältnis Π = p₂ / p₁', 9.8, p.warm, true);

      tc.box(308, 58, 272, 264, p.cardTint, alpha(p.cyan, 0.55));
      tc.text(444, 76, 'T,s-Diagramm (Joule-Brayton)', 12, p.cyan, true);
      const ox2 = 342, oy2 = 266; tc.axes(ox2, oy2, 562, 96, 's', 'T');
      const t1 = [388,236], t2 = [388,184], t3 = [524,110], t4 = [524,186];
      const iso23 = tc.sampleExpBetween(t2, t3, 286);
      const iso41 = tc.sampleExpBetween(t4, t1, 286);
      tc.filledPolygon([...iso23, ...iso41], alpha(p.cyan, 0.24));
      tc.line(t1[0], t1[1], t2[0], t2[1], p.navy, 2.8); tc.midArrow([t1, t2], p.navy, 2.2, 6);
      tc.polyline(iso23, p.hot, 3); tc.midArrow(iso23, p.hot, 2.4, 6);
      tc.line(t3[0], t3[1], t4[0], t4[1], p.navy, 2.8); tc.midArrow([t3, t4], p.navy, 2.2, 6);
      tc.polyline(iso41, p.cold, 2.8); tc.midArrow(iso41, p.cold, 2.2, 6);
      tc.dot(t1[0], t1[1], 4, p.navy, '1', -12, 4); tc.dot(t2[0], t2[1], 4, p.navy, '2', -12, -4);
      tc.dot(t3[0], t3[1], 4, p.hot, '3', 12, -4); tc.dot(t4[0], t4[1], 4, p.navy, '4', 12, 6);
      tc.text(456, 184, '|W_K| = q_zu − |q_ab|', 10.5, p.navy, true);
      tc.text(448, 134, 'p₂ = c (+ q_zu)', 10, p.hot, true);
      tc.text(456, 232, 'p₁ = c (− q_ab)', 10, p.cold, true);
      tc.text(444, 294, 'η_Joule = 1 − (p₁/p₂)^((κ−1)/κ)', 10.6, p.navy, true);
      tc.text(444, 310, 'Abgas ~550 °C → ideal für GuD!', 9.8, p.green, true);
    },

    JOULE_AND_HEATPUMP(tc) {
      const p = tc.palette;
      tc.header('Gasturbinen-Anlage (GuD) & Kompressions-Wärmepumpe', 'Offener Strömungsprozess vs. 4-Komponenten-Kältekreislauf');
      tc.box(24, 56, 552, 120, p.cardTint, alpha(p.warm, 0.55));
      tc.text(300, 74, 'Gas- / Flugzeugturbine & GuD  (η_Joule = 1 − (p₁/p₂)^((κ−1)/κ))', 12, p.navy, true);
      tc.pill(94, 122, 104, 40, alpha(p.cyan, 0.16), p.cyan, '1→2 Verdichter', p.cyan, 11);
      tc.arrow(148, 122, 198, 122, p.ink);
      tc.pill(260, 122, 120, 40, alpha(p.hot, 0.16), p.hot, '2→3 Brennkammer', p.hot, 11);
      tc.arrow(322, 122, 372, 122, p.ink);
      tc.pill(430, 122, 112, 40, alpha(p.warm, 0.18), p.warm, '3→4 Turbine', p.warm, 11);
      tc.arrow(488, 122, 548, 122, p.green, 'P_net');
      tc.dashedLine(94, 152, 430, 152, p.navy, 2.2);
      tc.text(262, 164, 'Gemeinsame Welle (GuD-Abgas → Dampfprozess > 60 %!)', 10.5, p.navy, true);

      tc.box(24, 190, 552, 132, p.cardTint, alpha(p.cyan, 0.55));
      tc.text(300, 208, 'Kompressions-Wärmepumpe / Kältemaschine (4 Komponenten)', 12, p.cyan, true);
      tc.pill(104, 260, 112, 36, alpha(p.violet, 0.16), p.violet, '1. Verdichter', p.violet, 11);
      tc.arrow(162, 260, 196, 260, p.hot);
      tc.pill(256, 260, 116, 36, alpha(p.hot, 0.16), p.hot, '2. Kondensator', p.hot, 11);
      tc.arrow(316, 260, 348, 260, p.warm);
      tc.pill(394, 260, 88, 36, alpha(p.warm, 0.16), p.warm, '3. Drossel', p.warm, 11);
      tc.arrow(440, 260, 472, 260, p.cold);
      tc.pill(520, 260, 94, 36, alpha(p.cold, 0.16), p.cold, '4. Verdampfer', p.cold, 10.5);
      tc.text(104, 294, '+ W_zu (Strom)', 10.5, p.violet, true);
      tc.text(256, 294, '→ Q_H (Heizung)', 10.5, p.hot, true);
      tc.text(394, 294, 'p↓ · h = const.', 10.5, p.muted);
      tc.text(520, 294, '← Q₀ (Kälte/Umw.)', 10.5, p.cold, true);
    },

    // --- K5-K8: Wärme, Entropie & Dampf ---
    HEAT_TRANSFER_MODES(tc) {
      const p = tc.palette;
      tc.header('Die 3 Mechanismen der Wärmeübertragung', 'Leitung (Fourier) · Konvektion (Newton) · Strahlung (Stefan-Boltzmann)');
      [
        ['1. Wärmeleitung', 'Fourier · Kontakt im Feststoff', p.navy],
        ['2. Konvektion', 'Newton · Fluidströmung', p.cyan],
        ['3. Strahlung', 'Stefan-Boltzmann · Vakuum!', p.warm]
      ].forEach(([title, sub, col], i) => {
        const bx = 22 + i * 190;
        tc.box(bx, 58, 176, 258, p.cardTint, alpha(col, 0.6));
        tc.text(bx + 88, 80, title, 13, col, true);
        tc.text(bx + 88, 98, sub, 10, p.muted);
        if (i === 0) {
          tc.rect(bx + 26, 122, 124, 64, alpha(col, 0.14), col);
          tc.arrow(bx + 42, 154, bx + 134, 154, p.hot, 'T₁ > T₂', null, 3);
          tc.pill(bx + 88, 222, 152, 28, alpha(col, 0.12), col, 'Q̇ = −λ·A·(dT/dx)', col, 11.5);
          tc.text(bx + 88, 264, 'Cu: λ ≈ 380 W/(m·K)', 10.5, p.ink);
          tc.text(bx + 88, 282, 'Dämmung: λ ≈ 0,035', 10.5, p.green, true);
        } else if (i === 1) {
          tc.rect(bx + 24, 122, 20, 68, alpha(p.hot, 0.3), p.hot);
          tc.text(bx + 34, 156, 'W', 11, p.hot, true);
          tc.arrow(bx + 62, 178, bx + 62, 126, p.cyan, null, null, 2.4);
          tc.arrow(bx + 94, 178, bx + 94, 126, p.cyan, null, null, 2.4);
          tc.arrow(bx + 126, 178, bx + 126, 126, p.cyan, null, null, 2.4);
          tc.text(bx + 104, 154, 'Strömung', 10.5, p.navy, true);
          tc.pill(bx + 88, 222, 152, 28, alpha(col, 0.12), col, 'Q̇ = α·A·(T_F − T_W)', col, 11.5);
          tc.text(bx + 88, 264, 'Freie vs. erzwungene', 10.5, p.ink);
          tc.text(bx + 88, 282, 'Kennzahlen: Re, Nu, Pr', 10.5, p.cyan, true);
        } else {
          tc.circle(bx + 44, 154, 18, alpha(p.warm, 0.3), p.warm, 2.2);
          tc.text(bx + 44, 154, 'T₁', 11, p.hot, true);
          tc.arrow(bx + 70, 144, bx + 138, 144, p.warm, null, null, 2.2);
          tc.arrow(bx + 70, 164, bx + 138, 164, p.hot, null, null, 2.2);
          tc.text(bx + 104, 128, 'IR-Wellen', 10.5, p.warm, true);
          tc.pill(bx + 88, 222, 152, 28, alpha(col, 0.12), col, 'E = ε · σ · T⁴', col, 12);
          tc.text(bx + 88, 264, 'Kein Medium nötig!', 10.5, p.ink);
          tc.text(bx + 88, 282, 'Stark bei hohen T (T⁴)', 10.5, p.hot, true);
        }
      });
    },

    MULTILAYER_WALL(tc) {
      const p = tc.palette;
      tc.header('Mehrschichtige Wand & k-Wert (U-Wert)', '1/k = 1/α_i + Δx₁/λ₁ + Δx₂/λ₂ + 1/α_a  |  Q̇ = k·A·ΔT');
      const x0 = 136, x1 = 236, x2 = 386;
      tc.rect(x0, 74, x1 - x0, 174, alpha(p.muted, 0.22), p.navy);
      tc.rect(x1, 74, x2 - x1, 174, alpha(p.warm, 0.22), p.warm);
      tc.text((x0 + x1) / 2, 260, 'Mauerwerk (λ₁)', 11, p.navy, true);
      tc.text((x1 + x2) / 2, 260, 'Dämmung (λ₂ klein!)', 11, p.warm, true);
      tc.text(80, 92, 'Innen T_i', 12, p.hot, true); tc.text(80, 110, 'α_i', 11, p.muted);
      tc.text(448, 92, 'Außen T_a', 12, p.cold, true); tc.text(448, 110, 'α_a', 11, p.muted);
      const tPts = [[48,108],[106,108],[x0,124],[x1,142],[x2,224],[420,236],[490,236]];
      tc.polyline(tPts, p.hot, 3.2);
      tc.dot(x0, 124, 4, p.hot); tc.dot(x1, 142, 4, p.warm); tc.dot(x2, 224, 4, p.cold);
      tc.text(308, 172, 'Steiler T-Abfall', 11, p.hot, true);
      tc.text(308, 188, 'in Dämmung!', 11, p.hot, true);
      tc.box(24, 276, 552, 46, p.cardTint, alpha(p.navy, 0.5));
      tc.text(300, 299, 'Reihenschaltung:  R_ges = 1/(α_i·A) + Δx₁/(λ₁·A) + Δx₂/(λ₂·A) + 1/(α_a·A)', 11.5, p.navy, true);
    },

    PIPE_FLOW_REYNOLDS(tc) {
      const p = tc.palette;
      tc.header('Rohrwand-Wärmedurchgang & Strömungsregime (Re, Nu)', 'Logarithmisches Profil ln(r₂/r₁) · Re < 2320 laminar / Re ≥ 2320 turbulent');
      tc.box(24, 58, 260, 260, p.cardTint, alpha(p.navy, 0.45));
      tc.text(154, 78, 'Isoliertes Rohr (Zylinderwand)', 12, p.navy, true);
      const cx = 154, cy = 166;
      tc.circle(cx, cy, 70, alpha(p.warm, 0.25), p.warm, 2.2);
      tc.circle(cx, cy, 44, alpha(p.muted, 0.35), p.navy, 2.2);
      tc.circle(cx, cy, 30, alpha(p.hot, 0.25), p.hot, 2);
      tc.text(cx, cy, 'Heiß', 11.5, p.hot, true);
      tc.line(cx, cy, cx + 30, cy - 2, p.ink, 1.5);
      tc.text(cx + 16, cy - 12, 'r₁', 10.5, p.ink, true);
      tc.text(cx + 38, cy + 28, 'r₂', 10.5, p.navy, true);
      tc.text(cx + 62, cy - 42, 'r₃', 10.5, p.warm, true);
      tc.text(154, 256, "R'_λ = ln(r_{i+1}/r_i) / (2π·λ_i)", 11.5, p.navy, true);
      tc.pill(154, 286, 212, 26, alpha(p.warm, 0.16), p.warm, 'Kritischer Radius: r_krit = λ / α', p.warm, 11);

      tc.box(300, 58, 276, 260, p.cardTint, alpha(p.cyan, 0.5));
      tc.text(438, 78, 'Rohrströmung: Re = (u·d) / ν', 12.5, p.cyan, true);
      tc.text(372, 106, 'Laminar (Re < 2320)', 11.5, p.green, true);
      tc.line(320, 120, 556, 120, p.ink, 2); tc.line(320, 166, 556, 166, p.ink, 2);
      tc.arrow(334, 132, 440, 132, p.green, null, null, 2);
      tc.arrow(334, 143, 520, 143, p.green, null, null, 2.4);
      tc.arrow(334, 154, 440, 154, p.green, null, null, 2);
      tc.text(380, 192, 'Turbulent (Re ≥ 2320)', 11.5, p.hot, true);
      tc.line(320, 206, 556, 206, p.ink, 2); tc.line(320, 252, 556, 252, p.ink, 2);
      tc.polyline([[332,228],[366,216],[404,240],[446,218],[490,242],[536,224]], p.hot, 2.5);
      tc.text(438, 272, 'Wirbel → viel besseres α!', 11.5, p.hot, true);
      tc.pill(438, 298, 232, 24, alpha(p.cyan, 0.16), p.cyan, 'Nu = α·L/λ  →  α = Nu·λ/L', p.cyan, 11.5);
    },

    RADIATION_BALANCE(tc) {
      const p = tc.palette;
      tc.header('Strahlungsbilanz, Stefan-Boltzmann & Wien', 'a + r + d = 1   |   E_s = σ · T⁴ = C_s · (T/100)⁴');
      tc.box(24, 58, 260, 258, p.cardTint, alpha(p.warm, 0.55));
      tc.text(154, 78, 'Strahlung an einer Oberfläche', 12, p.navy, true);
      tc.rect(48, 186, 212, 36, alpha(p.muted, 0.3), p.ink);
      tc.text(154, 204, 'Wand / Körper', 11.5, p.ink, true);
      tc.arrow(74, 102, 146, 182, p.warm, 'E (100%)', null, 3);
      tc.arrow(156, 182, 234, 104, p.cyan, 'Reflexion r·E', null, 2.6);
      tc.arrow(154, 188, 154, 214, p.hot, null, null, 2.6);
      tc.text(204, 204, 'a·E', 11, p.hot, true);
      tc.arrow(154, 224, 154, 268, p.green, null, null, 2.4);
      tc.text(204, 250, 'Transm. d·E', 11, p.green, true);
      tc.pill(154, 292, 204, 24, alpha(p.navy, 0.12), p.navy, 'a + r + d = 1  |  ε = a', p.navy, 12);

      tc.box(300, 58, 276, 258, p.cardTint, alpha(p.hot, 0.55));
      tc.text(438, 78, 'Planck-Spektrum & T⁴-Gesetz', 12, p.hot, true);
      tc.axes(332, 224, 558, 98, 'λ →', 'E_λ');
      tc.quadCurve(344, 224, 386, 74, 488, 218, p.hot, 3);
      tc.text(416, 114, 'T₂ hoch', 11, p.hot, true);
      tc.quadCurve(366, 224, 444, 154, 540, 222, p.warm, 2.6);
      tc.text(480, 174, 'T₁ tiefer', 11, p.warm, true);
      tc.arrow(436, 160, 396, 124, p.violet, null, null, 2, 6);
      tc.pill(438, 260, 244, 26, alpha(p.hot, 0.14), p.hot, '2 × T  ⇒  2⁴ = 16 × Strahlung!', p.hot, 11.5);
      tc.text(438, 296, 'σ = 5,67·10⁻⁸ W/(m²·K⁴)  |  C_s = 5,67', 11, p.navy, true);
    },

    RADIATION_SHIELD(tc) {
      const p = tc.palette;
      tc.header('Strahlungsaustausch mit Strahlungsschirm (Dewar)', 'ε₁₂ = 1 / (1/ε₁ + 1/ε₂ − 1)  ·  Schirme drosseln Q̇_s drastisch');
      tc.rect(46, 76, 38, 170, alpha(p.hot, 0.25), p.hot);
      tc.text(65, 148, 'Wand 1', 11, p.hot, true); tc.text(65, 168, 'T₁, ε₁', 12, p.ink, true);
      tc.rect(286, 76, 20, 170, alpha(p.cyan, 0.3), p.cyan);
      tc.text(296, 64, 'Strahlungsschirm (T_s, ε_s klein!)', 11.5, p.cyan, true);
      tc.rect(516, 76, 38, 170, alpha(p.cold, 0.25), p.cold);
      tc.text(535, 148, 'Wand 2', 11, p.cold, true); tc.text(535, 168, 'T₂, ε₂', 12, p.ink, true);
      tc.arrow(96, 134, 274, 134, p.warm, 'Spalt 1: R₁', null, 2.6);
      tc.arrow(274, 186, 96, 186, p.cyan, null, 'Reflexion!', 2);
      tc.arrow(318, 158, 504, 158, p.warm, 'Spalt 2: R₂ (stark gebremst!)', null, 2.6);
      tc.box(34, 260, 532, 62, p.cardTint, alpha(p.navy, 0.5));
      tc.text(300, 281, '1 schwarzer Schirm → 50 % Reduktion  |  1 verspiegelter Schirm (ε_s = 0,05) → > 96 % Reduktion!', 11.5, p.navy, true);
      tc.text(300, 303, 'Dewar / Thermoskanne: Vakuum (Leitung = 0) + Verspiegelung (Strahlung ≈ 0)', 11, p.green, true);
    },

    HEAT_EXCHANGER_LMTD(tc) {
      const p = tc.palette;
      tc.header('Wärmeübertrager: Gleichstrom vs. Gegenstrom (LMTD)', 'Δt_m = (Δt_max − Δt_min) / ln(Δt_max / Δt_min)');
      tc.box(22, 58, 270, 260, p.cardTint, alpha(p.warm, 0.5));
      tc.text(157, 78, 'Gleichstrom (→ / →)', 12.5, p.warm, true);
      tc.axes(54, 256, 272, 98, 'Fläche A', 'T');
      tc.quadCurve(72, 114, 148, 158, 252, 174, p.hot, 3);
      tc.quadCurve(72, 240, 148, 206, 252, 192, p.cold, 3);
      tc.arrow(102, 126, 134, 142, p.hot, null, null, 2, 6);
      tc.arrow(102, 224, 134, 212, p.cold, null, null, 2, 6);
      tc.dashedLine(72, 114, 72, 240, p.muted); tc.text(86, 178, 'Δt_max', 10.5, p.ink, true);
      tc.dashedLine(252, 174, 252, 192, p.muted); tc.text(230, 162, 'Δt_min', 10.5, p.ink, true);
      tc.text(157, 286, 'Keine Überkreuzung möglich!', 11, p.hot, true);
      tc.text(157, 302, '(t_b,aus < t_a,aus zwingend)', 10.5, p.muted);

      tc.box(308, 58, 270, 260, p.cardTint, alpha(p.green, 0.55));
      tc.text(443, 78, 'Gegenstrom (→ / ←) – Überlegen!', 12.5, p.green, true);
      tc.axes(340, 256, 558, 98, 'Fläche A', 'T');
      tc.line(358, 112, 538, 196, p.hot, 3);
      tc.line(538, 238, 358, 150, p.cold, 3);
      tc.arrow(430, 146, 462, 160, p.hot, null, null, 2, 6);
      tc.arrow(462, 201, 430, 185, p.cold, null, null, 2, 6);
      tc.dashedLine(358, 150, 538, 150, p.green, 1.4);
      tc.text(460, 134, 't_b,aus > t_a,aus!', 11, p.green, true);
      tc.text(443, 286, 'Größeres Δt_m → kleinere Fläche A!', 11, p.green, true);
      tc.text(443, 302, 'Q̇ = k · A · Δt_m', 11.5, p.navy, true);
    },

    SECOND_LAW_ARROW(tc) {
      const p = tc.palette;
      tc.header('2. Hauptsatz & Thermodynamischer Zeitpfeil', 'Reale Prozesse sind Einbahnstraßen: ΔS_ges = ΔS_irr > 0');
      tc.box(24, 60, 552, 96, p.cardTint, alpha(p.green, 0.55));
      tc.pill(114, 108, 130, 44, alpha(p.hot, 0.16), p.hot, 'Warm (T₁)', p.hot, 13);
      tc.arrow(188, 96, 412, 96, p.green, 'Spontan (ΔS_irr > 0) ✓', null, 3);
      tc.arrow(412, 126, 188, 126, p.hot, null, 'Von selbst? VERBOTEN (2. HS) ✗', 2.2);
      tc.pill(486, 108, 130, 44, alpha(p.cold, 0.16), p.cold, 'Kalt (T₂)', p.cold, 13);
      [
        ['Reibung / Dissipation', 'W_diss > 0 → Wärme', p.hot],
        ['Adiabate Drosselung', 'h = const., p↓ → Δs > 0', p.warm],
        ['Wärmeübergang & Mischen', 'ΔT > 0 → Exergie weg', p.violet]
      ].forEach(([t, s, col], idx) => {
        const bx = 24 + idx * 188;
        tc.box(bx, 174, 176, 84, p.cardTint, alpha(col, 0.55));
        tc.text(bx + 88, 202, t, 11.5, col, true);
        tc.text(bx + 88, 230, s, 11, p.ink);
      });
      tc.pill(300, 292, 520, 36, alpha(p.navy, 0.10), p.navy, 'Clausius: ∮ dQ/T ≤ 0   |   Entropieprinzip: dS_ges = dS_irr ≥ 0', p.navy, 12.5);
    },

    EXERGY_ANERGY(tc) {
      const p = tc.palette;
      tc.header('Exergie, Anergie & Satz von Gouy-Stodola', 'Energie = Exergie (Arbeitswert) + Anergie (Rest)  |  E_v = T_u · S_irr');
      [
        ['Strom / Mechanik', 1.00, p.green],
        ['Flamme (1000 °C)', 0.78, p.hot],
        ['Dampf (300 °C)', 0.49, p.warm],
        ['Heizwasser (50 °C)', 0.14, p.cyan]
      ].forEach(([label, exFrac, col], idx) => {
        const y = 68 + idx * 46;
        tc.text(162, y + 16, label, 12, p.ink, true, 'right');
        const totalW = 360, exW = totalW * exFrac, anW = totalW - exW;
        if (exW > 2) {
          tc.rect(176, y, exW, 30, alpha(col, 0.85));
          if (exW > 56) tc.text(176 + exW / 2, y + 15, `Exergie ${Math.round(exFrac * 100)}%`, 11, '#FFFFFF', true);
        }
        if (anW > 2) {
          tc.rect(176 + exW, y, anW, 30, alpha(p.grid, 0.7));
          if (anW > 64) tc.text(176 + exW + anW / 2, y + 15, `Anergie ${Math.round((1 - exFrac) * 100)}%`, 10.5, p.ink, true);
        }
      });
      tc.box(28, 256, 544, 64, p.cardTint, alpha(p.hot, 0.55));
      tc.text(300, 278, 'Exergie der Wärme:  E_Q = Q · (1 − T_u / T)    |    Gouy-Stodola:  Ė_v = T_u · Ṡ_irr', 12.5, p.navy, true);
      tc.text(300, 301, 'Energie bleibt erhalten – aber Exergie wird bei jedem realen Prozess vernichtet!', 11.5, p.hot, true);
    },

    TS_ENTROPY_DIAGRAM(tc) {
      const p = tc.palette;
      tc.header('Das T,s-Diagramm: Zustandsänderungen & Wärmefläche', 'q₁₂ = ∫ T ds (Fläche unter Kurve)  ·  Isochore steiler als Isobare!');
      const oy = 294, cx = 224, cy = 186;
      tc.axes(76, oy, 396, 60, 'Entropie s →', 'T [K]');
      const isobarFull = [...tc.sampleExpBetween([136, 228], [cx, cy], oy, 18), ...tc.sampleExpBetween([cx, cy], [338, 118], oy, 18).slice(1)];
      const isochorFull = [...tc.sampleExpBetween([168, 250], [cx, cy], oy, 18), ...tc.sampleExpBetween([cx, cy], [290, 88], oy, 18).slice(1)];
      tc.filledPolygon([[isobarFull[0][0], oy], ...isobarFull, [isobarFull[isobarFull.length - 1][0], oy]], alpha(p.warm, 0.16));
      tc.line(cx, 78, cx, 282, p.navy, 3); tc.text(cx + 8, 84, 'Isentrop (s=c)', 11, p.navy, true, 'left');
      tc.line(102, cy, 366, cy, p.cyan, 3); tc.text(366, cy - 11, 'Isotherm (T=c)', 11, p.cyan, true, 'right');
      tc.polyline(isochorFull, p.violet, 3); tc.text(294, 94, 'Isochor', 11, p.violet, true, 'left');
      tc.polyline(isobarFull, p.warm, 3); tc.text(342, 122, 'Isobar', 11, p.warm, true, 'left');
      tc.dot(cx, cy, 5.5, p.hot);
      tc.text(286, 266, 'Fläche = q₁₂ = ∫ T ds', 11.5, p.warm, true);

      tc.box(412, 64, 168, 244, p.cardTint, alpha(p.navy, 0.45));
      tc.text(496, 84, 'Δs-Formeln', 13, p.navy, true);
      tc.text(422, 114, 'Isochor:', 11, p.violet, true, 'left'); tc.text(422, 130, 'c_v · ln(T₂/T₁)', 11, p.ink, false, 'left');
      tc.text(422, 158, 'Isobar:', 11, p.warm, true, 'left'); tc.text(422, 174, 'c_p · ln(T₂/T₁)', 11, p.ink, false, 'left');
      tc.text(422, 202, 'Isotherm:', 11, p.cyan, true, 'left'); tc.text(422, 218, 'R_i · ln(p₁/p₂)', 11, p.ink, false, 'left');
      tc.text(422, 248, 'Steigung:', 11, p.hot, true, 'left'); tc.text(422, 264, 'T/c_v > T/c_p', 11.5, p.hot, true, 'left');
      tc.text(422, 282, '→ Isochore steiler!', 10.5, p.muted, false, 'left');
    },

    WET_STEAM_DOME(tc) {
      const p = tc.palette;
      tc.header('Das Nassdampfgebiet im T,s-Diagramm (Glockenkurve)', 'Siedelinie (x=0) · Taulinie (x=1) · Kritischer Punkt K (374 °C / 221 bar)');
      tc.axes(70, 294, 558, 58, 'Entropie s [kJ/(kg·K)] →', 'T [°C]');
      const domeLeft = tc.sampleQuadCurve(128, 280, 198, 96, 296, 96, 28);
      const domeRight = tc.sampleQuadCurve(296, 96, 394, 96, 464, 280, 28);
      tc.filledPolygon([...domeLeft, ...domeRight.slice(1)], alpha(p.cyan, 0.16));
      tc.polyline(domeLeft, p.cold, 3.4);
      tc.polyline(domeRight, p.warm, 3.4);
      const minByY = (pts, ty) => pts.reduce((best, pt) => Math.abs(pt[1] - ty) < Math.abs(best[1] - ty) ? pt : best, pts[0]);
      const leftI = minByY(domeLeft, 180), rightI = minByY(domeRight, 180);
      tc.polyline([[134, 252], leftI, rightI, [502, 88]], p.hot, 2.8);
      tc.dot(296, 96, 6, p.hot, 'K (374 °C, 221 bar)', 0, -14);
      tc.dot(leftI[0], leftI[1], 4.5, p.cold, "x=0 (')", -28, -12);
      const midX = leftI[0] + (rightI[0] - leftI[0]) * 0.6;
      tc.dot(midX, 180, 5, p.navy, 'x', 0, -14);
      tc.dot(rightI[0], rightI[1], 4.5, p.warm, "x=1 ('')", 28, -12);
      tc.text(112, 166, 'Flüssig-', 11.5, p.cold, true); tc.text(112, 182, 'keit', 11.5, p.cold, true);
      tc.text(296, 218, 'Nassdampfgebiet', 13, p.navy, true);
      tc.text(296, 236, '(0 < x < 1 · Isobaren waagerecht!)', 10.5, p.muted, true);
      tc.text(508, 152, 'Überhitzter', 11.5, p.hot, true); tc.text(508, 168, 'Heißdampf', 11.5, p.hot, true);
      tc.pill(296, 268, 240, 26, alpha(p.navy, 0.12), p.navy, "Hebelgesetz: z = z' + x·(z'' − z')", p.navy, 11.5);
    },

    MOLLIER_HS_DIAGRAM(tc) {
      const p = tc.palette;
      tc.header('Das Mollier-h,s-Diagramm (Turbinen-Werkzeug)', 'Senkrecht = isentrope Turbine (Δh = w_T) · Waagerecht = Drossel (h = c)');
      tc.axes(70, 294, 558, 60, 'Entropie s [kJ/(kg·K)] →', 'h [kJ/kg]');
      tc.quadCurve(108, 286, 264, 186, 496, 168, p.cyan, 3.2);
      tc.text(496, 154, 'Taulinie (x = 1)', 11.5, p.cyan, true, 'right');
      tc.quadCurve(160, 240, 288, 140, 434, 68, p.muted, 1.8, true);
      tc.text(440, 74, 'p₁ (hoch)', 11, p.muted, true, 'left');
      tc.quadCurve(186, 280, 340, 232, 530, 174, p.muted, 1.8, true);
      tc.text(530, 192, 'p₂ (tief)', 11, p.muted, true, 'right');
      tc.quadCurve(148, 290, 310, 242, 514, 226, alpha(p.cold, 0.6), 1.6, true);
      tc.text(514, 240, 'x = 0,9', 10.5, p.cold, true, 'right');
      const x1 = 330, y1 = 112, y2s = 236, x2r = 374, y2r = 216;
      tc.arrow(x1, y1, x1, y2s, p.green, null, null, 3.2);
      tc.arrow(x1, y1, x2r, y2r, p.hot, null, null, 3);
      tc.arrow(x1, y1, 456, y1, p.violet, 'Drossel (h = const.)', null, 2.4);
      tc.dot(x1, y1, 5, p.navy, '1 (Frischdampf)', -58, -10);
      tc.dot(x1, y2s, 5, p.green, '2s', -16, 12);
      tc.dot(x2r, y2r, 5, p.hot, '2 (real)', 28, 8);
      tc.text(282, 176, 'w_t,s = h₁−h_2s', 11.5, p.green, true);
      tc.text(422, 186, 'Reibung → Δs > 0', 11, p.hot, true);
      tc.pill(220, 274, 210, 24, alpha(p.hot, 0.14), p.hot, 'w_t,real = η_sT · (h₁ − h_2s)', p.hot, 11.5);
    },

    CLAUSIUS_RANKINE(tc) {
      const p = tc.palette;
      tc.header('Clausius-Rankine-Dampfkraftwerk & Zwischenüberhitzung', '4 Komponenten · Schutz vor Tropfenschlagerosion (x > 0,88)');
      tc.box(22, 58, 286, 260, p.cardTint, alpha(p.navy, 0.45));
      tc.text(165, 76, 'Anlagenschema (4 Schritte)', 12, p.navy, true);
      tc.pill(165, 108, 146, 32, alpha(p.hot, 0.16), p.hot, '2. Kessel (+ q_zu)', p.hot, 11.5);
      tc.pill(256, 184, 92, 34, alpha(p.warm, 0.18), p.warm, '3. Turbine', p.warm, 11.5);
      tc.pill(165, 258, 152, 32, alpha(p.cold, 0.16), p.cold, '4. Kondensator (−q_ab)', p.cold, 11);
      tc.pill(74, 184, 90, 34, alpha(p.cyan, 0.16), p.cyan, '1. Pumpe', p.cyan, 11.5);
      tc.arrow(240, 108, 256, 164, p.hot, null, null, 2.4);
      tc.arrow(256, 204, 240, 258, p.warm, null, null, 2.4);
      tc.arrow(88, 258, 74, 204, p.cold, null, null, 2.4);
      tc.arrow(74, 164, 88, 108, p.cyan, null, null, 2.4);
      tc.text(165, 178, 'w_net = w_T − w_P', 11.5, p.navy, true);
      tc.text(165, 196, 'w_P ≪ w_T!', 11, p.green, true);
      tc.text(165, 300, 'η_CR = (w_T − w_P) / q_zu', 12, p.navy, true);

      tc.box(322, 58, 256, 260, p.cardTint, alpha(p.warm, 0.5));
      tc.text(450, 76, 'T,s mit Zwischenüberhitzung (ZÜ)', 11.5, p.warm, true);
      tc.axes(350, 274, 562, 94, 's', 'T');
      const crL = tc.sampleQuadCurve(366, 268, 398, 138, 438, 138, 20);
      const crR = tc.sampleQuadCurve(438, 138, 478, 138, 514, 268, 20);
      tc.polyline([...crL, ...crR.slice(1)], p.grid, 2.2);
      const pPump = [374,248], pBoilL = [398,180], pBoilR = [472,180], pLive = [496,116], pHdOut = [496,166], pZue = [532,116], pNdOut = [532,248];
      const segLiq = tc.sampleExpBetween(pPump, pBoilL, 286, 14);
      const segSup = tc.sampleExpBetween(pBoilR, pLive, 286, 14);
      const segReh = tc.sampleExpBetween(pHdOut, pZue, 286, 14);
      tc.filledPolygon([...segLiq, ...segSup, pHdOut, ...segReh, pNdOut], alpha(p.warm, 0.22));
      tc.polyline([...segLiq, pBoilR, ...segSup.slice(1)], p.hot, 2.8);
      tc.arrow(pLive[0], pLive[1], pHdOut[0], pHdOut[1], p.navy, null, null, 2.6, 6);
      tc.polyline(segReh, p.warm, 2.8); tc.midArrow(segReh, p.warm, 2.2, 5.5);
      tc.arrow(pZue[0], pZue[1], pNdOut[0], pNdOut[1], p.green, null, null, 2.8, 6);
      tc.line(pNdOut[0], pNdOut[1], pPump[0], pPump[1], p.cold, 2.6); tc.midArrow([pNdOut, pPump], p.cold, 2.1, 5.5);
      tc.dashedLine(496, 166, 496, 248, alpha(p.hot, 0.55), 2);
      tc.text(448, 218, '|w_K|', 11, p.navy, true);
      tc.text(516, 102, 'ZÜ', 11.5, p.warm, true);
      tc.text(534, 262, 'trockener!', 10.5, p.green, true);
      tc.text(450, 300, 'x steigt: ~84 % → ~94 %!', 11.5, p.green, true);
    }
  };

  function renderDiagram(canvas, diagramId, isDark = false) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(240, rect.width || canvas.clientWidth || 600);
    const cssH = cssW * (340 / 600);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const palette = thermoPaletteFor(isDark);
    const tc = new ThermoCanvas(ctx, cssW, cssH, palette);
    const fn = RENDERERS[diagramId];
    if (fn) {
      fn(tc);
    } else {
      tc.header(diagramId || 'Diagramm', 'Vorschau');
    }
  }

  function renderAllVisibleCanvases(root, isDark) {
    const canvases = (root || document).querySelectorAll('canvas[data-diagram]');
    canvases.forEach((cv) => renderDiagram(cv, cv.getAttribute('data-diagram'), isDark));
  }

  global.ThermoDiagrams = {
    renderDiagram,
    renderAllVisibleCanvases,
    diagramIds: Object.keys(RENDERERS)
  };
})(window);
