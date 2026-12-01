/**
 * Einheitlicher Typografie-Parser für alle Thermodynamik-Formeln und -Symbole.
 * 1:1 Port von Android `ThermoRichText.kt` (ThermoTextFormatter):
 * Verwandelt Underscore-Indizes (z. B. T_i, c_p,1, r_{i+1}, η_Otto, Q̇_s)
 * und Potenz-Ausdrücke (z. B. ε^(κ−1), (p₁/p₂)^((κ−1)/κ), 8^0,4) in sauber
 * tief- bzw. hochgestellte Segmente – für DOM-UI und HTML5 Canvas.
 */
(function (global) {
  'use strict';

  const SUP_MODIFIERS = '\u2070\u00B9\u00B2\u00B3\u2074\u2075\u2076\u2077\u2078\u2079\u207A\u207B\u207F\u1DBB';
  const LETTER_RE = /\p{L}/u;

  function isCoreSymbolChar(ch) {
    if (!ch) return false;
    if (ch >= '0' && ch <= '9') return true;
    if (SUP_MODIFIERS.indexOf(ch) !== -1) return false;
    return LETTER_RE.test(ch);
  }

  function isValidBasePrevChar(ch) {
    if (!ch) return false;
    return (
      isCoreSymbolChar(ch) ||
      ch === "'" ||
      ch === '′' ||
      ch === '\u0307' ||
      ch === ')' ||
      ch === ']' ||
      (ch >= '₀' && ch <= '₉')
    );
  }

  function parseThermoSegments(raw) {
    if (raw == null) return [];
    const str = String(raw);
    if (!str.includes('_') && !str.includes('^')) {
      return str.length === 0 ? [] : [{ text: str, style: 'normal' }];
    }

    const segments = [];
    let normalBuf = '';

    function flushNormal() {
      if (normalBuf.length > 0) {
        segments.push({ text: normalBuf, style: 'normal' });
        normalBuf = '';
      }
    }

    let i = 0;
    const n = str.length;
    while (i < n) {
      const ch = str[i];

      // 1. Subscript: _ followed by {...} or symbol token
      if (ch === '_' && i > 0 && i + 1 < n && isValidBasePrevChar(str[i - 1])) {
        const next = str[i + 1];
        if (next === '{') {
          const close = str.indexOf('}', i + 2);
          if (close > i + 2) {
            flushNormal();
            segments.push({ text: str.slice(i + 2, close), style: 'sub' });
            i = close + 1;
            continue;
          }
        } else if (isCoreSymbolChar(next)) {
          let j = i + 1;
          while (j < n) {
            const c = str[j];
            if (isCoreSymbolChar(c)) {
              j++;
            } else if (c === ',' && j + 1 < n && isCoreSymbolChar(str[j + 1])) {
              j++;
            } else {
              break;
            }
          }
          flushNormal();
          segments.push({ text: str.slice(i + 1, j), style: 'sub' });
          i = j;
          continue;
        }
      }

      // 2. Superscript: ^ followed by {...}, balanced (...), or signed number/letter token
      const lastStyle = segments.length > 0 ? segments[segments.length - 1].style : null;
      if (ch === '^' && i > 0 && i + 1 < n && (isValidBasePrevChar(str[i - 1]) || lastStyle === 'sub')) {
        const next = str[i + 1];
        if (next === '{') {
          const close = str.indexOf('}', i + 2);
          if (close > i + 2) {
            flushNormal();
            const content = str.slice(i + 2, close).replace(/-/g, '−');
            segments.push({ text: content, style: 'sup' });
            i = close + 1;
            continue;
          }
        } else if (next === '(') {
          let depth = 0;
          let j = i + 1;
          while (j < n) {
            if (str[j] === '(') depth++;
            else if (str[j] === ')') {
              depth--;
              if (depth === 0) break;
            }
            j++;
          }
          if (j < n && str[j] === ')' && j > i + 2) {
            flushNormal();
            const inner = str.slice(i + 2, j).replace(/-/g, '−');
            segments.push({ text: inner, style: 'sup' });
            i = j + 1;
            continue;
          }
        } else if (next === '-' || next === '−' || isCoreSymbolChar(next)) {
          let j = i + 1;
          if (str[j] === '-' || str[j] === '−') j++;
          const startDigits = j;
          while (j < n) {
            const c = str[j];
            if (isCoreSymbolChar(c)) {
              j++;
            } else if (c === ',' && j + 1 < n && str[j + 1] >= '0' && str[j + 1] <= '9') {
              j++;
            } else {
              break;
            }
          }
          if (j > startDigits) {
            flushNormal();
            const content = str.slice(i + 1, j).replace(/-/g, '−');
            segments.push({ text: content, style: 'sup' });
            i = j;
            continue;
          }
        }
      }

      normalBuf += ch;
      i++;
    }

    flushNormal();
    return segments;
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatThermoHtml(raw) {
    const segs = parseThermoSegments(raw);
    let out = '';
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const safe = escapeHtml(s.text).replace(/\n/g, '<br>');
      if (s.style === 'sub') out += '<sub class="th-sub">' + safe + '</sub>';
      else if (s.style === 'sup') out += '<sup class="th-sup">' + safe + '</sup>';
      else out += safe;
    }
    return out;
  }

  global.ThermoMath = {
    parse: parseThermoSegments,
    escapeHtml: escapeHtml,
    formatHtml: formatThermoHtml
  };
})(window);
