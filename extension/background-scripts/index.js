"use strict";
(() => {
  // node_modules/browser-image-compression/dist/browser-image-compression.mjs
  function _mergeNamespaces(e4, t4) {
    return t4.forEach((function(t5) {
      t5 && "string" != typeof t5 && !Array.isArray(t5) && Object.keys(t5).forEach((function(r4) {
        if ("default" !== r4 && !(r4 in e4)) {
          var i4 = Object.getOwnPropertyDescriptor(t5, r4);
          Object.defineProperty(e4, r4, i4.get ? i4 : { enumerable: true, get: function() {
            return t5[r4];
          } });
        }
      }));
    })), Object.freeze(e4);
  }
  function copyExifWithoutOrientation(e4, t4) {
    return new Promise((function(r4, i4) {
      let o4;
      return getApp1Segment(e4).then((function(e5) {
        try {
          return o4 = e5, r4(new Blob([t4.slice(0, 2), o4, t4.slice(2)], { type: "image/jpeg" }));
        } catch (e6) {
          return i4(e6);
        }
      }), i4);
    }));
  }
  var getApp1Segment = (e4) => new Promise(((t4, r4) => {
    const i4 = new FileReader();
    i4.addEventListener("load", (({ target: { result: e5 } }) => {
      const i5 = new DataView(e5);
      let o4 = 0;
      if (65496 !== i5.getUint16(o4)) return r4("not a valid JPEG");
      for (o4 += 2; ; ) {
        const a4 = i5.getUint16(o4);
        if (65498 === a4) break;
        const s4 = i5.getUint16(o4 + 2);
        if (65505 === a4 && 1165519206 === i5.getUint32(o4 + 4)) {
          const a5 = o4 + 10;
          let f4;
          switch (i5.getUint16(a5)) {
            case 18761:
              f4 = true;
              break;
            case 19789:
              f4 = false;
              break;
            default:
              return r4("TIFF header contains invalid endian");
          }
          if (42 !== i5.getUint16(a5 + 2, f4)) return r4("TIFF header contains invalid version");
          const l4 = i5.getUint32(a5 + 4, f4), c4 = a5 + l4 + 2 + 12 * i5.getUint16(a5 + l4, f4);
          for (let e6 = a5 + l4 + 2; e6 < c4; e6 += 12) {
            if (274 == i5.getUint16(e6, f4)) {
              if (3 !== i5.getUint16(e6 + 2, f4)) return r4("Orientation data type is invalid");
              if (1 !== i5.getUint32(e6 + 4, f4)) return r4("Orientation data count is invalid");
              i5.setUint16(e6 + 8, 1, f4);
              break;
            }
          }
          return t4(e5.slice(o4, o4 + 2 + s4));
        }
        o4 += 2 + s4;
      }
      return t4(new Blob());
    })), i4.readAsArrayBuffer(e4);
  }));
  var e = {};
  var t = { get exports() {
    return e;
  }, set exports(t4) {
    e = t4;
  } };
  !(function(e4) {
    var r4, i4, UZIP2 = {};
    t.exports = UZIP2, UZIP2.parse = function(e5, t4) {
      for (var r5 = UZIP2.bin.readUshort, i5 = UZIP2.bin.readUint, o4 = 0, a4 = {}, s4 = new Uint8Array(e5), f4 = s4.length - 4; 101010256 != i5(s4, f4); ) f4--;
      o4 = f4;
      o4 += 4;
      var l4 = r5(s4, o4 += 4);
      r5(s4, o4 += 2);
      var c4 = i5(s4, o4 += 2), u3 = i5(s4, o4 += 4);
      o4 += 4, o4 = u3;
      for (var h3 = 0; h3 < l4; h3++) {
        i5(s4, o4), o4 += 4, o4 += 4, o4 += 4, i5(s4, o4 += 4);
        c4 = i5(s4, o4 += 4);
        var d3 = i5(s4, o4 += 4), A = r5(s4, o4 += 4), g2 = r5(s4, o4 + 2), p3 = r5(s4, o4 + 4);
        o4 += 6;
        var m2 = i5(s4, o4 += 8);
        o4 += 4, o4 += A + g2 + p3, UZIP2._readLocal(s4, m2, a4, c4, d3, t4);
      }
      return a4;
    }, UZIP2._readLocal = function(e5, t4, r5, i5, o4, a4) {
      var s4 = UZIP2.bin.readUshort, f4 = UZIP2.bin.readUint;
      f4(e5, t4), s4(e5, t4 += 4), s4(e5, t4 += 2);
      var l4 = s4(e5, t4 += 2);
      f4(e5, t4 += 2), f4(e5, t4 += 4), t4 += 4;
      var c4 = s4(e5, t4 += 8), u3 = s4(e5, t4 += 2);
      t4 += 2;
      var h3 = UZIP2.bin.readUTF8(e5, t4, c4);
      if (t4 += c4, t4 += u3, a4) r5[h3] = { size: o4, csize: i5 };
      else {
        var d3 = new Uint8Array(e5.buffer, t4);
        if (0 == l4) r5[h3] = new Uint8Array(d3.buffer.slice(t4, t4 + i5));
        else {
          if (8 != l4) throw "unknown compression method: " + l4;
          var A = new Uint8Array(o4);
          UZIP2.inflateRaw(d3, A), r5[h3] = A;
        }
      }
    }, UZIP2.inflateRaw = function(e5, t4) {
      return UZIP2.F.inflate(e5, t4);
    }, UZIP2.inflate = function(e5, t4) {
      return e5[0], e5[1], UZIP2.inflateRaw(new Uint8Array(e5.buffer, e5.byteOffset + 2, e5.length - 6), t4);
    }, UZIP2.deflate = function(e5, t4) {
      null == t4 && (t4 = { level: 6 });
      var r5 = 0, i5 = new Uint8Array(50 + Math.floor(1.1 * e5.length));
      i5[r5] = 120, i5[r5 + 1] = 156, r5 += 2, r5 = UZIP2.F.deflateRaw(e5, i5, r5, t4.level);
      var o4 = UZIP2.adler(e5, 0, e5.length);
      return i5[r5 + 0] = o4 >>> 24 & 255, i5[r5 + 1] = o4 >>> 16 & 255, i5[r5 + 2] = o4 >>> 8 & 255, i5[r5 + 3] = o4 >>> 0 & 255, new Uint8Array(i5.buffer, 0, r5 + 4);
    }, UZIP2.deflateRaw = function(e5, t4) {
      null == t4 && (t4 = { level: 6 });
      var r5 = new Uint8Array(50 + Math.floor(1.1 * e5.length)), i5 = UZIP2.F.deflateRaw(e5, r5, i5, t4.level);
      return new Uint8Array(r5.buffer, 0, i5);
    }, UZIP2.encode = function(e5, t4) {
      null == t4 && (t4 = false);
      var r5 = 0, i5 = UZIP2.bin.writeUint, o4 = UZIP2.bin.writeUshort, a4 = {};
      for (var s4 in e5) {
        var f4 = !UZIP2._noNeed(s4) && !t4, l4 = e5[s4], c4 = UZIP2.crc.crc(l4, 0, l4.length);
        a4[s4] = { cpr: f4, usize: l4.length, crc: c4, file: f4 ? UZIP2.deflateRaw(l4) : l4 };
      }
      for (var s4 in a4) r5 += a4[s4].file.length + 30 + 46 + 2 * UZIP2.bin.sizeUTF8(s4);
      r5 += 22;
      var u3 = new Uint8Array(r5), h3 = 0, d3 = [];
      for (var s4 in a4) {
        var A = a4[s4];
        d3.push(h3), h3 = UZIP2._writeHeader(u3, h3, s4, A, 0);
      }
      var g2 = 0, p3 = h3;
      for (var s4 in a4) {
        A = a4[s4];
        d3.push(h3), h3 = UZIP2._writeHeader(u3, h3, s4, A, 1, d3[g2++]);
      }
      var m2 = h3 - p3;
      return i5(u3, h3, 101010256), h3 += 4, o4(u3, h3 += 4, g2), o4(u3, h3 += 2, g2), i5(u3, h3 += 2, m2), i5(u3, h3 += 4, p3), h3 += 4, h3 += 2, u3.buffer;
    }, UZIP2._noNeed = function(e5) {
      var t4 = e5.split(".").pop().toLowerCase();
      return -1 != "png,jpg,jpeg,zip".indexOf(t4);
    }, UZIP2._writeHeader = function(e5, t4, r5, i5, o4, a4) {
      var s4 = UZIP2.bin.writeUint, f4 = UZIP2.bin.writeUshort, l4 = i5.file;
      return s4(e5, t4, 0 == o4 ? 67324752 : 33639248), t4 += 4, 1 == o4 && (t4 += 2), f4(e5, t4, 20), f4(e5, t4 += 2, 0), f4(e5, t4 += 2, i5.cpr ? 8 : 0), s4(e5, t4 += 2, 0), s4(e5, t4 += 4, i5.crc), s4(e5, t4 += 4, l4.length), s4(e5, t4 += 4, i5.usize), f4(e5, t4 += 4, UZIP2.bin.sizeUTF8(r5)), f4(e5, t4 += 2, 0), t4 += 2, 1 == o4 && (t4 += 2, t4 += 2, s4(e5, t4 += 6, a4), t4 += 4), t4 += UZIP2.bin.writeUTF8(e5, t4, r5), 0 == o4 && (e5.set(l4, t4), t4 += l4.length), t4;
    }, UZIP2.crc = { table: (function() {
      for (var e5 = new Uint32Array(256), t4 = 0; t4 < 256; t4++) {
        for (var r5 = t4, i5 = 0; i5 < 8; i5++) 1 & r5 ? r5 = 3988292384 ^ r5 >>> 1 : r5 >>>= 1;
        e5[t4] = r5;
      }
      return e5;
    })(), update: function(e5, t4, r5, i5) {
      for (var o4 = 0; o4 < i5; o4++) e5 = UZIP2.crc.table[255 & (e5 ^ t4[r5 + o4])] ^ e5 >>> 8;
      return e5;
    }, crc: function(e5, t4, r5) {
      return 4294967295 ^ UZIP2.crc.update(4294967295, e5, t4, r5);
    } }, UZIP2.adler = function(e5, t4, r5) {
      for (var i5 = 1, o4 = 0, a4 = t4, s4 = t4 + r5; a4 < s4; ) {
        for (var f4 = Math.min(a4 + 5552, s4); a4 < f4; ) o4 += i5 += e5[a4++];
        i5 %= 65521, o4 %= 65521;
      }
      return o4 << 16 | i5;
    }, UZIP2.bin = { readUshort: function(e5, t4) {
      return e5[t4] | e5[t4 + 1] << 8;
    }, writeUshort: function(e5, t4, r5) {
      e5[t4] = 255 & r5, e5[t4 + 1] = r5 >> 8 & 255;
    }, readUint: function(e5, t4) {
      return 16777216 * e5[t4 + 3] + (e5[t4 + 2] << 16 | e5[t4 + 1] << 8 | e5[t4]);
    }, writeUint: function(e5, t4, r5) {
      e5[t4] = 255 & r5, e5[t4 + 1] = r5 >> 8 & 255, e5[t4 + 2] = r5 >> 16 & 255, e5[t4 + 3] = r5 >> 24 & 255;
    }, readASCII: function(e5, t4, r5) {
      for (var i5 = "", o4 = 0; o4 < r5; o4++) i5 += String.fromCharCode(e5[t4 + o4]);
      return i5;
    }, writeASCII: function(e5, t4, r5) {
      for (var i5 = 0; i5 < r5.length; i5++) e5[t4 + i5] = r5.charCodeAt(i5);
    }, pad: function(e5) {
      return e5.length < 2 ? "0" + e5 : e5;
    }, readUTF8: function(e5, t4, r5) {
      for (var i5, o4 = "", a4 = 0; a4 < r5; a4++) o4 += "%" + UZIP2.bin.pad(e5[t4 + a4].toString(16));
      try {
        i5 = decodeURIComponent(o4);
      } catch (i6) {
        return UZIP2.bin.readASCII(e5, t4, r5);
      }
      return i5;
    }, writeUTF8: function(e5, t4, r5) {
      for (var i5 = r5.length, o4 = 0, a4 = 0; a4 < i5; a4++) {
        var s4 = r5.charCodeAt(a4);
        if (0 == (4294967168 & s4)) e5[t4 + o4] = s4, o4++;
        else if (0 == (4294965248 & s4)) e5[t4 + o4] = 192 | s4 >> 6, e5[t4 + o4 + 1] = 128 | s4 >> 0 & 63, o4 += 2;
        else if (0 == (4294901760 & s4)) e5[t4 + o4] = 224 | s4 >> 12, e5[t4 + o4 + 1] = 128 | s4 >> 6 & 63, e5[t4 + o4 + 2] = 128 | s4 >> 0 & 63, o4 += 3;
        else {
          if (0 != (4292870144 & s4)) throw "e";
          e5[t4 + o4] = 240 | s4 >> 18, e5[t4 + o4 + 1] = 128 | s4 >> 12 & 63, e5[t4 + o4 + 2] = 128 | s4 >> 6 & 63, e5[t4 + o4 + 3] = 128 | s4 >> 0 & 63, o4 += 4;
        }
      }
      return o4;
    }, sizeUTF8: function(e5) {
      for (var t4 = e5.length, r5 = 0, i5 = 0; i5 < t4; i5++) {
        var o4 = e5.charCodeAt(i5);
        if (0 == (4294967168 & o4)) r5++;
        else if (0 == (4294965248 & o4)) r5 += 2;
        else if (0 == (4294901760 & o4)) r5 += 3;
        else {
          if (0 != (4292870144 & o4)) throw "e";
          r5 += 4;
        }
      }
      return r5;
    } }, UZIP2.F = {}, UZIP2.F.deflateRaw = function(e5, t4, r5, i5) {
      var o4 = [[0, 0, 0, 0, 0], [4, 4, 8, 4, 0], [4, 5, 16, 8, 0], [4, 6, 16, 16, 0], [4, 10, 16, 32, 0], [8, 16, 32, 32, 0], [8, 16, 128, 128, 0], [8, 32, 128, 256, 0], [32, 128, 258, 1024, 1], [32, 258, 258, 4096, 1]][i5], a4 = UZIP2.F.U, s4 = UZIP2.F._goodIndex;
      UZIP2.F._hash;
      var f4 = UZIP2.F._putsE, l4 = 0, c4 = r5 << 3, u3 = 0, h3 = e5.length;
      if (0 == i5) {
        for (; l4 < h3; ) {
          f4(t4, c4, l4 + (_ = Math.min(65535, h3 - l4)) == h3 ? 1 : 0), c4 = UZIP2.F._copyExact(e5, l4, _, t4, c4 + 8), l4 += _;
        }
        return c4 >>> 3;
      }
      var d3 = a4.lits, A = a4.strt, g2 = a4.prev, p3 = 0, m2 = 0, w2 = 0, v3 = 0, b3 = 0, y3 = 0;
      for (h3 > 2 && (A[y3 = UZIP2.F._hash(e5, 0)] = 0), l4 = 0; l4 < h3; l4++) {
        if (b3 = y3, l4 + 1 < h3 - 2) {
          y3 = UZIP2.F._hash(e5, l4 + 1);
          var E = l4 + 1 & 32767;
          g2[E] = A[y3], A[y3] = E;
        }
        if (u3 <= l4) {
          (p3 > 14e3 || m2 > 26697) && h3 - l4 > 100 && (u3 < l4 && (d3[p3] = l4 - u3, p3 += 2, u3 = l4), c4 = UZIP2.F._writeBlock(l4 == h3 - 1 || u3 == h3 ? 1 : 0, d3, p3, v3, e5, w2, l4 - w2, t4, c4), p3 = m2 = v3 = 0, w2 = l4);
          var F = 0;
          l4 < h3 - 2 && (F = UZIP2.F._bestMatch(e5, l4, g2, b3, Math.min(o4[2], h3 - l4), o4[3]));
          var _ = F >>> 16, B = 65535 & F;
          if (0 != F) {
            B = 65535 & F;
            var U = s4(_ = F >>> 16, a4.of0);
            a4.lhst[257 + U]++;
            var C = s4(B, a4.df0);
            a4.dhst[C]++, v3 += a4.exb[U] + a4.dxb[C], d3[p3] = _ << 23 | l4 - u3, d3[p3 + 1] = B << 16 | U << 8 | C, p3 += 2, u3 = l4 + _;
          } else a4.lhst[e5[l4]]++;
          m2++;
        }
      }
      for (w2 == l4 && 0 != e5.length || (u3 < l4 && (d3[p3] = l4 - u3, p3 += 2, u3 = l4), c4 = UZIP2.F._writeBlock(1, d3, p3, v3, e5, w2, l4 - w2, t4, c4), p3 = 0, m2 = 0, p3 = m2 = v3 = 0, w2 = l4); 0 != (7 & c4); ) c4++;
      return c4 >>> 3;
    }, UZIP2.F._bestMatch = function(e5, t4, r5, i5, o4, a4) {
      var s4 = 32767 & t4, f4 = r5[s4], l4 = s4 - f4 + 32768 & 32767;
      if (f4 == s4 || i5 != UZIP2.F._hash(e5, t4 - l4)) return 0;
      for (var c4 = 0, u3 = 0, h3 = Math.min(32767, t4); l4 <= h3 && 0 != --a4 && f4 != s4; ) {
        if (0 == c4 || e5[t4 + c4] == e5[t4 + c4 - l4]) {
          var d3 = UZIP2.F._howLong(e5, t4, l4);
          if (d3 > c4) {
            if (u3 = l4, (c4 = d3) >= o4) break;
            l4 + 2 < d3 && (d3 = l4 + 2);
            for (var A = 0, g2 = 0; g2 < d3 - 2; g2++) {
              var p3 = t4 - l4 + g2 + 32768 & 32767, m2 = p3 - r5[p3] + 32768 & 32767;
              m2 > A && (A = m2, f4 = p3);
            }
          }
        }
        l4 += (s4 = f4) - (f4 = r5[s4]) + 32768 & 32767;
      }
      return c4 << 16 | u3;
    }, UZIP2.F._howLong = function(e5, t4, r5) {
      if (e5[t4] != e5[t4 - r5] || e5[t4 + 1] != e5[t4 + 1 - r5] || e5[t4 + 2] != e5[t4 + 2 - r5]) return 0;
      var i5 = t4, o4 = Math.min(e5.length, t4 + 258);
      for (t4 += 3; t4 < o4 && e5[t4] == e5[t4 - r5]; ) t4++;
      return t4 - i5;
    }, UZIP2.F._hash = function(e5, t4) {
      return (e5[t4] << 8 | e5[t4 + 1]) + (e5[t4 + 2] << 4) & 65535;
    }, UZIP2.saved = 0, UZIP2.F._writeBlock = function(e5, t4, r5, i5, o4, a4, s4, f4, l4) {
      var c4, u3, h3, d3, A, g2, p3, m2, w2, v3 = UZIP2.F.U, b3 = UZIP2.F._putsF, y3 = UZIP2.F._putsE;
      v3.lhst[256]++, u3 = (c4 = UZIP2.F.getTrees())[0], h3 = c4[1], d3 = c4[2], A = c4[3], g2 = c4[4], p3 = c4[5], m2 = c4[6], w2 = c4[7];
      var E = 32 + (0 == (l4 + 3 & 7) ? 0 : 8 - (l4 + 3 & 7)) + (s4 << 3), F = i5 + UZIP2.F.contSize(v3.fltree, v3.lhst) + UZIP2.F.contSize(v3.fdtree, v3.dhst), _ = i5 + UZIP2.F.contSize(v3.ltree, v3.lhst) + UZIP2.F.contSize(v3.dtree, v3.dhst);
      _ += 14 + 3 * p3 + UZIP2.F.contSize(v3.itree, v3.ihst) + (2 * v3.ihst[16] + 3 * v3.ihst[17] + 7 * v3.ihst[18]);
      for (var B = 0; B < 286; B++) v3.lhst[B] = 0;
      for (B = 0; B < 30; B++) v3.dhst[B] = 0;
      for (B = 0; B < 19; B++) v3.ihst[B] = 0;
      var U = E < F && E < _ ? 0 : F < _ ? 1 : 2;
      if (b3(f4, l4, e5), b3(f4, l4 + 1, U), l4 += 3, 0 == U) {
        for (; 0 != (7 & l4); ) l4++;
        l4 = UZIP2.F._copyExact(o4, a4, s4, f4, l4);
      } else {
        var C, I;
        if (1 == U && (C = v3.fltree, I = v3.fdtree), 2 == U) {
          UZIP2.F.makeCodes(v3.ltree, u3), UZIP2.F.revCodes(v3.ltree, u3), UZIP2.F.makeCodes(v3.dtree, h3), UZIP2.F.revCodes(v3.dtree, h3), UZIP2.F.makeCodes(v3.itree, d3), UZIP2.F.revCodes(v3.itree, d3), C = v3.ltree, I = v3.dtree, y3(f4, l4, A - 257), y3(f4, l4 += 5, g2 - 1), y3(f4, l4 += 5, p3 - 4), l4 += 4;
          for (var Q = 0; Q < p3; Q++) y3(f4, l4 + 3 * Q, v3.itree[1 + (v3.ordr[Q] << 1)]);
          l4 += 3 * p3, l4 = UZIP2.F._codeTiny(m2, v3.itree, f4, l4), l4 = UZIP2.F._codeTiny(w2, v3.itree, f4, l4);
        }
        for (var M3 = a4, x3 = 0; x3 < r5; x3 += 2) {
          for (var S2 = t4[x3], R = S2 >>> 23, T = M3 + (8388607 & S2); M3 < T; ) l4 = UZIP2.F._writeLit(o4[M3++], C, f4, l4);
          if (0 != R) {
            var O = t4[x3 + 1], P = O >> 16, H2 = O >> 8 & 255, L = 255 & O;
            y3(f4, l4 = UZIP2.F._writeLit(257 + H2, C, f4, l4), R - v3.of0[H2]), l4 += v3.exb[H2], b3(f4, l4 = UZIP2.F._writeLit(L, I, f4, l4), P - v3.df0[L]), l4 += v3.dxb[L], M3 += R;
          }
        }
        l4 = UZIP2.F._writeLit(256, C, f4, l4);
      }
      return l4;
    }, UZIP2.F._copyExact = function(e5, t4, r5, i5, o4) {
      var a4 = o4 >>> 3;
      return i5[a4] = r5, i5[a4 + 1] = r5 >>> 8, i5[a4 + 2] = 255 - i5[a4], i5[a4 + 3] = 255 - i5[a4 + 1], a4 += 4, i5.set(new Uint8Array(e5.buffer, t4, r5), a4), o4 + (r5 + 4 << 3);
    }, UZIP2.F.getTrees = function() {
      for (var e5 = UZIP2.F.U, t4 = UZIP2.F._hufTree(e5.lhst, e5.ltree, 15), r5 = UZIP2.F._hufTree(e5.dhst, e5.dtree, 15), i5 = [], o4 = UZIP2.F._lenCodes(e5.ltree, i5), a4 = [], s4 = UZIP2.F._lenCodes(e5.dtree, a4), f4 = 0; f4 < i5.length; f4 += 2) e5.ihst[i5[f4]]++;
      for (f4 = 0; f4 < a4.length; f4 += 2) e5.ihst[a4[f4]]++;
      for (var l4 = UZIP2.F._hufTree(e5.ihst, e5.itree, 7), c4 = 19; c4 > 4 && 0 == e5.itree[1 + (e5.ordr[c4 - 1] << 1)]; ) c4--;
      return [t4, r5, l4, o4, s4, c4, i5, a4];
    }, UZIP2.F.getSecond = function(e5) {
      for (var t4 = [], r5 = 0; r5 < e5.length; r5 += 2) t4.push(e5[r5 + 1]);
      return t4;
    }, UZIP2.F.nonZero = function(e5) {
      for (var t4 = "", r5 = 0; r5 < e5.length; r5 += 2) 0 != e5[r5 + 1] && (t4 += (r5 >> 1) + ",");
      return t4;
    }, UZIP2.F.contSize = function(e5, t4) {
      for (var r5 = 0, i5 = 0; i5 < t4.length; i5++) r5 += t4[i5] * e5[1 + (i5 << 1)];
      return r5;
    }, UZIP2.F._codeTiny = function(e5, t4, r5, i5) {
      for (var o4 = 0; o4 < e5.length; o4 += 2) {
        var a4 = e5[o4], s4 = e5[o4 + 1];
        i5 = UZIP2.F._writeLit(a4, t4, r5, i5);
        var f4 = 16 == a4 ? 2 : 17 == a4 ? 3 : 7;
        a4 > 15 && (UZIP2.F._putsE(r5, i5, s4, f4), i5 += f4);
      }
      return i5;
    }, UZIP2.F._lenCodes = function(e5, t4) {
      for (var r5 = e5.length; 2 != r5 && 0 == e5[r5 - 1]; ) r5 -= 2;
      for (var i5 = 0; i5 < r5; i5 += 2) {
        var o4 = e5[i5 + 1], a4 = i5 + 3 < r5 ? e5[i5 + 3] : -1, s4 = i5 + 5 < r5 ? e5[i5 + 5] : -1, f4 = 0 == i5 ? -1 : e5[i5 - 1];
        if (0 == o4 && a4 == o4 && s4 == o4) {
          for (var l4 = i5 + 5; l4 + 2 < r5 && e5[l4 + 2] == o4; ) l4 += 2;
          (c4 = Math.min(l4 + 1 - i5 >>> 1, 138)) < 11 ? t4.push(17, c4 - 3) : t4.push(18, c4 - 11), i5 += 2 * c4 - 2;
        } else if (o4 == f4 && a4 == o4 && s4 == o4) {
          for (l4 = i5 + 5; l4 + 2 < r5 && e5[l4 + 2] == o4; ) l4 += 2;
          var c4 = Math.min(l4 + 1 - i5 >>> 1, 6);
          t4.push(16, c4 - 3), i5 += 2 * c4 - 2;
        } else t4.push(o4, 0);
      }
      return r5 >>> 1;
    }, UZIP2.F._hufTree = function(e5, t4, r5) {
      var i5 = [], o4 = e5.length, a4 = t4.length, s4 = 0;
      for (s4 = 0; s4 < a4; s4 += 2) t4[s4] = 0, t4[s4 + 1] = 0;
      for (s4 = 0; s4 < o4; s4++) 0 != e5[s4] && i5.push({ lit: s4, f: e5[s4] });
      var f4 = i5.length, l4 = i5.slice(0);
      if (0 == f4) return 0;
      if (1 == f4) {
        var c4 = i5[0].lit;
        l4 = 0 == c4 ? 1 : 0;
        return t4[1 + (c4 << 1)] = 1, t4[1 + (l4 << 1)] = 1, 1;
      }
      i5.sort((function(e6, t5) {
        return e6.f - t5.f;
      }));
      var u3 = i5[0], h3 = i5[1], d3 = 0, A = 1, g2 = 2;
      for (i5[0] = { lit: -1, f: u3.f + h3.f, l: u3, r: h3, d: 0 }; A != f4 - 1; ) u3 = d3 != A && (g2 == f4 || i5[d3].f < i5[g2].f) ? i5[d3++] : i5[g2++], h3 = d3 != A && (g2 == f4 || i5[d3].f < i5[g2].f) ? i5[d3++] : i5[g2++], i5[A++] = { lit: -1, f: u3.f + h3.f, l: u3, r: h3 };
      var p3 = UZIP2.F.setDepth(i5[A - 1], 0);
      for (p3 > r5 && (UZIP2.F.restrictDepth(l4, r5, p3), p3 = r5), s4 = 0; s4 < f4; s4++) t4[1 + (l4[s4].lit << 1)] = l4[s4].d;
      return p3;
    }, UZIP2.F.setDepth = function(e5, t4) {
      return -1 != e5.lit ? (e5.d = t4, t4) : Math.max(UZIP2.F.setDepth(e5.l, t4 + 1), UZIP2.F.setDepth(e5.r, t4 + 1));
    }, UZIP2.F.restrictDepth = function(e5, t4, r5) {
      var i5 = 0, o4 = 1 << r5 - t4, a4 = 0;
      for (e5.sort((function(e6, t5) {
        return t5.d == e6.d ? e6.f - t5.f : t5.d - e6.d;
      })), i5 = 0; i5 < e5.length && e5[i5].d > t4; i5++) {
        var s4 = e5[i5].d;
        e5[i5].d = t4, a4 += o4 - (1 << r5 - s4);
      }
      for (a4 >>>= r5 - t4; a4 > 0; ) {
        (s4 = e5[i5].d) < t4 ? (e5[i5].d++, a4 -= 1 << t4 - s4 - 1) : i5++;
      }
      for (; i5 >= 0; i5--) e5[i5].d == t4 && a4 < 0 && (e5[i5].d--, a4++);
      0 != a4 && console.log("debt left");
    }, UZIP2.F._goodIndex = function(e5, t4) {
      var r5 = 0;
      return t4[16 | r5] <= e5 && (r5 |= 16), t4[8 | r5] <= e5 && (r5 |= 8), t4[4 | r5] <= e5 && (r5 |= 4), t4[2 | r5] <= e5 && (r5 |= 2), t4[1 | r5] <= e5 && (r5 |= 1), r5;
    }, UZIP2.F._writeLit = function(e5, t4, r5, i5) {
      return UZIP2.F._putsF(r5, i5, t4[e5 << 1]), i5 + t4[1 + (e5 << 1)];
    }, UZIP2.F.inflate = function(e5, t4) {
      var r5 = Uint8Array;
      if (3 == e5[0] && 0 == e5[1]) return t4 || new r5(0);
      var i5 = UZIP2.F, o4 = i5._bitsF, a4 = i5._bitsE, s4 = i5._decodeTiny, f4 = i5.makeCodes, l4 = i5.codes2map, c4 = i5._get17, u3 = i5.U, h3 = null == t4;
      h3 && (t4 = new r5(e5.length >>> 2 << 3));
      for (var d3, A, g2 = 0, p3 = 0, m2 = 0, w2 = 0, v3 = 0, b3 = 0, y3 = 0, E = 0, F = 0; 0 == g2; ) if (g2 = o4(e5, F, 1), p3 = o4(e5, F + 1, 2), F += 3, 0 != p3) {
        if (h3 && (t4 = UZIP2.F._check(t4, E + (1 << 17))), 1 == p3 && (d3 = u3.flmap, A = u3.fdmap, b3 = 511, y3 = 31), 2 == p3) {
          m2 = a4(e5, F, 5) + 257, w2 = a4(e5, F + 5, 5) + 1, v3 = a4(e5, F + 10, 4) + 4, F += 14;
          for (var _ = 0; _ < 38; _ += 2) u3.itree[_] = 0, u3.itree[_ + 1] = 0;
          var B = 1;
          for (_ = 0; _ < v3; _++) {
            var U = a4(e5, F + 3 * _, 3);
            u3.itree[1 + (u3.ordr[_] << 1)] = U, U > B && (B = U);
          }
          F += 3 * v3, f4(u3.itree, B), l4(u3.itree, B, u3.imap), d3 = u3.lmap, A = u3.dmap, F = s4(u3.imap, (1 << B) - 1, m2 + w2, e5, F, u3.ttree);
          var C = i5._copyOut(u3.ttree, 0, m2, u3.ltree);
          b3 = (1 << C) - 1;
          var I = i5._copyOut(u3.ttree, m2, w2, u3.dtree);
          y3 = (1 << I) - 1, f4(u3.ltree, C), l4(u3.ltree, C, d3), f4(u3.dtree, I), l4(u3.dtree, I, A);
        }
        for (; ; ) {
          var Q = d3[c4(e5, F) & b3];
          F += 15 & Q;
          var M3 = Q >>> 4;
          if (M3 >>> 8 == 0) t4[E++] = M3;
          else {
            if (256 == M3) break;
            var x3 = E + M3 - 254;
            if (M3 > 264) {
              var S2 = u3.ldef[M3 - 257];
              x3 = E + (S2 >>> 3) + a4(e5, F, 7 & S2), F += 7 & S2;
            }
            var R = A[c4(e5, F) & y3];
            F += 15 & R;
            var T = R >>> 4, O = u3.ddef[T], P = (O >>> 4) + o4(e5, F, 15 & O);
            for (F += 15 & O, h3 && (t4 = UZIP2.F._check(t4, E + (1 << 17))); E < x3; ) t4[E] = t4[E++ - P], t4[E] = t4[E++ - P], t4[E] = t4[E++ - P], t4[E] = t4[E++ - P];
            E = x3;
          }
        }
      } else {
        0 != (7 & F) && (F += 8 - (7 & F));
        var H2 = 4 + (F >>> 3), L = e5[H2 - 4] | e5[H2 - 3] << 8;
        h3 && (t4 = UZIP2.F._check(t4, E + L)), t4.set(new r5(e5.buffer, e5.byteOffset + H2, L), E), F = H2 + L << 3, E += L;
      }
      return t4.length == E ? t4 : t4.slice(0, E);
    }, UZIP2.F._check = function(e5, t4) {
      var r5 = e5.length;
      if (t4 <= r5) return e5;
      var i5 = new Uint8Array(Math.max(r5 << 1, t4));
      return i5.set(e5, 0), i5;
    }, UZIP2.F._decodeTiny = function(e5, t4, r5, i5, o4, a4) {
      for (var s4 = UZIP2.F._bitsE, f4 = UZIP2.F._get17, l4 = 0; l4 < r5; ) {
        var c4 = e5[f4(i5, o4) & t4];
        o4 += 15 & c4;
        var u3 = c4 >>> 4;
        if (u3 <= 15) a4[l4] = u3, l4++;
        else {
          var h3 = 0, d3 = 0;
          16 == u3 ? (d3 = 3 + s4(i5, o4, 2), o4 += 2, h3 = a4[l4 - 1]) : 17 == u3 ? (d3 = 3 + s4(i5, o4, 3), o4 += 3) : 18 == u3 && (d3 = 11 + s4(i5, o4, 7), o4 += 7);
          for (var A = l4 + d3; l4 < A; ) a4[l4] = h3, l4++;
        }
      }
      return o4;
    }, UZIP2.F._copyOut = function(e5, t4, r5, i5) {
      for (var o4 = 0, a4 = 0, s4 = i5.length >>> 1; a4 < r5; ) {
        var f4 = e5[a4 + t4];
        i5[a4 << 1] = 0, i5[1 + (a4 << 1)] = f4, f4 > o4 && (o4 = f4), a4++;
      }
      for (; a4 < s4; ) i5[a4 << 1] = 0, i5[1 + (a4 << 1)] = 0, a4++;
      return o4;
    }, UZIP2.F.makeCodes = function(e5, t4) {
      for (var r5, i5, o4, a4, s4 = UZIP2.F.U, f4 = e5.length, l4 = s4.bl_count, c4 = 0; c4 <= t4; c4++) l4[c4] = 0;
      for (c4 = 1; c4 < f4; c4 += 2) l4[e5[c4]]++;
      var u3 = s4.next_code;
      for (r5 = 0, l4[0] = 0, i5 = 1; i5 <= t4; i5++) r5 = r5 + l4[i5 - 1] << 1, u3[i5] = r5;
      for (o4 = 0; o4 < f4; o4 += 2) 0 != (a4 = e5[o4 + 1]) && (e5[o4] = u3[a4], u3[a4]++);
    }, UZIP2.F.codes2map = function(e5, t4, r5) {
      for (var i5 = e5.length, o4 = UZIP2.F.U.rev15, a4 = 0; a4 < i5; a4 += 2) if (0 != e5[a4 + 1]) for (var s4 = a4 >> 1, f4 = e5[a4 + 1], l4 = s4 << 4 | f4, c4 = t4 - f4, u3 = e5[a4] << c4, h3 = u3 + (1 << c4); u3 != h3; ) {
        r5[o4[u3] >>> 15 - t4] = l4, u3++;
      }
    }, UZIP2.F.revCodes = function(e5, t4) {
      for (var r5 = UZIP2.F.U.rev15, i5 = 15 - t4, o4 = 0; o4 < e5.length; o4 += 2) {
        var a4 = e5[o4] << t4 - e5[o4 + 1];
        e5[o4] = r5[a4] >>> i5;
      }
    }, UZIP2.F._putsE = function(e5, t4, r5) {
      r5 <<= 7 & t4;
      var i5 = t4 >>> 3;
      e5[i5] |= r5, e5[i5 + 1] |= r5 >>> 8;
    }, UZIP2.F._putsF = function(e5, t4, r5) {
      r5 <<= 7 & t4;
      var i5 = t4 >>> 3;
      e5[i5] |= r5, e5[i5 + 1] |= r5 >>> 8, e5[i5 + 2] |= r5 >>> 16;
    }, UZIP2.F._bitsE = function(e5, t4, r5) {
      return (e5[t4 >>> 3] | e5[1 + (t4 >>> 3)] << 8) >>> (7 & t4) & (1 << r5) - 1;
    }, UZIP2.F._bitsF = function(e5, t4, r5) {
      return (e5[t4 >>> 3] | e5[1 + (t4 >>> 3)] << 8 | e5[2 + (t4 >>> 3)] << 16) >>> (7 & t4) & (1 << r5) - 1;
    }, UZIP2.F._get17 = function(e5, t4) {
      return (e5[t4 >>> 3] | e5[1 + (t4 >>> 3)] << 8 | e5[2 + (t4 >>> 3)] << 16) >>> (7 & t4);
    }, UZIP2.F._get25 = function(e5, t4) {
      return (e5[t4 >>> 3] | e5[1 + (t4 >>> 3)] << 8 | e5[2 + (t4 >>> 3)] << 16 | e5[3 + (t4 >>> 3)] << 24) >>> (7 & t4);
    }, UZIP2.F.U = (r4 = Uint16Array, i4 = Uint32Array, { next_code: new r4(16), bl_count: new r4(16), ordr: [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], of0: [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258, 999, 999, 999], exb: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0, 0, 0, 0], ldef: new r4(32), df0: [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577, 65535, 65535], dxb: [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 0, 0], ddef: new i4(32), flmap: new r4(512), fltree: [], fdmap: new r4(32), fdtree: [], lmap: new r4(32768), ltree: [], ttree: [], dmap: new r4(32768), dtree: [], imap: new r4(512), itree: [], rev15: new r4(32768), lhst: new i4(286), dhst: new i4(30), ihst: new i4(19), lits: new i4(15e3), strt: new r4(65536), prev: new r4(32768) }), (function() {
      for (var e5 = UZIP2.F.U, t4 = 0; t4 < 32768; t4++) {
        var r5 = t4;
        r5 = (4278255360 & (r5 = (4042322160 & (r5 = (3435973836 & (r5 = (2863311530 & r5) >>> 1 | (1431655765 & r5) << 1)) >>> 2 | (858993459 & r5) << 2)) >>> 4 | (252645135 & r5) << 4)) >>> 8 | (16711935 & r5) << 8, e5.rev15[t4] = (r5 >>> 16 | r5 << 16) >>> 17;
      }
      function pushV(e6, t5, r6) {
        for (; 0 != t5--; ) e6.push(0, r6);
      }
      for (t4 = 0; t4 < 32; t4++) e5.ldef[t4] = e5.of0[t4] << 3 | e5.exb[t4], e5.ddef[t4] = e5.df0[t4] << 4 | e5.dxb[t4];
      pushV(e5.fltree, 144, 8), pushV(e5.fltree, 112, 9), pushV(e5.fltree, 24, 7), pushV(e5.fltree, 8, 8), UZIP2.F.makeCodes(e5.fltree, 9), UZIP2.F.codes2map(e5.fltree, 9, e5.flmap), UZIP2.F.revCodes(e5.fltree, 9), pushV(e5.fdtree, 32, 5), UZIP2.F.makeCodes(e5.fdtree, 5), UZIP2.F.codes2map(e5.fdtree, 5, e5.fdmap), UZIP2.F.revCodes(e5.fdtree, 5), pushV(e5.itree, 19, 0), pushV(e5.ltree, 286, 0), pushV(e5.dtree, 30, 0), pushV(e5.ttree, 320, 0);
    })();
  })();
  var UZIP = _mergeNamespaces({ __proto__: null, default: e }, [e]);
  var UPNG = (function() {
    var e4 = { nextZero(e5, t5) {
      for (; 0 != e5[t5]; ) t5++;
      return t5;
    }, readUshort: (e5, t5) => e5[t5] << 8 | e5[t5 + 1], writeUshort(e5, t5, r4) {
      e5[t5] = r4 >> 8 & 255, e5[t5 + 1] = 255 & r4;
    }, readUint: (e5, t5) => 16777216 * e5[t5] + (e5[t5 + 1] << 16 | e5[t5 + 2] << 8 | e5[t5 + 3]), writeUint(e5, t5, r4) {
      e5[t5] = r4 >> 24 & 255, e5[t5 + 1] = r4 >> 16 & 255, e5[t5 + 2] = r4 >> 8 & 255, e5[t5 + 3] = 255 & r4;
    }, readASCII(e5, t5, r4) {
      let i4 = "";
      for (let o4 = 0; o4 < r4; o4++) i4 += String.fromCharCode(e5[t5 + o4]);
      return i4;
    }, writeASCII(e5, t5, r4) {
      for (let i4 = 0; i4 < r4.length; i4++) e5[t5 + i4] = r4.charCodeAt(i4);
    }, readBytes(e5, t5, r4) {
      const i4 = [];
      for (let o4 = 0; o4 < r4; o4++) i4.push(e5[t5 + o4]);
      return i4;
    }, pad: (e5) => e5.length < 2 ? `0${e5}` : e5, readUTF8(t5, r4, i4) {
      let o4, a4 = "";
      for (let o5 = 0; o5 < i4; o5++) a4 += `%${e4.pad(t5[r4 + o5].toString(16))}`;
      try {
        o4 = decodeURIComponent(a4);
      } catch (o5) {
        return e4.readASCII(t5, r4, i4);
      }
      return o4;
    } };
    function decodeImage(t5, r4, i4, o4) {
      const a4 = r4 * i4, s4 = _getBPP(o4), f4 = Math.ceil(r4 * s4 / 8), l4 = new Uint8Array(4 * a4), c4 = new Uint32Array(l4.buffer), { ctype: u3 } = o4, { depth: h3 } = o4, d3 = e4.readUshort;
      if (6 == u3) {
        const e5 = a4 << 2;
        if (8 == h3) for (var A = 0; A < e5; A += 4) l4[A] = t5[A], l4[A + 1] = t5[A + 1], l4[A + 2] = t5[A + 2], l4[A + 3] = t5[A + 3];
        if (16 == h3) for (A = 0; A < e5; A++) l4[A] = t5[A << 1];
      } else if (2 == u3) {
        const e5 = o4.tabs.tRNS;
        if (null == e5) {
          if (8 == h3) for (A = 0; A < a4; A++) {
            var g2 = 3 * A;
            c4[A] = 255 << 24 | t5[g2 + 2] << 16 | t5[g2 + 1] << 8 | t5[g2];
          }
          if (16 == h3) for (A = 0; A < a4; A++) {
            g2 = 6 * A;
            c4[A] = 255 << 24 | t5[g2 + 4] << 16 | t5[g2 + 2] << 8 | t5[g2];
          }
        } else {
          var p3 = e5[0];
          const r5 = e5[1], i5 = e5[2];
          if (8 == h3) for (A = 0; A < a4; A++) {
            var m2 = A << 2;
            g2 = 3 * A;
            c4[A] = 255 << 24 | t5[g2 + 2] << 16 | t5[g2 + 1] << 8 | t5[g2], t5[g2] == p3 && t5[g2 + 1] == r5 && t5[g2 + 2] == i5 && (l4[m2 + 3] = 0);
          }
          if (16 == h3) for (A = 0; A < a4; A++) {
            m2 = A << 2, g2 = 6 * A;
            c4[A] = 255 << 24 | t5[g2 + 4] << 16 | t5[g2 + 2] << 8 | t5[g2], d3(t5, g2) == p3 && d3(t5, g2 + 2) == r5 && d3(t5, g2 + 4) == i5 && (l4[m2 + 3] = 0);
          }
        }
      } else if (3 == u3) {
        const e5 = o4.tabs.PLTE, s5 = o4.tabs.tRNS, c5 = s5 ? s5.length : 0;
        if (1 == h3) for (var w2 = 0; w2 < i4; w2++) {
          var v3 = w2 * f4, b3 = w2 * r4;
          for (A = 0; A < r4; A++) {
            m2 = b3 + A << 2;
            var y3 = 3 * (E = t5[v3 + (A >> 3)] >> 7 - ((7 & A) << 0) & 1);
            l4[m2] = e5[y3], l4[m2 + 1] = e5[y3 + 1], l4[m2 + 2] = e5[y3 + 2], l4[m2 + 3] = E < c5 ? s5[E] : 255;
          }
        }
        if (2 == h3) for (w2 = 0; w2 < i4; w2++) for (v3 = w2 * f4, b3 = w2 * r4, A = 0; A < r4; A++) {
          m2 = b3 + A << 2, y3 = 3 * (E = t5[v3 + (A >> 2)] >> 6 - ((3 & A) << 1) & 3);
          l4[m2] = e5[y3], l4[m2 + 1] = e5[y3 + 1], l4[m2 + 2] = e5[y3 + 2], l4[m2 + 3] = E < c5 ? s5[E] : 255;
        }
        if (4 == h3) for (w2 = 0; w2 < i4; w2++) for (v3 = w2 * f4, b3 = w2 * r4, A = 0; A < r4; A++) {
          m2 = b3 + A << 2, y3 = 3 * (E = t5[v3 + (A >> 1)] >> 4 - ((1 & A) << 2) & 15);
          l4[m2] = e5[y3], l4[m2 + 1] = e5[y3 + 1], l4[m2 + 2] = e5[y3 + 2], l4[m2 + 3] = E < c5 ? s5[E] : 255;
        }
        if (8 == h3) for (A = 0; A < a4; A++) {
          var E;
          m2 = A << 2, y3 = 3 * (E = t5[A]);
          l4[m2] = e5[y3], l4[m2 + 1] = e5[y3 + 1], l4[m2 + 2] = e5[y3 + 2], l4[m2 + 3] = E < c5 ? s5[E] : 255;
        }
      } else if (4 == u3) {
        if (8 == h3) for (A = 0; A < a4; A++) {
          m2 = A << 2;
          var F = t5[_ = A << 1];
          l4[m2] = F, l4[m2 + 1] = F, l4[m2 + 2] = F, l4[m2 + 3] = t5[_ + 1];
        }
        if (16 == h3) for (A = 0; A < a4; A++) {
          var _;
          m2 = A << 2, F = t5[_ = A << 2];
          l4[m2] = F, l4[m2 + 1] = F, l4[m2 + 2] = F, l4[m2 + 3] = t5[_ + 2];
        }
      } else if (0 == u3) for (p3 = o4.tabs.tRNS ? o4.tabs.tRNS : -1, w2 = 0; w2 < i4; w2++) {
        const e5 = w2 * f4, i5 = w2 * r4;
        if (1 == h3) for (var B = 0; B < r4; B++) {
          var U = (F = 255 * (t5[e5 + (B >>> 3)] >>> 7 - (7 & B) & 1)) == 255 * p3 ? 0 : 255;
          c4[i5 + B] = U << 24 | F << 16 | F << 8 | F;
        }
        else if (2 == h3) for (B = 0; B < r4; B++) {
          U = (F = 85 * (t5[e5 + (B >>> 2)] >>> 6 - ((3 & B) << 1) & 3)) == 85 * p3 ? 0 : 255;
          c4[i5 + B] = U << 24 | F << 16 | F << 8 | F;
        }
        else if (4 == h3) for (B = 0; B < r4; B++) {
          U = (F = 17 * (t5[e5 + (B >>> 1)] >>> 4 - ((1 & B) << 2) & 15)) == 17 * p3 ? 0 : 255;
          c4[i5 + B] = U << 24 | F << 16 | F << 8 | F;
        }
        else if (8 == h3) for (B = 0; B < r4; B++) {
          U = (F = t5[e5 + B]) == p3 ? 0 : 255;
          c4[i5 + B] = U << 24 | F << 16 | F << 8 | F;
        }
        else if (16 == h3) for (B = 0; B < r4; B++) {
          F = t5[e5 + (B << 1)], U = d3(t5, e5 + (B << 1)) == p3 ? 0 : 255;
          c4[i5 + B] = U << 24 | F << 16 | F << 8 | F;
        }
      }
      return l4;
    }
    function _decompress(e5, r4, i4, o4) {
      const a4 = _getBPP(e5), s4 = Math.ceil(i4 * a4 / 8), f4 = new Uint8Array((s4 + 1 + e5.interlace) * o4);
      return r4 = e5.tabs.CgBI ? t4(r4, f4) : _inflate(r4, f4), 0 == e5.interlace ? r4 = _filterZero(r4, e5, 0, i4, o4) : 1 == e5.interlace && (r4 = (function _readInterlace(e6, t5) {
        const r5 = t5.width, i5 = t5.height, o5 = _getBPP(t5), a5 = o5 >> 3, s5 = Math.ceil(r5 * o5 / 8), f5 = new Uint8Array(i5 * s5);
        let l4 = 0;
        const c4 = [0, 0, 4, 0, 2, 0, 1], u3 = [0, 4, 0, 2, 0, 1, 0], h3 = [8, 8, 8, 4, 4, 2, 2], d3 = [8, 8, 4, 4, 2, 2, 1];
        let A = 0;
        for (; A < 7; ) {
          const p3 = h3[A], m2 = d3[A];
          let w2 = 0, v3 = 0, b3 = c4[A];
          for (; b3 < i5; ) b3 += p3, v3++;
          let y3 = u3[A];
          for (; y3 < r5; ) y3 += m2, w2++;
          const E = Math.ceil(w2 * o5 / 8);
          _filterZero(e6, t5, l4, w2, v3);
          let F = 0, _ = c4[A];
          for (; _ < i5; ) {
            let t6 = u3[A], i6 = l4 + F * E << 3;
            for (; t6 < r5; ) {
              var g2;
              if (1 == o5) g2 = (g2 = e6[i6 >> 3]) >> 7 - (7 & i6) & 1, f5[_ * s5 + (t6 >> 3)] |= g2 << 7 - ((7 & t6) << 0);
              if (2 == o5) g2 = (g2 = e6[i6 >> 3]) >> 6 - (7 & i6) & 3, f5[_ * s5 + (t6 >> 2)] |= g2 << 6 - ((3 & t6) << 1);
              if (4 == o5) g2 = (g2 = e6[i6 >> 3]) >> 4 - (7 & i6) & 15, f5[_ * s5 + (t6 >> 1)] |= g2 << 4 - ((1 & t6) << 2);
              if (o5 >= 8) {
                const r6 = _ * s5 + t6 * a5;
                for (let t7 = 0; t7 < a5; t7++) f5[r6 + t7] = e6[(i6 >> 3) + t7];
              }
              i6 += o5, t6 += m2;
            }
            F++, _ += p3;
          }
          w2 * v3 != 0 && (l4 += v3 * (1 + E)), A += 1;
        }
        return f5;
      })(r4, e5)), r4;
    }
    function _inflate(e5, r4) {
      return t4(new Uint8Array(e5.buffer, 2, e5.length - 6), r4);
    }
    var t4 = (function() {
      const e5 = { H: {} };
      return e5.H.N = function(t5, r4) {
        const i4 = Uint8Array;
        let o4, a4, s4 = 0, f4 = 0, l4 = 0, c4 = 0, u3 = 0, h3 = 0, d3 = 0, A = 0, g2 = 0;
        if (3 == t5[0] && 0 == t5[1]) return r4 || new i4(0);
        const p3 = e5.H, m2 = p3.b, w2 = p3.e, v3 = p3.R, b3 = p3.n, y3 = p3.A, E = p3.Z, F = p3.m, _ = null == r4;
        for (_ && (r4 = new i4(t5.length >>> 2 << 5)); 0 == s4; ) if (s4 = m2(t5, g2, 1), f4 = m2(t5, g2 + 1, 2), g2 += 3, 0 != f4) {
          if (_ && (r4 = e5.H.W(r4, A + (1 << 17))), 1 == f4 && (o4 = F.J, a4 = F.h, h3 = 511, d3 = 31), 2 == f4) {
            l4 = w2(t5, g2, 5) + 257, c4 = w2(t5, g2 + 5, 5) + 1, u3 = w2(t5, g2 + 10, 4) + 4, g2 += 14;
            let e6 = 1;
            for (var B = 0; B < 38; B += 2) F.Q[B] = 0, F.Q[B + 1] = 0;
            for (B = 0; B < u3; B++) {
              const r6 = w2(t5, g2 + 3 * B, 3);
              F.Q[1 + (F.X[B] << 1)] = r6, r6 > e6 && (e6 = r6);
            }
            g2 += 3 * u3, b3(F.Q, e6), y3(F.Q, e6, F.u), o4 = F.w, a4 = F.d, g2 = v3(F.u, (1 << e6) - 1, l4 + c4, t5, g2, F.v);
            const r5 = p3.V(F.v, 0, l4, F.C);
            h3 = (1 << r5) - 1;
            const i5 = p3.V(F.v, l4, c4, F.D);
            d3 = (1 << i5) - 1, b3(F.C, r5), y3(F.C, r5, o4), b3(F.D, i5), y3(F.D, i5, a4);
          }
          for (; ; ) {
            const e6 = o4[E(t5, g2) & h3];
            g2 += 15 & e6;
            const i5 = e6 >>> 4;
            if (i5 >>> 8 == 0) r4[A++] = i5;
            else {
              if (256 == i5) break;
              {
                let e7 = A + i5 - 254;
                if (i5 > 264) {
                  const r5 = F.q[i5 - 257];
                  e7 = A + (r5 >>> 3) + w2(t5, g2, 7 & r5), g2 += 7 & r5;
                }
                const o5 = a4[E(t5, g2) & d3];
                g2 += 15 & o5;
                const s5 = o5 >>> 4, f5 = F.c[s5], l5 = (f5 >>> 4) + m2(t5, g2, 15 & f5);
                for (g2 += 15 & f5; A < e7; ) r4[A] = r4[A++ - l5], r4[A] = r4[A++ - l5], r4[A] = r4[A++ - l5], r4[A] = r4[A++ - l5];
                A = e7;
              }
            }
          }
        } else {
          0 != (7 & g2) && (g2 += 8 - (7 & g2));
          const o5 = 4 + (g2 >>> 3), a5 = t5[o5 - 4] | t5[o5 - 3] << 8;
          _ && (r4 = e5.H.W(r4, A + a5)), r4.set(new i4(t5.buffer, t5.byteOffset + o5, a5), A), g2 = o5 + a5 << 3, A += a5;
        }
        return r4.length == A ? r4 : r4.slice(0, A);
      }, e5.H.W = function(e6, t5) {
        const r4 = e6.length;
        if (t5 <= r4) return e6;
        const i4 = new Uint8Array(r4 << 1);
        return i4.set(e6, 0), i4;
      }, e5.H.R = function(t5, r4, i4, o4, a4, s4) {
        const f4 = e5.H.e, l4 = e5.H.Z;
        let c4 = 0;
        for (; c4 < i4; ) {
          const e6 = t5[l4(o4, a4) & r4];
          a4 += 15 & e6;
          const i5 = e6 >>> 4;
          if (i5 <= 15) s4[c4] = i5, c4++;
          else {
            let e7 = 0, t6 = 0;
            16 == i5 ? (t6 = 3 + f4(o4, a4, 2), a4 += 2, e7 = s4[c4 - 1]) : 17 == i5 ? (t6 = 3 + f4(o4, a4, 3), a4 += 3) : 18 == i5 && (t6 = 11 + f4(o4, a4, 7), a4 += 7);
            const r5 = c4 + t6;
            for (; c4 < r5; ) s4[c4] = e7, c4++;
          }
        }
        return a4;
      }, e5.H.V = function(e6, t5, r4, i4) {
        let o4 = 0, a4 = 0;
        const s4 = i4.length >>> 1;
        for (; a4 < r4; ) {
          const r5 = e6[a4 + t5];
          i4[a4 << 1] = 0, i4[1 + (a4 << 1)] = r5, r5 > o4 && (o4 = r5), a4++;
        }
        for (; a4 < s4; ) i4[a4 << 1] = 0, i4[1 + (a4 << 1)] = 0, a4++;
        return o4;
      }, e5.H.n = function(t5, r4) {
        const i4 = e5.H.m, o4 = t5.length;
        let a4, s4, f4;
        let l4;
        const c4 = i4.j;
        for (var u3 = 0; u3 <= r4; u3++) c4[u3] = 0;
        for (u3 = 1; u3 < o4; u3 += 2) c4[t5[u3]]++;
        const h3 = i4.K;
        for (a4 = 0, c4[0] = 0, s4 = 1; s4 <= r4; s4++) a4 = a4 + c4[s4 - 1] << 1, h3[s4] = a4;
        for (f4 = 0; f4 < o4; f4 += 2) l4 = t5[f4 + 1], 0 != l4 && (t5[f4] = h3[l4], h3[l4]++);
      }, e5.H.A = function(t5, r4, i4) {
        const o4 = t5.length, a4 = e5.H.m.r;
        for (let e6 = 0; e6 < o4; e6 += 2) if (0 != t5[e6 + 1]) {
          const o5 = e6 >> 1, s4 = t5[e6 + 1], f4 = o5 << 4 | s4, l4 = r4 - s4;
          let c4 = t5[e6] << l4;
          const u3 = c4 + (1 << l4);
          for (; c4 != u3; ) {
            i4[a4[c4] >>> 15 - r4] = f4, c4++;
          }
        }
      }, e5.H.l = function(t5, r4) {
        const i4 = e5.H.m.r, o4 = 15 - r4;
        for (let e6 = 0; e6 < t5.length; e6 += 2) {
          const a4 = t5[e6] << r4 - t5[e6 + 1];
          t5[e6] = i4[a4] >>> o4;
        }
      }, e5.H.M = function(e6, t5, r4) {
        r4 <<= 7 & t5;
        const i4 = t5 >>> 3;
        e6[i4] |= r4, e6[i4 + 1] |= r4 >>> 8;
      }, e5.H.I = function(e6, t5, r4) {
        r4 <<= 7 & t5;
        const i4 = t5 >>> 3;
        e6[i4] |= r4, e6[i4 + 1] |= r4 >>> 8, e6[i4 + 2] |= r4 >>> 16;
      }, e5.H.e = function(e6, t5, r4) {
        return (e6[t5 >>> 3] | e6[1 + (t5 >>> 3)] << 8) >>> (7 & t5) & (1 << r4) - 1;
      }, e5.H.b = function(e6, t5, r4) {
        return (e6[t5 >>> 3] | e6[1 + (t5 >>> 3)] << 8 | e6[2 + (t5 >>> 3)] << 16) >>> (7 & t5) & (1 << r4) - 1;
      }, e5.H.Z = function(e6, t5) {
        return (e6[t5 >>> 3] | e6[1 + (t5 >>> 3)] << 8 | e6[2 + (t5 >>> 3)] << 16) >>> (7 & t5);
      }, e5.H.i = function(e6, t5) {
        return (e6[t5 >>> 3] | e6[1 + (t5 >>> 3)] << 8 | e6[2 + (t5 >>> 3)] << 16 | e6[3 + (t5 >>> 3)] << 24) >>> (7 & t5);
      }, e5.H.m = (function() {
        const e6 = Uint16Array, t5 = Uint32Array;
        return { K: new e6(16), j: new e6(16), X: [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], S: [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258, 999, 999, 999], T: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0, 0, 0, 0], q: new e6(32), p: [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577, 65535, 65535], z: [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 0, 0], c: new t5(32), J: new e6(512), _: [], h: new e6(32), $: [], w: new e6(32768), C: [], v: [], d: new e6(32768), D: [], u: new e6(512), Q: [], r: new e6(32768), s: new t5(286), Y: new t5(30), a: new t5(19), t: new t5(15e3), k: new e6(65536), g: new e6(32768) };
      })(), (function() {
        const t5 = e5.H.m;
        for (var r4 = 0; r4 < 32768; r4++) {
          let e6 = r4;
          e6 = (2863311530 & e6) >>> 1 | (1431655765 & e6) << 1, e6 = (3435973836 & e6) >>> 2 | (858993459 & e6) << 2, e6 = (4042322160 & e6) >>> 4 | (252645135 & e6) << 4, e6 = (4278255360 & e6) >>> 8 | (16711935 & e6) << 8, t5.r[r4] = (e6 >>> 16 | e6 << 16) >>> 17;
        }
        function n3(e6, t6, r5) {
          for (; 0 != t6--; ) e6.push(0, r5);
        }
        for (r4 = 0; r4 < 32; r4++) t5.q[r4] = t5.S[r4] << 3 | t5.T[r4], t5.c[r4] = t5.p[r4] << 4 | t5.z[r4];
        n3(t5._, 144, 8), n3(t5._, 112, 9), n3(t5._, 24, 7), n3(t5._, 8, 8), e5.H.n(t5._, 9), e5.H.A(t5._, 9, t5.J), e5.H.l(t5._, 9), n3(t5.$, 32, 5), e5.H.n(t5.$, 5), e5.H.A(t5.$, 5, t5.h), e5.H.l(t5.$, 5), n3(t5.Q, 19, 0), n3(t5.C, 286, 0), n3(t5.D, 30, 0), n3(t5.v, 320, 0);
      })(), e5.H.N;
    })();
    function _getBPP(e5) {
      return [1, null, 3, 1, 2, null, 4][e5.ctype] * e5.depth;
    }
    function _filterZero(e5, t5, r4, i4, o4) {
      let a4 = _getBPP(t5);
      const s4 = Math.ceil(i4 * a4 / 8);
      let f4, l4;
      a4 = Math.ceil(a4 / 8);
      let c4 = e5[r4], u3 = 0;
      if (c4 > 1 && (e5[r4] = [0, 0, 1][c4 - 2]), 3 == c4) for (u3 = a4; u3 < s4; u3++) e5[u3 + 1] = e5[u3 + 1] + (e5[u3 + 1 - a4] >>> 1) & 255;
      for (let t6 = 0; t6 < o4; t6++) if (f4 = r4 + t6 * s4, l4 = f4 + t6 + 1, c4 = e5[l4 - 1], u3 = 0, 0 == c4) for (; u3 < s4; u3++) e5[f4 + u3] = e5[l4 + u3];
      else if (1 == c4) {
        for (; u3 < a4; u3++) e5[f4 + u3] = e5[l4 + u3];
        for (; u3 < s4; u3++) e5[f4 + u3] = e5[l4 + u3] + e5[f4 + u3 - a4];
      } else if (2 == c4) for (; u3 < s4; u3++) e5[f4 + u3] = e5[l4 + u3] + e5[f4 + u3 - s4];
      else if (3 == c4) {
        for (; u3 < a4; u3++) e5[f4 + u3] = e5[l4 + u3] + (e5[f4 + u3 - s4] >>> 1);
        for (; u3 < s4; u3++) e5[f4 + u3] = e5[l4 + u3] + (e5[f4 + u3 - s4] + e5[f4 + u3 - a4] >>> 1);
      } else {
        for (; u3 < a4; u3++) e5[f4 + u3] = e5[l4 + u3] + _paeth(0, e5[f4 + u3 - s4], 0);
        for (; u3 < s4; u3++) e5[f4 + u3] = e5[l4 + u3] + _paeth(e5[f4 + u3 - a4], e5[f4 + u3 - s4], e5[f4 + u3 - a4 - s4]);
      }
      return e5;
    }
    function _paeth(e5, t5, r4) {
      const i4 = e5 + t5 - r4, o4 = i4 - e5, a4 = i4 - t5, s4 = i4 - r4;
      return o4 * o4 <= a4 * a4 && o4 * o4 <= s4 * s4 ? e5 : a4 * a4 <= s4 * s4 ? t5 : r4;
    }
    function _IHDR(t5, r4, i4) {
      i4.width = e4.readUint(t5, r4), r4 += 4, i4.height = e4.readUint(t5, r4), r4 += 4, i4.depth = t5[r4], r4++, i4.ctype = t5[r4], r4++, i4.compress = t5[r4], r4++, i4.filter = t5[r4], r4++, i4.interlace = t5[r4], r4++;
    }
    function _copyTile(e5, t5, r4, i4, o4, a4, s4, f4, l4) {
      const c4 = Math.min(t5, o4), u3 = Math.min(r4, a4);
      let h3 = 0, d3 = 0;
      for (let r5 = 0; r5 < u3; r5++) for (let a5 = 0; a5 < c4; a5++) if (s4 >= 0 && f4 >= 0 ? (h3 = r5 * t5 + a5 << 2, d3 = (f4 + r5) * o4 + s4 + a5 << 2) : (h3 = (-f4 + r5) * t5 - s4 + a5 << 2, d3 = r5 * o4 + a5 << 2), 0 == l4) i4[d3] = e5[h3], i4[d3 + 1] = e5[h3 + 1], i4[d3 + 2] = e5[h3 + 2], i4[d3 + 3] = e5[h3 + 3];
      else if (1 == l4) {
        var A = e5[h3 + 3] * (1 / 255), g2 = e5[h3] * A, p3 = e5[h3 + 1] * A, m2 = e5[h3 + 2] * A, w2 = i4[d3 + 3] * (1 / 255), v3 = i4[d3] * w2, b3 = i4[d3 + 1] * w2, y3 = i4[d3 + 2] * w2;
        const t6 = 1 - A, r6 = A + w2 * t6, o5 = 0 == r6 ? 0 : 1 / r6;
        i4[d3 + 3] = 255 * r6, i4[d3 + 0] = (g2 + v3 * t6) * o5, i4[d3 + 1] = (p3 + b3 * t6) * o5, i4[d3 + 2] = (m2 + y3 * t6) * o5;
      } else if (2 == l4) {
        A = e5[h3 + 3], g2 = e5[h3], p3 = e5[h3 + 1], m2 = e5[h3 + 2], w2 = i4[d3 + 3], v3 = i4[d3], b3 = i4[d3 + 1], y3 = i4[d3 + 2];
        A == w2 && g2 == v3 && p3 == b3 && m2 == y3 ? (i4[d3] = 0, i4[d3 + 1] = 0, i4[d3 + 2] = 0, i4[d3 + 3] = 0) : (i4[d3] = g2, i4[d3 + 1] = p3, i4[d3 + 2] = m2, i4[d3 + 3] = A);
      } else if (3 == l4) {
        A = e5[h3 + 3], g2 = e5[h3], p3 = e5[h3 + 1], m2 = e5[h3 + 2], w2 = i4[d3 + 3], v3 = i4[d3], b3 = i4[d3 + 1], y3 = i4[d3 + 2];
        if (A == w2 && g2 == v3 && p3 == b3 && m2 == y3) continue;
        if (A < 220 && w2 > 20) return false;
      }
      return true;
    }
    return { decode: function decode(r4) {
      const i4 = new Uint8Array(r4);
      let o4 = 8;
      const a4 = e4, s4 = a4.readUshort, f4 = a4.readUint, l4 = { tabs: {}, frames: [] }, c4 = new Uint8Array(i4.length);
      let u3, h3 = 0, d3 = 0;
      const A = [137, 80, 78, 71, 13, 10, 26, 10];
      for (var g2 = 0; g2 < 8; g2++) if (i4[g2] != A[g2]) throw "The input is not a PNG file!";
      for (; o4 < i4.length; ) {
        const e5 = a4.readUint(i4, o4);
        o4 += 4;
        const r5 = a4.readASCII(i4, o4, 4);
        if (o4 += 4, "IHDR" == r5) _IHDR(i4, o4, l4);
        else if ("iCCP" == r5) {
          for (var p3 = o4; 0 != i4[p3]; ) p3++;
          a4.readASCII(i4, o4, p3 - o4), i4[p3 + 1];
          const s5 = i4.slice(p3 + 2, o4 + e5);
          let f5 = null;
          try {
            f5 = _inflate(s5);
          } catch (e6) {
            f5 = t4(s5);
          }
          l4.tabs[r5] = f5;
        } else if ("CgBI" == r5) l4.tabs[r5] = i4.slice(o4, o4 + 4);
        else if ("IDAT" == r5) {
          for (g2 = 0; g2 < e5; g2++) c4[h3 + g2] = i4[o4 + g2];
          h3 += e5;
        } else if ("acTL" == r5) l4.tabs[r5] = { num_frames: f4(i4, o4), num_plays: f4(i4, o4 + 4) }, u3 = new Uint8Array(i4.length);
        else if ("fcTL" == r5) {
          if (0 != d3) (E = l4.frames[l4.frames.length - 1]).data = _decompress(l4, u3.slice(0, d3), E.rect.width, E.rect.height), d3 = 0;
          const e6 = { x: f4(i4, o4 + 12), y: f4(i4, o4 + 16), width: f4(i4, o4 + 4), height: f4(i4, o4 + 8) };
          let t5 = s4(i4, o4 + 22);
          t5 = s4(i4, o4 + 20) / (0 == t5 ? 100 : t5);
          const r6 = { rect: e6, delay: Math.round(1e3 * t5), dispose: i4[o4 + 24], blend: i4[o4 + 25] };
          l4.frames.push(r6);
        } else if ("fdAT" == r5) {
          for (g2 = 0; g2 < e5 - 4; g2++) u3[d3 + g2] = i4[o4 + g2 + 4];
          d3 += e5 - 4;
        } else if ("pHYs" == r5) l4.tabs[r5] = [a4.readUint(i4, o4), a4.readUint(i4, o4 + 4), i4[o4 + 8]];
        else if ("cHRM" == r5) {
          l4.tabs[r5] = [];
          for (g2 = 0; g2 < 8; g2++) l4.tabs[r5].push(a4.readUint(i4, o4 + 4 * g2));
        } else if ("tEXt" == r5 || "zTXt" == r5) {
          null == l4.tabs[r5] && (l4.tabs[r5] = {});
          var m2 = a4.nextZero(i4, o4), w2 = a4.readASCII(i4, o4, m2 - o4), v3 = o4 + e5 - m2 - 1;
          if ("tEXt" == r5) y3 = a4.readASCII(i4, m2 + 1, v3);
          else {
            var b3 = _inflate(i4.slice(m2 + 2, m2 + 2 + v3));
            y3 = a4.readUTF8(b3, 0, b3.length);
          }
          l4.tabs[r5][w2] = y3;
        } else if ("iTXt" == r5) {
          null == l4.tabs[r5] && (l4.tabs[r5] = {});
          m2 = 0, p3 = o4;
          m2 = a4.nextZero(i4, p3);
          w2 = a4.readASCII(i4, p3, m2 - p3);
          const t5 = i4[p3 = m2 + 1];
          var y3;
          i4[p3 + 1], p3 += 2, m2 = a4.nextZero(i4, p3), a4.readASCII(i4, p3, m2 - p3), p3 = m2 + 1, m2 = a4.nextZero(i4, p3), a4.readUTF8(i4, p3, m2 - p3);
          v3 = e5 - ((p3 = m2 + 1) - o4);
          if (0 == t5) y3 = a4.readUTF8(i4, p3, v3);
          else {
            b3 = _inflate(i4.slice(p3, p3 + v3));
            y3 = a4.readUTF8(b3, 0, b3.length);
          }
          l4.tabs[r5][w2] = y3;
        } else if ("PLTE" == r5) l4.tabs[r5] = a4.readBytes(i4, o4, e5);
        else if ("hIST" == r5) {
          const e6 = l4.tabs.PLTE.length / 3;
          l4.tabs[r5] = [];
          for (g2 = 0; g2 < e6; g2++) l4.tabs[r5].push(s4(i4, o4 + 2 * g2));
        } else if ("tRNS" == r5) 3 == l4.ctype ? l4.tabs[r5] = a4.readBytes(i4, o4, e5) : 0 == l4.ctype ? l4.tabs[r5] = s4(i4, o4) : 2 == l4.ctype && (l4.tabs[r5] = [s4(i4, o4), s4(i4, o4 + 2), s4(i4, o4 + 4)]);
        else if ("gAMA" == r5) l4.tabs[r5] = a4.readUint(i4, o4) / 1e5;
        else if ("sRGB" == r5) l4.tabs[r5] = i4[o4];
        else if ("bKGD" == r5) 0 == l4.ctype || 4 == l4.ctype ? l4.tabs[r5] = [s4(i4, o4)] : 2 == l4.ctype || 6 == l4.ctype ? l4.tabs[r5] = [s4(i4, o4), s4(i4, o4 + 2), s4(i4, o4 + 4)] : 3 == l4.ctype && (l4.tabs[r5] = i4[o4]);
        else if ("IEND" == r5) break;
        o4 += e5, a4.readUint(i4, o4), o4 += 4;
      }
      var E;
      return 0 != d3 && ((E = l4.frames[l4.frames.length - 1]).data = _decompress(l4, u3.slice(0, d3), E.rect.width, E.rect.height)), l4.data = _decompress(l4, c4, l4.width, l4.height), delete l4.compress, delete l4.interlace, delete l4.filter, l4;
    }, toRGBA8: function toRGBA8(e5) {
      const t5 = e5.width, r4 = e5.height;
      if (null == e5.tabs.acTL) return [decodeImage(e5.data, t5, r4, e5).buffer];
      const i4 = [];
      null == e5.frames[0].data && (e5.frames[0].data = e5.data);
      const o4 = t5 * r4 * 4, a4 = new Uint8Array(o4), s4 = new Uint8Array(o4), f4 = new Uint8Array(o4);
      for (let c4 = 0; c4 < e5.frames.length; c4++) {
        const u3 = e5.frames[c4], h3 = u3.rect.x, d3 = u3.rect.y, A = u3.rect.width, g2 = u3.rect.height, p3 = decodeImage(u3.data, A, g2, e5);
        if (0 != c4) for (var l4 = 0; l4 < o4; l4++) f4[l4] = a4[l4];
        if (0 == u3.blend ? _copyTile(p3, A, g2, a4, t5, r4, h3, d3, 0) : 1 == u3.blend && _copyTile(p3, A, g2, a4, t5, r4, h3, d3, 1), i4.push(a4.buffer.slice(0)), 0 == u3.dispose) ;
        else if (1 == u3.dispose) _copyTile(s4, A, g2, a4, t5, r4, h3, d3, 0);
        else if (2 == u3.dispose) for (l4 = 0; l4 < o4; l4++) a4[l4] = f4[l4];
      }
      return i4;
    }, _paeth, _copyTile, _bin: e4 };
  })();
  !(function() {
    const { _copyTile: e4 } = UPNG, { _bin: t4 } = UPNG, r4 = UPNG._paeth;
    var i4 = { table: (function() {
      const e5 = new Uint32Array(256);
      for (let t5 = 0; t5 < 256; t5++) {
        let r5 = t5;
        for (let e6 = 0; e6 < 8; e6++) 1 & r5 ? r5 = 3988292384 ^ r5 >>> 1 : r5 >>>= 1;
        e5[t5] = r5;
      }
      return e5;
    })(), update(e5, t5, r5, o5) {
      for (let a4 = 0; a4 < o5; a4++) e5 = i4.table[255 & (e5 ^ t5[r5 + a4])] ^ e5 >>> 8;
      return e5;
    }, crc: (e5, t5, r5) => 4294967295 ^ i4.update(4294967295, e5, t5, r5) };
    function addErr(e5, t5, r5, i5) {
      t5[r5] += e5[0] * i5 >> 4, t5[r5 + 1] += e5[1] * i5 >> 4, t5[r5 + 2] += e5[2] * i5 >> 4, t5[r5 + 3] += e5[3] * i5 >> 4;
    }
    function N2(e5) {
      return Math.max(0, Math.min(255, e5));
    }
    function D(e5, t5) {
      const r5 = e5[0] - t5[0], i5 = e5[1] - t5[1], o5 = e5[2] - t5[2], a4 = e5[3] - t5[3];
      return r5 * r5 + i5 * i5 + o5 * o5 + a4 * a4;
    }
    function dither(e5, t5, r5, i5, o5, a4, s4) {
      null == s4 && (s4 = 1);
      const f4 = i5.length, l4 = [];
      for (var c4 = 0; c4 < f4; c4++) {
        const e6 = i5[c4];
        l4.push([e6 >>> 0 & 255, e6 >>> 8 & 255, e6 >>> 16 & 255, e6 >>> 24 & 255]);
      }
      for (c4 = 0; c4 < f4; c4++) {
        let e6 = 4294967295;
        for (var u3 = 0, h3 = 0; h3 < f4; h3++) {
          var d3 = D(l4[c4], l4[h3]);
          h3 != c4 && d3 < e6 && (e6 = d3, u3 = h3);
        }
      }
      const A = new Uint32Array(o5.buffer), g2 = new Int16Array(t5 * r5 * 4), p3 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      for (c4 = 0; c4 < p3.length; c4++) p3[c4] = 255 * ((p3[c4] + 0.5) / 16 - 0.5);
      for (let o6 = 0; o6 < r5; o6++) for (let w2 = 0; w2 < t5; w2++) {
        var m2;
        c4 = 4 * (o6 * t5 + w2);
        if (2 != s4) m2 = [N2(e5[c4] + g2[c4]), N2(e5[c4 + 1] + g2[c4 + 1]), N2(e5[c4 + 2] + g2[c4 + 2]), N2(e5[c4 + 3] + g2[c4 + 3])];
        else {
          d3 = p3[4 * (3 & o6) + (3 & w2)];
          m2 = [N2(e5[c4] + d3), N2(e5[c4 + 1] + d3), N2(e5[c4 + 2] + d3), N2(e5[c4 + 3] + d3)];
        }
        u3 = 0;
        let v3 = 16777215;
        for (h3 = 0; h3 < f4; h3++) {
          const e6 = D(m2, l4[h3]);
          e6 < v3 && (v3 = e6, u3 = h3);
        }
        const b3 = l4[u3], y3 = [m2[0] - b3[0], m2[1] - b3[1], m2[2] - b3[2], m2[3] - b3[3]];
        1 == s4 && (w2 != t5 - 1 && addErr(y3, g2, c4 + 4, 7), o6 != r5 - 1 && (0 != w2 && addErr(y3, g2, c4 + 4 * t5 - 4, 3), addErr(y3, g2, c4 + 4 * t5, 5), w2 != t5 - 1 && addErr(y3, g2, c4 + 4 * t5 + 4, 1))), a4[c4 >> 2] = u3, A[c4 >> 2] = i5[u3];
      }
    }
    function _main(e5, r5, o5, a4, s4) {
      null == s4 && (s4 = {});
      const { crc: f4 } = i4, l4 = t4.writeUint, c4 = t4.writeUshort, u3 = t4.writeASCII;
      let h3 = 8;
      const d3 = e5.frames.length > 1;
      let A, g2 = false, p3 = 33 + (d3 ? 20 : 0);
      if (null != s4.sRGB && (p3 += 13), null != s4.pHYs && (p3 += 21), null != s4.iCCP && (A = pako.deflate(s4.iCCP), p3 += 21 + A.length + 4), 3 == e5.ctype) {
        for (var m2 = e5.plte.length, w2 = 0; w2 < m2; w2++) e5.plte[w2] >>> 24 != 255 && (g2 = true);
        p3 += 8 + 3 * m2 + 4 + (g2 ? 8 + 1 * m2 + 4 : 0);
      }
      for (var v3 = 0; v3 < e5.frames.length; v3++) {
        d3 && (p3 += 38), p3 += (F = e5.frames[v3]).cimg.length + 12, 0 != v3 && (p3 += 4);
      }
      p3 += 12;
      const b3 = new Uint8Array(p3), y3 = [137, 80, 78, 71, 13, 10, 26, 10];
      for (w2 = 0; w2 < 8; w2++) b3[w2] = y3[w2];
      if (l4(b3, h3, 13), h3 += 4, u3(b3, h3, "IHDR"), h3 += 4, l4(b3, h3, r5), h3 += 4, l4(b3, h3, o5), h3 += 4, b3[h3] = e5.depth, h3++, b3[h3] = e5.ctype, h3++, b3[h3] = 0, h3++, b3[h3] = 0, h3++, b3[h3] = 0, h3++, l4(b3, h3, f4(b3, h3 - 17, 17)), h3 += 4, null != s4.sRGB && (l4(b3, h3, 1), h3 += 4, u3(b3, h3, "sRGB"), h3 += 4, b3[h3] = s4.sRGB, h3++, l4(b3, h3, f4(b3, h3 - 5, 5)), h3 += 4), null != s4.iCCP) {
        const e6 = 13 + A.length;
        l4(b3, h3, e6), h3 += 4, u3(b3, h3, "iCCP"), h3 += 4, u3(b3, h3, "ICC profile"), h3 += 11, h3 += 2, b3.set(A, h3), h3 += A.length, l4(b3, h3, f4(b3, h3 - (e6 + 4), e6 + 4)), h3 += 4;
      }
      if (null != s4.pHYs && (l4(b3, h3, 9), h3 += 4, u3(b3, h3, "pHYs"), h3 += 4, l4(b3, h3, s4.pHYs[0]), h3 += 4, l4(b3, h3, s4.pHYs[1]), h3 += 4, b3[h3] = s4.pHYs[2], h3++, l4(b3, h3, f4(b3, h3 - 13, 13)), h3 += 4), d3 && (l4(b3, h3, 8), h3 += 4, u3(b3, h3, "acTL"), h3 += 4, l4(b3, h3, e5.frames.length), h3 += 4, l4(b3, h3, null != s4.loop ? s4.loop : 0), h3 += 4, l4(b3, h3, f4(b3, h3 - 12, 12)), h3 += 4), 3 == e5.ctype) {
        l4(b3, h3, 3 * (m2 = e5.plte.length)), h3 += 4, u3(b3, h3, "PLTE"), h3 += 4;
        for (w2 = 0; w2 < m2; w2++) {
          const t5 = 3 * w2, r6 = e5.plte[w2], i5 = 255 & r6, o6 = r6 >>> 8 & 255, a5 = r6 >>> 16 & 255;
          b3[h3 + t5 + 0] = i5, b3[h3 + t5 + 1] = o6, b3[h3 + t5 + 2] = a5;
        }
        if (h3 += 3 * m2, l4(b3, h3, f4(b3, h3 - 3 * m2 - 4, 3 * m2 + 4)), h3 += 4, g2) {
          l4(b3, h3, m2), h3 += 4, u3(b3, h3, "tRNS"), h3 += 4;
          for (w2 = 0; w2 < m2; w2++) b3[h3 + w2] = e5.plte[w2] >>> 24 & 255;
          h3 += m2, l4(b3, h3, f4(b3, h3 - m2 - 4, m2 + 4)), h3 += 4;
        }
      }
      let E = 0;
      for (v3 = 0; v3 < e5.frames.length; v3++) {
        var F = e5.frames[v3];
        d3 && (l4(b3, h3, 26), h3 += 4, u3(b3, h3, "fcTL"), h3 += 4, l4(b3, h3, E++), h3 += 4, l4(b3, h3, F.rect.width), h3 += 4, l4(b3, h3, F.rect.height), h3 += 4, l4(b3, h3, F.rect.x), h3 += 4, l4(b3, h3, F.rect.y), h3 += 4, c4(b3, h3, a4[v3]), h3 += 2, c4(b3, h3, 1e3), h3 += 2, b3[h3] = F.dispose, h3++, b3[h3] = F.blend, h3++, l4(b3, h3, f4(b3, h3 - 30, 30)), h3 += 4);
        const t5 = F.cimg;
        l4(b3, h3, (m2 = t5.length) + (0 == v3 ? 0 : 4)), h3 += 4;
        const r6 = h3;
        u3(b3, h3, 0 == v3 ? "IDAT" : "fdAT"), h3 += 4, 0 != v3 && (l4(b3, h3, E++), h3 += 4), b3.set(t5, h3), h3 += m2, l4(b3, h3, f4(b3, r6, h3 - r6)), h3 += 4;
      }
      return l4(b3, h3, 0), h3 += 4, u3(b3, h3, "IEND"), h3 += 4, l4(b3, h3, f4(b3, h3 - 4, 4)), h3 += 4, b3.buffer;
    }
    function compressPNG(e5, t5, r5) {
      for (let i5 = 0; i5 < e5.frames.length; i5++) {
        const o5 = e5.frames[i5];
        o5.rect.width;
        const a4 = o5.rect.height, s4 = new Uint8Array(a4 * o5.bpl + a4);
        o5.cimg = _filterZero(o5.img, a4, o5.bpp, o5.bpl, s4, t5, r5);
      }
    }
    function compress2(t5, r5, i5, o5, a4) {
      const s4 = a4[0], f4 = a4[1], l4 = a4[2], c4 = a4[3], u3 = a4[4], h3 = a4[5];
      let d3 = 6, A = 8, g2 = 255;
      for (var p3 = 0; p3 < t5.length; p3++) {
        const e5 = new Uint8Array(t5[p3]);
        for (var m2 = e5.length, w2 = 0; w2 < m2; w2 += 4) g2 &= e5[w2 + 3];
      }
      const v3 = 255 != g2, b3 = (function framize(t6, r6, i6, o6, a5, s5) {
        const f5 = [];
        for (var l5 = 0; l5 < t6.length; l5++) {
          const h5 = new Uint8Array(t6[l5]), A3 = new Uint32Array(h5.buffer);
          var c5;
          let g3 = 0, p4 = 0, m3 = r6, w3 = i6, v4 = o6 ? 1 : 0;
          if (0 != l5) {
            const b4 = s5 || o6 || 1 == l5 || 0 != f5[l5 - 2].dispose ? 1 : 2;
            let y4 = 0, E2 = 1e9;
            for (let e5 = 0; e5 < b4; e5++) {
              var u4 = new Uint8Array(t6[l5 - 1 - e5]);
              const o7 = new Uint32Array(t6[l5 - 1 - e5]);
              let s6 = r6, f6 = i6, c6 = -1, h6 = -1;
              for (let e6 = 0; e6 < i6; e6++) for (let t7 = 0; t7 < r6; t7++) {
                A3[d4 = e6 * r6 + t7] != o7[d4] && (t7 < s6 && (s6 = t7), t7 > c6 && (c6 = t7), e6 < f6 && (f6 = e6), e6 > h6 && (h6 = e6));
              }
              -1 == c6 && (s6 = f6 = c6 = h6 = 0), a5 && (1 == (1 & s6) && s6--, 1 == (1 & f6) && f6--);
              const v5 = (c6 - s6 + 1) * (h6 - f6 + 1);
              v5 < E2 && (E2 = v5, y4 = e5, g3 = s6, p4 = f6, m3 = c6 - s6 + 1, w3 = h6 - f6 + 1);
            }
            u4 = new Uint8Array(t6[l5 - 1 - y4]);
            1 == y4 && (f5[l5 - 1].dispose = 2), c5 = new Uint8Array(m3 * w3 * 4), e4(u4, r6, i6, c5, m3, w3, -g3, -p4, 0), v4 = e4(h5, r6, i6, c5, m3, w3, -g3, -p4, 3) ? 1 : 0, 1 == v4 ? _prepareDiff(h5, r6, i6, c5, { x: g3, y: p4, width: m3, height: w3 }) : e4(h5, r6, i6, c5, m3, w3, -g3, -p4, 0);
          } else c5 = h5.slice(0);
          f5.push({ rect: { x: g3, y: p4, width: m3, height: w3 }, img: c5, blend: v4, dispose: 0 });
        }
        if (o6) for (l5 = 0; l5 < f5.length; l5++) {
          if (1 == (A2 = f5[l5]).blend) continue;
          const e5 = A2.rect, o7 = f5[l5 - 1].rect, s6 = Math.min(e5.x, o7.x), c6 = Math.min(e5.y, o7.y), u5 = { x: s6, y: c6, width: Math.max(e5.x + e5.width, o7.x + o7.width) - s6, height: Math.max(e5.y + e5.height, o7.y + o7.height) - c6 };
          f5[l5 - 1].dispose = 1, l5 - 1 != 0 && _updateFrame(t6, r6, i6, f5, l5 - 1, u5, a5), _updateFrame(t6, r6, i6, f5, l5, u5, a5);
        }
        let h4 = 0;
        if (1 != t6.length) for (var d4 = 0; d4 < f5.length; d4++) {
          var A2;
          h4 += (A2 = f5[d4]).rect.width * A2.rect.height;
        }
        return f5;
      })(t5, r5, i5, s4, f4, l4), y3 = {}, E = [], F = [];
      if (0 != o5) {
        const e5 = [];
        for (w2 = 0; w2 < b3.length; w2++) e5.push(b3[w2].img.buffer);
        const t6 = (function concatRGBA(e6) {
          let t7 = 0;
          for (var r7 = 0; r7 < e6.length; r7++) t7 += e6[r7].byteLength;
          const i7 = new Uint8Array(t7);
          let o6 = 0;
          for (r7 = 0; r7 < e6.length; r7++) {
            const t8 = new Uint8Array(e6[r7]), a5 = t8.length;
            for (let e7 = 0; e7 < a5; e7 += 4) {
              let r8 = t8[e7], a6 = t8[e7 + 1], s5 = t8[e7 + 2];
              const f5 = t8[e7 + 3];
              0 == f5 && (r8 = a6 = s5 = 0), i7[o6 + e7] = r8, i7[o6 + e7 + 1] = a6, i7[o6 + e7 + 2] = s5, i7[o6 + e7 + 3] = f5;
            }
            o6 += a5;
          }
          return i7.buffer;
        })(e5), r6 = quantize(t6, o5);
        for (w2 = 0; w2 < r6.plte.length; w2++) E.push(r6.plte[w2].est.rgba);
        let i6 = 0;
        for (w2 = 0; w2 < b3.length; w2++) {
          const e6 = (B = b3[w2]).img.length;
          var _ = new Uint8Array(r6.inds.buffer, i6 >> 2, e6 >> 2);
          F.push(_);
          const t7 = new Uint8Array(r6.abuf, i6, e6);
          h3 && dither(B.img, B.rect.width, B.rect.height, E, t7, _), B.img.set(t7), i6 += e6;
        }
      } else for (p3 = 0; p3 < b3.length; p3++) {
        var B = b3[p3];
        const e5 = new Uint32Array(B.img.buffer);
        var U = B.rect.width;
        m2 = e5.length, _ = new Uint8Array(m2);
        F.push(_);
        for (w2 = 0; w2 < m2; w2++) {
          const t6 = e5[w2];
          if (0 != w2 && t6 == e5[w2 - 1]) _[w2] = _[w2 - 1];
          else if (w2 > U && t6 == e5[w2 - U]) _[w2] = _[w2 - U];
          else {
            let e6 = y3[t6];
            if (null == e6 && (y3[t6] = e6 = E.length, E.push(t6), E.length >= 300)) break;
            _[w2] = e6;
          }
        }
      }
      const C = E.length;
      C <= 256 && 0 == u3 && (A = C <= 2 ? 1 : C <= 4 ? 2 : C <= 16 ? 4 : 8, A = Math.max(A, c4));
      for (p3 = 0; p3 < b3.length; p3++) {
        (B = b3[p3]).rect.x, B.rect.y;
        U = B.rect.width;
        const e5 = B.rect.height;
        let t6 = B.img;
        new Uint32Array(t6.buffer);
        let r6 = 4 * U, i6 = 4;
        if (C <= 256 && 0 == u3) {
          r6 = Math.ceil(A * U / 8);
          var I = new Uint8Array(r6 * e5);
          const o6 = F[p3];
          for (let t7 = 0; t7 < e5; t7++) {
            w2 = t7 * r6;
            const e6 = t7 * U;
            if (8 == A) for (var Q = 0; Q < U; Q++) I[w2 + Q] = o6[e6 + Q];
            else if (4 == A) for (Q = 0; Q < U; Q++) I[w2 + (Q >> 1)] |= o6[e6 + Q] << 4 - 4 * (1 & Q);
            else if (2 == A) for (Q = 0; Q < U; Q++) I[w2 + (Q >> 2)] |= o6[e6 + Q] << 6 - 2 * (3 & Q);
            else if (1 == A) for (Q = 0; Q < U; Q++) I[w2 + (Q >> 3)] |= o6[e6 + Q] << 7 - 1 * (7 & Q);
          }
          t6 = I, d3 = 3, i6 = 1;
        } else if (0 == v3 && 1 == b3.length) {
          I = new Uint8Array(U * e5 * 3);
          const o6 = U * e5;
          for (w2 = 0; w2 < o6; w2++) {
            const e6 = 3 * w2, r7 = 4 * w2;
            I[e6] = t6[r7], I[e6 + 1] = t6[r7 + 1], I[e6 + 2] = t6[r7 + 2];
          }
          t6 = I, d3 = 2, i6 = 3, r6 = 3 * U;
        }
        B.img = t6, B.bpl = r6, B.bpp = i6;
      }
      return { ctype: d3, depth: A, plte: E, frames: b3 };
    }
    function _updateFrame(t5, r5, i5, o5, a4, s4, f4) {
      const l4 = Uint8Array, c4 = Uint32Array, u3 = new l4(t5[a4 - 1]), h3 = new c4(t5[a4 - 1]), d3 = a4 + 1 < t5.length ? new l4(t5[a4 + 1]) : null, A = new l4(t5[a4]), g2 = new c4(A.buffer);
      let p3 = r5, m2 = i5, w2 = -1, v3 = -1;
      for (let e5 = 0; e5 < s4.height; e5++) for (let t6 = 0; t6 < s4.width; t6++) {
        const i6 = s4.x + t6, f5 = s4.y + e5, l5 = f5 * r5 + i6, c5 = g2[l5];
        0 == c5 || 0 == o5[a4 - 1].dispose && h3[l5] == c5 && (null == d3 || 0 != d3[4 * l5 + 3]) || (i6 < p3 && (p3 = i6), i6 > w2 && (w2 = i6), f5 < m2 && (m2 = f5), f5 > v3 && (v3 = f5));
      }
      -1 == w2 && (p3 = m2 = w2 = v3 = 0), f4 && (1 == (1 & p3) && p3--, 1 == (1 & m2) && m2--), s4 = { x: p3, y: m2, width: w2 - p3 + 1, height: v3 - m2 + 1 };
      const b3 = o5[a4];
      b3.rect = s4, b3.blend = 1, b3.img = new Uint8Array(s4.width * s4.height * 4), 0 == o5[a4 - 1].dispose ? (e4(u3, r5, i5, b3.img, s4.width, s4.height, -s4.x, -s4.y, 0), _prepareDiff(A, r5, i5, b3.img, s4)) : e4(A, r5, i5, b3.img, s4.width, s4.height, -s4.x, -s4.y, 0);
    }
    function _prepareDiff(t5, r5, i5, o5, a4) {
      e4(t5, r5, i5, o5, a4.width, a4.height, -a4.x, -a4.y, 2);
    }
    function _filterZero(e5, t5, r5, i5, o5, a4, s4) {
      const f4 = [];
      let l4, c4 = [0, 1, 2, 3, 4];
      -1 != a4 ? c4 = [a4] : (t5 * i5 > 5e5 || 1 == r5) && (c4 = [0]), s4 && (l4 = { level: 0 });
      const u3 = UZIP;
      for (var h3 = 0; h3 < c4.length; h3++) {
        for (let a5 = 0; a5 < t5; a5++) _filterLine(o5, e5, a5, i5, r5, c4[h3]);
        f4.push(u3.deflate(o5, l4));
      }
      let d3, A = 1e9;
      for (h3 = 0; h3 < f4.length; h3++) f4[h3].length < A && (d3 = h3, A = f4[h3].length);
      return f4[d3];
    }
    function _filterLine(e5, t5, i5, o5, a4, s4) {
      const f4 = i5 * o5;
      let l4 = f4 + i5;
      if (e5[l4] = s4, l4++, 0 == s4) if (o5 < 500) for (var c4 = 0; c4 < o5; c4++) e5[l4 + c4] = t5[f4 + c4];
      else e5.set(new Uint8Array(t5.buffer, f4, o5), l4);
      else if (1 == s4) {
        for (c4 = 0; c4 < a4; c4++) e5[l4 + c4] = t5[f4 + c4];
        for (c4 = a4; c4 < o5; c4++) e5[l4 + c4] = t5[f4 + c4] - t5[f4 + c4 - a4] + 256 & 255;
      } else if (0 == i5) {
        for (c4 = 0; c4 < a4; c4++) e5[l4 + c4] = t5[f4 + c4];
        if (2 == s4) for (c4 = a4; c4 < o5; c4++) e5[l4 + c4] = t5[f4 + c4];
        if (3 == s4) for (c4 = a4; c4 < o5; c4++) e5[l4 + c4] = t5[f4 + c4] - (t5[f4 + c4 - a4] >> 1) + 256 & 255;
        if (4 == s4) for (c4 = a4; c4 < o5; c4++) e5[l4 + c4] = t5[f4 + c4] - r4(t5[f4 + c4 - a4], 0, 0) + 256 & 255;
      } else {
        if (2 == s4) for (c4 = 0; c4 < o5; c4++) e5[l4 + c4] = t5[f4 + c4] + 256 - t5[f4 + c4 - o5] & 255;
        if (3 == s4) {
          for (c4 = 0; c4 < a4; c4++) e5[l4 + c4] = t5[f4 + c4] + 256 - (t5[f4 + c4 - o5] >> 1) & 255;
          for (c4 = a4; c4 < o5; c4++) e5[l4 + c4] = t5[f4 + c4] + 256 - (t5[f4 + c4 - o5] + t5[f4 + c4 - a4] >> 1) & 255;
        }
        if (4 == s4) {
          for (c4 = 0; c4 < a4; c4++) e5[l4 + c4] = t5[f4 + c4] + 256 - r4(0, t5[f4 + c4 - o5], 0) & 255;
          for (c4 = a4; c4 < o5; c4++) e5[l4 + c4] = t5[f4 + c4] + 256 - r4(t5[f4 + c4 - a4], t5[f4 + c4 - o5], t5[f4 + c4 - a4 - o5]) & 255;
        }
      }
    }
    function quantize(e5, t5) {
      const r5 = new Uint8Array(e5), i5 = r5.slice(0), o5 = new Uint32Array(i5.buffer), a4 = getKDtree(i5, t5), s4 = a4[0], f4 = a4[1], l4 = r5.length, c4 = new Uint8Array(l4 >> 2);
      let u3;
      if (r5.length < 2e7) for (var h3 = 0; h3 < l4; h3 += 4) {
        u3 = getNearest(s4, d3 = r5[h3] * (1 / 255), A = r5[h3 + 1] * (1 / 255), g2 = r5[h3 + 2] * (1 / 255), p3 = r5[h3 + 3] * (1 / 255)), c4[h3 >> 2] = u3.ind, o5[h3 >> 2] = u3.est.rgba;
      }
      else for (h3 = 0; h3 < l4; h3 += 4) {
        var d3 = r5[h3] * (1 / 255), A = r5[h3 + 1] * (1 / 255), g2 = r5[h3 + 2] * (1 / 255), p3 = r5[h3 + 3] * (1 / 255);
        for (u3 = s4; u3.left; ) u3 = planeDst(u3.est, d3, A, g2, p3) <= 0 ? u3.left : u3.right;
        c4[h3 >> 2] = u3.ind, o5[h3 >> 2] = u3.est.rgba;
      }
      return { abuf: i5.buffer, inds: c4, plte: f4 };
    }
    function getKDtree(e5, t5, r5) {
      null == r5 && (r5 = 1e-4);
      const i5 = new Uint32Array(e5.buffer), o5 = { i0: 0, i1: e5.length, bst: null, est: null, tdst: 0, left: null, right: null };
      o5.bst = stats(e5, o5.i0, o5.i1), o5.est = estats(o5.bst);
      const a4 = [o5];
      for (; a4.length < t5; ) {
        let t6 = 0, o6 = 0;
        for (var s4 = 0; s4 < a4.length; s4++) a4[s4].est.L > t6 && (t6 = a4[s4].est.L, o6 = s4);
        if (t6 < r5) break;
        const f4 = a4[o6], l4 = splitPixels(e5, i5, f4.i0, f4.i1, f4.est.e, f4.est.eMq255);
        if (f4.i0 >= l4 || f4.i1 <= l4) {
          f4.est.L = 0;
          continue;
        }
        const c4 = { i0: f4.i0, i1: l4, bst: null, est: null, tdst: 0, left: null, right: null };
        c4.bst = stats(e5, c4.i0, c4.i1), c4.est = estats(c4.bst);
        const u3 = { i0: l4, i1: f4.i1, bst: null, est: null, tdst: 0, left: null, right: null };
        u3.bst = { R: [], m: [], N: f4.bst.N - c4.bst.N };
        for (s4 = 0; s4 < 16; s4++) u3.bst.R[s4] = f4.bst.R[s4] - c4.bst.R[s4];
        for (s4 = 0; s4 < 4; s4++) u3.bst.m[s4] = f4.bst.m[s4] - c4.bst.m[s4];
        u3.est = estats(u3.bst), f4.left = c4, f4.right = u3, a4[o6] = c4, a4.push(u3);
      }
      a4.sort(((e6, t6) => t6.bst.N - e6.bst.N));
      for (s4 = 0; s4 < a4.length; s4++) a4[s4].ind = s4;
      return [o5, a4];
    }
    function getNearest(e5, t5, r5, i5, o5) {
      if (null == e5.left) return e5.tdst = (function dist(e6, t6, r6, i6, o6) {
        const a5 = t6 - e6[0], s5 = r6 - e6[1], f5 = i6 - e6[2], l5 = o6 - e6[3];
        return a5 * a5 + s5 * s5 + f5 * f5 + l5 * l5;
      })(e5.est.q, t5, r5, i5, o5), e5;
      const a4 = planeDst(e5.est, t5, r5, i5, o5);
      let s4 = e5.left, f4 = e5.right;
      a4 > 0 && (s4 = e5.right, f4 = e5.left);
      const l4 = getNearest(s4, t5, r5, i5, o5);
      if (l4.tdst <= a4 * a4) return l4;
      const c4 = getNearest(f4, t5, r5, i5, o5);
      return c4.tdst < l4.tdst ? c4 : l4;
    }
    function planeDst(e5, t5, r5, i5, o5) {
      const { e: a4 } = e5;
      return a4[0] * t5 + a4[1] * r5 + a4[2] * i5 + a4[3] * o5 - e5.eMq;
    }
    function splitPixels(e5, t5, r5, i5, o5, a4) {
      for (i5 -= 4; r5 < i5; ) {
        for (; vecDot(e5, r5, o5) <= a4; ) r5 += 4;
        for (; vecDot(e5, i5, o5) > a4; ) i5 -= 4;
        if (r5 >= i5) break;
        const s4 = t5[r5 >> 2];
        t5[r5 >> 2] = t5[i5 >> 2], t5[i5 >> 2] = s4, r5 += 4, i5 -= 4;
      }
      for (; vecDot(e5, r5, o5) > a4; ) r5 -= 4;
      return r5 + 4;
    }
    function vecDot(e5, t5, r5) {
      return e5[t5] * r5[0] + e5[t5 + 1] * r5[1] + e5[t5 + 2] * r5[2] + e5[t5 + 3] * r5[3];
    }
    function stats(e5, t5, r5) {
      const i5 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], o5 = [0, 0, 0, 0], a4 = r5 - t5 >> 2;
      for (let a5 = t5; a5 < r5; a5 += 4) {
        const t6 = e5[a5] * (1 / 255), r6 = e5[a5 + 1] * (1 / 255), s4 = e5[a5 + 2] * (1 / 255), f4 = e5[a5 + 3] * (1 / 255);
        o5[0] += t6, o5[1] += r6, o5[2] += s4, o5[3] += f4, i5[0] += t6 * t6, i5[1] += t6 * r6, i5[2] += t6 * s4, i5[3] += t6 * f4, i5[5] += r6 * r6, i5[6] += r6 * s4, i5[7] += r6 * f4, i5[10] += s4 * s4, i5[11] += s4 * f4, i5[15] += f4 * f4;
      }
      return i5[4] = i5[1], i5[8] = i5[2], i5[9] = i5[6], i5[12] = i5[3], i5[13] = i5[7], i5[14] = i5[11], { R: i5, m: o5, N: a4 };
    }
    function estats(e5) {
      const { R: t5 } = e5, { m: r5 } = e5, { N: i5 } = e5, a4 = r5[0], s4 = r5[1], f4 = r5[2], l4 = r5[3], c4 = 0 == i5 ? 0 : 1 / i5, u3 = [t5[0] - a4 * a4 * c4, t5[1] - a4 * s4 * c4, t5[2] - a4 * f4 * c4, t5[3] - a4 * l4 * c4, t5[4] - s4 * a4 * c4, t5[5] - s4 * s4 * c4, t5[6] - s4 * f4 * c4, t5[7] - s4 * l4 * c4, t5[8] - f4 * a4 * c4, t5[9] - f4 * s4 * c4, t5[10] - f4 * f4 * c4, t5[11] - f4 * l4 * c4, t5[12] - l4 * a4 * c4, t5[13] - l4 * s4 * c4, t5[14] - l4 * f4 * c4, t5[15] - l4 * l4 * c4], h3 = u3, d3 = o4;
      let A = [Math.random(), Math.random(), Math.random(), Math.random()], g2 = 0, p3 = 0;
      if (0 != i5) for (let e6 = 0; e6 < 16 && (A = d3.multVec(h3, A), p3 = Math.sqrt(d3.dot(A, A)), A = d3.sml(1 / p3, A), !(0 != e6 && Math.abs(p3 - g2) < 1e-9)); e6++) g2 = p3;
      const m2 = [a4 * c4, s4 * c4, f4 * c4, l4 * c4];
      return { Cov: u3, q: m2, e: A, L: g2, eMq255: d3.dot(d3.sml(255, m2), A), eMq: d3.dot(A, m2), rgba: (Math.round(255 * m2[3]) << 24 | Math.round(255 * m2[2]) << 16 | Math.round(255 * m2[1]) << 8 | Math.round(255 * m2[0]) << 0) >>> 0 };
    }
    var o4 = { multVec: (e5, t5) => [e5[0] * t5[0] + e5[1] * t5[1] + e5[2] * t5[2] + e5[3] * t5[3], e5[4] * t5[0] + e5[5] * t5[1] + e5[6] * t5[2] + e5[7] * t5[3], e5[8] * t5[0] + e5[9] * t5[1] + e5[10] * t5[2] + e5[11] * t5[3], e5[12] * t5[0] + e5[13] * t5[1] + e5[14] * t5[2] + e5[15] * t5[3]], dot: (e5, t5) => e5[0] * t5[0] + e5[1] * t5[1] + e5[2] * t5[2] + e5[3] * t5[3], sml: (e5, t5) => [e5 * t5[0], e5 * t5[1], e5 * t5[2], e5 * t5[3]] };
    UPNG.encode = function encode(e5, t5, r5, i5, o5, a4, s4) {
      null == i5 && (i5 = 0), null == s4 && (s4 = false);
      const f4 = compress2(e5, t5, r5, i5, [false, false, false, 0, s4, false]);
      return compressPNG(f4, -1), _main(f4, t5, r5, o5, a4);
    }, UPNG.encodeLL = function encodeLL(e5, t5, r5, i5, o5, a4, s4, f4) {
      const l4 = { ctype: 0 + (1 == i5 ? 0 : 2) + (0 == o5 ? 0 : 4), depth: a4, frames: [] }, c4 = (i5 + o5) * a4, u3 = c4 * t5;
      for (let i6 = 0; i6 < e5.length; i6++) l4.frames.push({ rect: { x: 0, y: 0, width: t5, height: r5 }, img: new Uint8Array(e5[i6]), blend: 0, dispose: 1, bpp: Math.ceil(c4 / 8), bpl: Math.ceil(u3 / 8) });
      return compressPNG(l4, 0, true), _main(l4, t5, r5, s4, f4);
    }, UPNG.encode.compress = compress2, UPNG.encode.dither = dither, UPNG.quantize = quantize, UPNG.quantize.getKDtree = getKDtree, UPNG.quantize.getNearest = getNearest;
  })();
  var r = { toArrayBuffer(e4, t4) {
    const i4 = e4.width, o4 = e4.height, a4 = i4 << 2, s4 = e4.getContext("2d").getImageData(0, 0, i4, o4), f4 = new Uint32Array(s4.data.buffer), l4 = (32 * i4 + 31) / 32 << 2, c4 = l4 * o4, u3 = 122 + c4, h3 = new ArrayBuffer(u3), d3 = new DataView(h3), A = 1 << 20;
    let g2, p3, m2, w2, v3 = A, b3 = 0, y3 = 0, E = 0;
    function set16(e5) {
      d3.setUint16(y3, e5, true), y3 += 2;
    }
    function set32(e5) {
      d3.setUint32(y3, e5, true), y3 += 4;
    }
    function seek(e5) {
      y3 += e5;
    }
    set16(19778), set32(u3), seek(4), set32(122), set32(108), set32(i4), set32(-o4 >>> 0), set16(1), set16(32), set32(3), set32(c4), set32(2835), set32(2835), seek(8), set32(16711680), set32(65280), set32(255), set32(4278190080), set32(1466527264), (function convert() {
      for (; b3 < o4 && v3 > 0; ) {
        for (w2 = 122 + b3 * l4, g2 = 0; g2 < a4; ) v3--, p3 = f4[E++], m2 = p3 >>> 24, d3.setUint32(w2 + g2, p3 << 8 | m2), g2 += 4;
        b3++;
      }
      E < f4.length ? (v3 = A, setTimeout(convert, r._dly)) : t4(h3);
    })();
  }, toBlob(e4, t4) {
    this.toArrayBuffer(e4, ((e5) => {
      t4(new Blob([e5], { type: "image/bmp" }));
    }));
  }, _dly: 9 };
  var i = { CHROME: "CHROME", FIREFOX: "FIREFOX", DESKTOP_SAFARI: "DESKTOP_SAFARI", IE: "IE", IOS: "IOS", ETC: "ETC" };
  var o = { [i.CHROME]: 16384, [i.FIREFOX]: 11180, [i.DESKTOP_SAFARI]: 16384, [i.IE]: 8192, [i.IOS]: 4096, [i.ETC]: 8192 };
  var a = "undefined" != typeof window;
  var s = "undefined" != typeof WorkerGlobalScope && self instanceof WorkerGlobalScope;
  var f = a && window.cordova && window.cordova.require && window.cordova.require("cordova/modulemapper");
  var CustomFile = (a || s) && (f && f.getOriginalSymbol(window, "File") || "undefined" != typeof File && File);
  var CustomFileReader = (a || s) && (f && f.getOriginalSymbol(window, "FileReader") || "undefined" != typeof FileReader && FileReader);
  function getFilefromDataUrl(e4, t4, r4 = Date.now()) {
    return new Promise(((i4) => {
      const o4 = e4.split(","), a4 = o4[0].match(/:(.*?);/)[1], s4 = globalThis.atob(o4[1]);
      let f4 = s4.length;
      const l4 = new Uint8Array(f4);
      for (; f4--; ) l4[f4] = s4.charCodeAt(f4);
      const c4 = new Blob([l4], { type: a4 });
      c4.name = t4, c4.lastModified = r4, i4(c4);
    }));
  }
  function getDataUrlFromFile(e4) {
    return new Promise(((t4, r4) => {
      const i4 = new CustomFileReader();
      i4.onload = () => t4(i4.result), i4.onerror = (e5) => r4(e5), i4.readAsDataURL(e4);
    }));
  }
  function loadImage(e4) {
    return new Promise(((t4, r4) => {
      const i4 = new Image();
      i4.onload = () => t4(i4), i4.onerror = (e5) => r4(e5), i4.src = e4;
    }));
  }
  function getBrowserName() {
    if (void 0 !== getBrowserName.cachedResult) return getBrowserName.cachedResult;
    let e4 = i.ETC;
    const { userAgent: t4 } = navigator;
    return /Chrom(e|ium)/i.test(t4) ? e4 = i.CHROME : /iP(ad|od|hone)/i.test(t4) && /WebKit/i.test(t4) ? e4 = i.IOS : /Safari/i.test(t4) ? e4 = i.DESKTOP_SAFARI : /Firefox/i.test(t4) ? e4 = i.FIREFOX : (/MSIE/i.test(t4) || true == !!document.documentMode) && (e4 = i.IE), getBrowserName.cachedResult = e4, getBrowserName.cachedResult;
  }
  function approximateBelowMaximumCanvasSizeOfBrowser(e4, t4) {
    const r4 = getBrowserName(), i4 = o[r4];
    let a4 = e4, s4 = t4, f4 = a4 * s4;
    const l4 = a4 > s4 ? s4 / a4 : a4 / s4;
    for (; f4 > i4 * i4; ) {
      const e5 = (i4 + a4) / 2, t5 = (i4 + s4) / 2;
      e5 < t5 ? (s4 = t5, a4 = t5 * l4) : (s4 = e5 * l4, a4 = e5), f4 = a4 * s4;
    }
    return { width: a4, height: s4 };
  }
  function getNewCanvasAndCtx(e4, t4) {
    let r4, i4;
    try {
      if (r4 = new OffscreenCanvas(e4, t4), i4 = r4.getContext("2d"), null === i4) throw new Error("getContext of OffscreenCanvas returns null");
    } catch (e5) {
      r4 = document.createElement("canvas"), i4 = r4.getContext("2d");
    }
    return r4.width = e4, r4.height = t4, [r4, i4];
  }
  function drawImageInCanvas(e4, t4) {
    const { width: r4, height: i4 } = approximateBelowMaximumCanvasSizeOfBrowser(e4.width, e4.height), [o4, a4] = getNewCanvasAndCtx(r4, i4);
    return t4 && /jpe?g/.test(t4) && (a4.fillStyle = "white", a4.fillRect(0, 0, o4.width, o4.height)), a4.drawImage(e4, 0, 0, o4.width, o4.height), o4;
  }
  function isIOS() {
    return void 0 !== isIOS.cachedResult || (isIOS.cachedResult = ["iPad Simulator", "iPhone Simulator", "iPod Simulator", "iPad", "iPhone", "iPod"].includes(navigator.platform) || navigator.userAgent.includes("Mac") && "undefined" != typeof document && "ontouchend" in document), isIOS.cachedResult;
  }
  function drawFileInCanvas(e4, t4 = {}) {
    return new Promise((function(r4, o4) {
      let a4, s4;
      var $Try_2_Post = function() {
        try {
          return s4 = drawImageInCanvas(a4, t4.fileType || e4.type), r4([a4, s4]);
        } catch (e5) {
          return o4(e5);
        }
      }, $Try_2_Catch = function(t5) {
        try {
          0;
          var $Try_3_Catch = function(e5) {
            try {
              throw e5;
            } catch (e6) {
              return o4(e6);
            }
          };
          try {
            let t6;
            return getDataUrlFromFile(e4).then((function(e5) {
              try {
                return t6 = e5, loadImage(t6).then((function(e6) {
                  try {
                    return a4 = e6, (function() {
                      try {
                        return $Try_2_Post();
                      } catch (e7) {
                        return o4(e7);
                      }
                    })();
                  } catch (e7) {
                    return $Try_3_Catch(e7);
                  }
                }), $Try_3_Catch);
              } catch (e6) {
                return $Try_3_Catch(e6);
              }
            }), $Try_3_Catch);
          } catch (e5) {
            $Try_3_Catch(e5);
          }
        } catch (e5) {
          return o4(e5);
        }
      };
      try {
        if (isIOS() || [i.DESKTOP_SAFARI, i.MOBILE_SAFARI].includes(getBrowserName())) throw new Error("Skip createImageBitmap on IOS and Safari");
        return createImageBitmap(e4).then((function(e5) {
          try {
            return a4 = e5, $Try_2_Post();
          } catch (e6) {
            return $Try_2_Catch();
          }
        }), $Try_2_Catch);
      } catch (e5) {
        $Try_2_Catch();
      }
    }));
  }
  function canvasToFile(e4, t4, i4, o4, a4 = 1) {
    return new Promise((function(s4, f4) {
      let l4;
      if ("image/png" === t4) {
        let c4, u3, h3;
        return c4 = e4.getContext("2d"), { data: u3 } = c4.getImageData(0, 0, e4.width, e4.height), h3 = UPNG.encode([u3.buffer], e4.width, e4.height, 4096 * a4), l4 = new Blob([h3], { type: t4 }), l4.name = i4, l4.lastModified = o4, $If_4.call(this);
      }
      {
        let $If_5 = function() {
          return $If_4.call(this);
        };
        if ("image/bmp" === t4) return new Promise(((t5) => r.toBlob(e4, t5))).then(function(e5) {
          try {
            return l4 = e5, l4.name = i4, l4.lastModified = o4, $If_5.call(this);
          } catch (e6) {
            return f4(e6);
          }
        }.bind(this), f4);
        {
          let $If_6 = function() {
            return $If_5.call(this);
          };
          if ("function" == typeof OffscreenCanvas && e4 instanceof OffscreenCanvas) return e4.convertToBlob({ type: t4, quality: a4 }).then(function(e5) {
            try {
              return l4 = e5, l4.name = i4, l4.lastModified = o4, $If_6.call(this);
            } catch (e6) {
              return f4(e6);
            }
          }.bind(this), f4);
          {
            let d3;
            return d3 = e4.toDataURL(t4, a4), getFilefromDataUrl(d3, i4, o4).then(function(e5) {
              try {
                return l4 = e5, $If_6.call(this);
              } catch (e6) {
                return f4(e6);
              }
            }.bind(this), f4);
          }
        }
      }
      function $If_4() {
        return s4(l4);
      }
    }));
  }
  function cleanupCanvasMemory(e4) {
    e4.width = 0, e4.height = 0;
  }
  function isAutoOrientationInBrowser() {
    return new Promise((function(e4, t4) {
      let r4, i4, o4, a4, s4;
      return void 0 !== isAutoOrientationInBrowser.cachedResult ? e4(isAutoOrientationInBrowser.cachedResult) : (r4 = "data:image/jpeg;base64,/9j/4QAiRXhpZgAATU0AKgAAAAgAAQESAAMAAAABAAYAAAAAAAD/2wCEAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAf/AABEIAAEAAgMBEQACEQEDEQH/xABKAAEAAAAAAAAAAAAAAAAAAAALEAEAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwA/8H//2Q==", getFilefromDataUrl("data:image/jpeg;base64,/9j/4QAiRXhpZgAATU0AKgAAAAgAAQESAAMAAAABAAYAAAAAAAD/2wCEAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAf/AABEIAAEAAgMBEQACEQEDEQH/xABKAAEAAAAAAAAAAAAAAAAAAAALEAEAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwA/8H//2Q==", "test.jpg", Date.now()).then((function(r5) {
        try {
          return i4 = r5, drawFileInCanvas(i4).then((function(r6) {
            try {
              return o4 = r6[1], canvasToFile(o4, i4.type, i4.name, i4.lastModified).then((function(r7) {
                try {
                  return a4 = r7, cleanupCanvasMemory(o4), drawFileInCanvas(a4).then((function(r8) {
                    try {
                      return s4 = r8[0], isAutoOrientationInBrowser.cachedResult = 1 === s4.width && 2 === s4.height, e4(isAutoOrientationInBrowser.cachedResult);
                    } catch (e5) {
                      return t4(e5);
                    }
                  }), t4);
                } catch (e5) {
                  return t4(e5);
                }
              }), t4);
            } catch (e5) {
              return t4(e5);
            }
          }), t4);
        } catch (e5) {
          return t4(e5);
        }
      }), t4));
    }));
  }
  function getExifOrientation(e4) {
    return new Promise(((t4, r4) => {
      const i4 = new CustomFileReader();
      i4.onload = (e5) => {
        const r5 = new DataView(e5.target.result);
        if (65496 != r5.getUint16(0, false)) return t4(-2);
        const i5 = r5.byteLength;
        let o4 = 2;
        for (; o4 < i5; ) {
          if (r5.getUint16(o4 + 2, false) <= 8) return t4(-1);
          const e6 = r5.getUint16(o4, false);
          if (o4 += 2, 65505 == e6) {
            if (1165519206 != r5.getUint32(o4 += 2, false)) return t4(-1);
            const e7 = 18761 == r5.getUint16(o4 += 6, false);
            o4 += r5.getUint32(o4 + 4, e7);
            const i6 = r5.getUint16(o4, e7);
            o4 += 2;
            for (let a4 = 0; a4 < i6; a4++) if (274 == r5.getUint16(o4 + 12 * a4, e7)) return t4(r5.getUint16(o4 + 12 * a4 + 8, e7));
          } else {
            if (65280 != (65280 & e6)) break;
            o4 += r5.getUint16(o4, false);
          }
        }
        return t4(-1);
      }, i4.onerror = (e5) => r4(e5), i4.readAsArrayBuffer(e4);
    }));
  }
  function handleMaxWidthOrHeight(e4, t4) {
    const { width: r4 } = e4, { height: i4 } = e4, { maxWidthOrHeight: o4 } = t4;
    let a4, s4 = e4;
    return isFinite(o4) && (r4 > o4 || i4 > o4) && ([s4, a4] = getNewCanvasAndCtx(r4, i4), r4 > i4 ? (s4.width = o4, s4.height = i4 / r4 * o4) : (s4.width = r4 / i4 * o4, s4.height = o4), a4.drawImage(e4, 0, 0, s4.width, s4.height), cleanupCanvasMemory(e4)), s4;
  }
  function followExifOrientation(e4, t4) {
    const { width: r4 } = e4, { height: i4 } = e4, [o4, a4] = getNewCanvasAndCtx(r4, i4);
    switch (t4 > 4 && t4 < 9 ? (o4.width = i4, o4.height = r4) : (o4.width = r4, o4.height = i4), t4) {
      case 2:
        a4.transform(-1, 0, 0, 1, r4, 0);
        break;
      case 3:
        a4.transform(-1, 0, 0, -1, r4, i4);
        break;
      case 4:
        a4.transform(1, 0, 0, -1, 0, i4);
        break;
      case 5:
        a4.transform(0, 1, 1, 0, 0, 0);
        break;
      case 6:
        a4.transform(0, 1, -1, 0, i4, 0);
        break;
      case 7:
        a4.transform(0, -1, -1, 0, i4, r4);
        break;
      case 8:
        a4.transform(0, -1, 1, 0, 0, r4);
    }
    return a4.drawImage(e4, 0, 0, r4, i4), cleanupCanvasMemory(e4), o4;
  }
  function compress(e4, t4, r4 = 0) {
    return new Promise((function(i4, o4) {
      let a4, s4, f4, l4, c4, u3, h3, d3, A, g2, p3, m2, w2, v3, b3, y3, E, F, _, B;
      function incProgress(e5 = 5) {
        if (t4.signal && t4.signal.aborted) throw t4.signal.reason;
        a4 += e5, t4.onProgress(Math.min(a4, 100));
      }
      function setProgress(e5) {
        if (t4.signal && t4.signal.aborted) throw t4.signal.reason;
        a4 = Math.min(Math.max(e5, a4), 100), t4.onProgress(a4);
      }
      return a4 = r4, s4 = t4.maxIteration || 10, f4 = 1024 * t4.maxSizeMB * 1024, incProgress(), drawFileInCanvas(e4, t4).then(function(r5) {
        try {
          return [, l4] = r5, incProgress(), c4 = handleMaxWidthOrHeight(l4, t4), incProgress(), new Promise((function(r6, i5) {
            var o5;
            if (!(o5 = t4.exifOrientation)) return getExifOrientation(e4).then(function(e5) {
              try {
                return o5 = e5, $If_2.call(this);
              } catch (e6) {
                return i5(e6);
              }
            }.bind(this), i5);
            function $If_2() {
              return r6(o5);
            }
            return $If_2.call(this);
          })).then(function(r6) {
            try {
              return u3 = r6, incProgress(), isAutoOrientationInBrowser().then(function(r7) {
                try {
                  return h3 = r7 ? c4 : followExifOrientation(c4, u3), incProgress(), d3 = t4.initialQuality || 1, A = t4.fileType || e4.type, canvasToFile(h3, A, e4.name, e4.lastModified, d3).then(function(r8) {
                    try {
                      {
                        let $Loop_3 = function() {
                          if (s4-- && (b3 > f4 || b3 > w2)) {
                            let t5, r9;
                            return t5 = B ? 0.95 * _.width : _.width, r9 = B ? 0.95 * _.height : _.height, [E, F] = getNewCanvasAndCtx(t5, r9), F.drawImage(_, 0, 0, t5, r9), d3 *= "image/png" === A ? 0.85 : 0.95, canvasToFile(E, A, e4.name, e4.lastModified, d3).then((function(e5) {
                              try {
                                return y3 = e5, cleanupCanvasMemory(_), _ = E, b3 = y3.size, setProgress(Math.min(99, Math.floor((v3 - b3) / (v3 - f4) * 100))), $Loop_3;
                              } catch (e6) {
                                return o4(e6);
                              }
                            }), o4);
                          }
                          return [1];
                        }, $Loop_3_exit = function() {
                          return cleanupCanvasMemory(_), cleanupCanvasMemory(E), cleanupCanvasMemory(c4), cleanupCanvasMemory(h3), cleanupCanvasMemory(l4), setProgress(100), i4(y3);
                        };
                        if (g2 = r8, incProgress(), p3 = g2.size > f4, m2 = g2.size > e4.size, !p3 && !m2) return setProgress(100), i4(g2);
                        var a5;
                        return w2 = e4.size, v3 = g2.size, b3 = v3, _ = h3, B = !t4.alwaysKeepResolution && p3, (a5 = function(e5) {
                          for (; e5; ) {
                            if (e5.then) return void e5.then(a5, o4);
                            try {
                              if (e5.pop) {
                                if (e5.length) return e5.pop() ? $Loop_3_exit.call(this) : e5;
                                e5 = $Loop_3;
                              } else e5 = e5.call(this);
                            } catch (e6) {
                              return o4(e6);
                            }
                          }
                        }.bind(this))($Loop_3);
                      }
                    } catch (u4) {
                      return o4(u4);
                    }
                  }.bind(this), o4);
                } catch (e5) {
                  return o4(e5);
                }
              }.bind(this), o4);
            } catch (e5) {
              return o4(e5);
            }
          }.bind(this), o4);
        } catch (e5) {
          return o4(e5);
        }
      }.bind(this), o4);
    }));
  }
  var l = "\nlet scriptImported = false\nself.addEventListener('message', async (e) => {\n  const { file, id, imageCompressionLibUrl, options } = e.data\n  options.onProgress = (progress) => self.postMessage({ progress, id })\n  try {\n    if (!scriptImported) {\n      // console.log('[worker] importScripts', imageCompressionLibUrl)\n      self.importScripts(imageCompressionLibUrl)\n      scriptImported = true\n    }\n    // console.log('[worker] self', self)\n    const compressedFile = await imageCompression(file, options)\n    self.postMessage({ file: compressedFile, id })\n  } catch (e) {\n    // console.error('[worker] error', e)\n    self.postMessage({ error: e.message + '\\n' + e.stack, id })\n  }\n})\n";
  var c;
  function compressOnWebWorker(e4, t4) {
    return new Promise(((r4, i4) => {
      c || (c = (function createWorkerScriptURL(e5) {
        const t5 = [];
        return "function" == typeof e5 ? t5.push(`(${e5})()`) : t5.push(e5), URL.createObjectURL(new Blob(t5));
      })(l));
      const o4 = new Worker(c);
      o4.addEventListener("message", (function handler(e5) {
        if (t4.signal && t4.signal.aborted) o4.terminate();
        else if (void 0 === e5.data.progress) {
          if (e5.data.error) return i4(new Error(e5.data.error)), void o4.terminate();
          r4(e5.data.file), o4.terminate();
        } else t4.onProgress(e5.data.progress);
      })), o4.addEventListener("error", i4), t4.signal && t4.signal.addEventListener("abort", (() => {
        i4(t4.signal.reason), o4.terminate();
      })), o4.postMessage({ file: e4, imageCompressionLibUrl: t4.libURL, options: { ...t4, onProgress: void 0, signal: void 0 } });
    }));
  }
  function imageCompression(e4, t4) {
    return new Promise((function(r4, i4) {
      let o4, a4, s4, f4, l4, c4;
      if (o4 = { ...t4 }, s4 = 0, { onProgress: f4 } = o4, o4.maxSizeMB = o4.maxSizeMB || Number.POSITIVE_INFINITY, l4 = "boolean" != typeof o4.useWebWorker || o4.useWebWorker, delete o4.useWebWorker, o4.onProgress = (e5) => {
        s4 = e5, "function" == typeof f4 && f4(s4);
      }, !(e4 instanceof Blob || e4 instanceof CustomFile)) return i4(new Error("The file given is not an instance of Blob or File"));
      if (!/^image/.test(e4.type)) return i4(new Error("The file given is not an image"));
      if (c4 = "undefined" != typeof WorkerGlobalScope && self instanceof WorkerGlobalScope, !l4 || "function" != typeof Worker || c4) return compress(e4, o4).then(function(e5) {
        try {
          return a4 = e5, $If_4.call(this);
        } catch (e6) {
          return i4(e6);
        }
      }.bind(this), i4);
      var u3 = function() {
        try {
          return $If_4.call(this);
        } catch (e5) {
          return i4(e5);
        }
      }.bind(this), $Try_1_Catch = function(t5) {
        try {
          return compress(e4, o4).then((function(e5) {
            try {
              return a4 = e5, u3();
            } catch (e6) {
              return i4(e6);
            }
          }), i4);
        } catch (e5) {
          return i4(e5);
        }
      };
      try {
        return o4.libURL = o4.libURL || "https://cdn.jsdelivr.net/npm/browser-image-compression@2.0.2/dist/browser-image-compression.js", compressOnWebWorker(e4, o4).then((function(e5) {
          try {
            return a4 = e5, u3();
          } catch (e6) {
            return $Try_1_Catch();
          }
        }), $Try_1_Catch);
      } catch (e5) {
        $Try_1_Catch();
      }
      function $If_4() {
        try {
          a4.name = e4.name, a4.lastModified = e4.lastModified;
        } catch (e5) {
        }
        try {
          o4.preserveExif && "image/jpeg" === e4.type && (!o4.fileType || o4.fileType && o4.fileType === e4.type) && (a4 = copyExifWithoutOrientation(e4, a4));
        } catch (e5) {
        }
        return r4(a4);
      }
    }));
  }
  imageCompression.getDataUrlFromFile = getDataUrlFromFile, imageCompression.getFilefromDataUrl = getFilefromDataUrl, imageCompression.loadImage = loadImage, imageCompression.drawImageInCanvas = drawImageInCanvas, imageCompression.drawFileInCanvas = drawFileInCanvas, imageCompression.canvasToFile = canvasToFile, imageCompression.getExifOrientation = getExifOrientation, imageCompression.handleMaxWidthOrHeight = handleMaxWidthOrHeight, imageCompression.followExifOrientation = followExifOrientation, imageCompression.cleanupCanvasMemory = cleanupCanvasMemory, imageCompression.isAutoOrientationInBrowser = isAutoOrientationInBrowser, imageCompression.approximateBelowMaximumCanvasSizeOfBrowser = approximateBelowMaximumCanvasSizeOfBrowser, imageCompression.copyExifWithoutOrientation = copyExifWithoutOrientation, imageCompression.getBrowserName = getBrowserName, imageCompression.version = "2.0.2";

  // src/common/utils.ts
  var browser;
  if (browser == void 0) {
    browser = chrome;
  }
  function getByPath(object, path) {
    if (!path) {
      return object;
    }
    let ob = object;
    for (let node of path.split(".")) {
      ob = ob[node];
      if (ob === void 0) {
        throw `getByPath: ${node} did not exist in path ${path}`;
      }
    }
    return ob;
  }
  function setByPath(object, path, value) {
    let ob = object;
    const pathSplit = path.split(".");
    for (let i4 = 0; i4 < pathSplit.length - 1; i4++) {
      ob = ob[pathSplit[i4]];
      if (ob === void 0) {
        throw `setByPath: ${pathSplit[i4]} did not exist in path ${path}`;
      }
    }
    ob[pathSplit[pathSplit.length - 1]] = value;
  }
  function fillObjectWithDefaults(object, defaults) {
    if (!object) {
      object = {};
    }
    for (const key of Object.keys(defaults)) {
      if (typeof defaults[key] === "object" && !Array.isArray(defaults[key]) && defaults[key] !== null) {
        object[key] = fillObjectWithDefaults(object[key], defaults[key]);
      }
      if (object[key] === void 0) {
        object[key] = defaults[key];
      }
    }
    return object;
  }
  var FNV_PRIME = 0x0100000001b3n;
  var FNV_OFFSET = 0xcbf29ce484222325n;
  function fnv1aHash(byteArray) {
    let hash = FNV_OFFSET;
    for (let i4 = 0; i4 < byteArray.length; i4++) {
      hash ^= BigInt(byteArray[i4]);
      hash = BigInt.asUintN(64, hash * FNV_PRIME);
    }
    return hash.toString();
  }
  function releaseOf(version) {
    if (!version) return null;
    const [major, minor] = version.split(".");
    if (!major) return null;
    return major + "." + (minor ?? "0");
  }

  // src/background-scripts/api-background-script.ts
  async function fetchWeatherData(location2) {
    const apiKey = "2b6f9b6dbe5064dd770f29d4b229a22c";
    try {
      const response = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?q=${location2}&appid=${apiKey}&units=metric`
      );
      const data = await response.json();
      return data;
    } catch (error) {
      console.error("Error fetching Weather data:", error);
      return {
        cod: 69,
        message: "error code for internal use"
      };
    }
  }
  async function fetchDelijnData(apiUrl) {
    const apiKey = "ddb68605719d4bb8b6444b6871cefc7a";
    try {
      const response = await fetch(apiUrl, {
        headers: { "Ocp-Apim-Subscription-Key": apiKey }
      });
      const data = await response.json();
      return data;
    } catch (error) {
      console.error("Error fetching Delijn data:", error);
    }
  }
  async function fetchIRailData(apiUrl) {
    try {
      const url = new URL(apiUrl);
      if (url.protocol !== "https:" || url.hostname !== "api.irail.be") {
        throw new Error("Invalid iRail URL");
      }
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error("Error fetching iRail data:", error);
      return null;
    }
  }

  // src/background-scripts/json-loader.ts
  async function loadJSON(path) {
    const url = browser.runtime.getURL(path);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to load JSON: ${path}`);
    }
    return await response.json();
  }

  // node_modules/colord/index.mjs
  var r2 = { grad: 0.9, turn: 360, rad: 360 / (2 * Math.PI) };
  var t2 = function(r4) {
    return "string" == typeof r4 ? r4.length > 0 : "number" == typeof r4;
  };
  var n = function(r4, t4, n3) {
    return void 0 === t4 && (t4 = 0), void 0 === n3 && (n3 = Math.pow(10, t4)), Math.round(n3 * r4) / n3 + 0;
  };
  var e2 = function(r4, t4, n3) {
    return void 0 === t4 && (t4 = 0), void 0 === n3 && (n3 = 1), r4 > n3 ? n3 : r4 > t4 ? r4 : t4;
  };
  var u = function(r4) {
    return (r4 = isFinite(r4) ? r4 % 360 : 0) > 0 ? r4 : r4 + 360;
  };
  var a2 = function(r4) {
    return { r: e2(r4.r, 0, 255), g: e2(r4.g, 0, 255), b: e2(r4.b, 0, 255), a: e2(r4.a) };
  };
  var o2 = function(r4) {
    return { r: n(r4.r), g: n(r4.g), b: n(r4.b), a: n(r4.a, 3) };
  };
  var i2 = /^#([0-9a-f]{3,8})$/i;
  var s2 = function(r4) {
    var t4 = r4.toString(16);
    return t4.length < 2 ? "0" + t4 : t4;
  };
  var h = function(r4) {
    var t4 = r4.r, n3 = r4.g, e4 = r4.b, u3 = r4.a, a4 = Math.max(t4, n3, e4), o4 = a4 - Math.min(t4, n3, e4), i4 = o4 ? a4 === t4 ? (n3 - e4) / o4 : a4 === n3 ? 2 + (e4 - t4) / o4 : 4 + (t4 - n3) / o4 : 0;
    return { h: 60 * (i4 < 0 ? i4 + 6 : i4), s: a4 ? o4 / a4 * 100 : 0, v: a4 / 255 * 100, a: u3 };
  };
  var b = function(r4) {
    var t4 = r4.h, n3 = r4.s, e4 = r4.v, u3 = r4.a;
    t4 = t4 / 360 * 6, n3 /= 100, e4 /= 100;
    var a4 = Math.floor(t4), o4 = e4 * (1 - n3), i4 = e4 * (1 - (t4 - a4) * n3), s4 = e4 * (1 - (1 - t4 + a4) * n3), h3 = a4 % 6;
    return { r: 255 * [e4, i4, o4, o4, s4, e4][h3], g: 255 * [s4, e4, e4, i4, o4, o4][h3], b: 255 * [o4, o4, s4, e4, e4, i4][h3], a: u3 };
  };
  var g = function(r4) {
    return { h: u(r4.h), s: e2(r4.s, 0, 100), l: e2(r4.l, 0, 100), a: e2(r4.a) };
  };
  var d = function(r4) {
    return { h: n(r4.h), s: n(r4.s), l: n(r4.l), a: n(r4.a, 3) };
  };
  var f2 = function(r4) {
    return b((n3 = (t4 = r4).s, { h: t4.h, s: (n3 *= ((e4 = t4.l) < 50 ? e4 : 100 - e4) / 100) > 0 ? 2 * n3 / (e4 + n3) * 100 : 0, v: e4 + n3, a: t4.a }));
    var t4, n3, e4;
  };
  var c2 = function(r4) {
    return { h: (t4 = h(r4)).h, s: (u3 = (200 - (n3 = t4.s)) * (e4 = t4.v) / 100) > 0 && u3 < 200 ? n3 * e4 / 100 / (u3 <= 100 ? u3 : 200 - u3) * 100 : 0, l: u3 / 2, a: t4.a };
    var t4, n3, e4, u3;
  };
  var l2 = /^hsla?\(\s*([+-]?\d*\.?\d+)(deg|rad|grad|turn)?\s*,\s*([+-]?\d*\.?\d+)%\s*,\s*([+-]?\d*\.?\d+)%\s*(?:,\s*([+-]?\d*\.?\d+)(%)?\s*)?\)$/i;
  var p = /^hsla?\(\s*([+-]?\d*\.?\d+)(deg|rad|grad|turn)?\s+([+-]?\d*\.?\d+)%\s+([+-]?\d*\.?\d+)%\s*(?:\/\s*([+-]?\d*\.?\d+)(%)?\s*)?\)$/i;
  var v = /^rgba?\(\s*([+-]?\d*\.?\d+)(%)?\s*,\s*([+-]?\d*\.?\d+)(%)?\s*,\s*([+-]?\d*\.?\d+)(%)?\s*(?:,\s*([+-]?\d*\.?\d+)(%)?\s*)?\)$/i;
  var m = /^rgba?\(\s*([+-]?\d*\.?\d+)(%)?\s+([+-]?\d*\.?\d+)(%)?\s+([+-]?\d*\.?\d+)(%)?\s*(?:\/\s*([+-]?\d*\.?\d+)(%)?\s*)?\)$/i;
  var y = { string: [[function(r4) {
    var t4 = i2.exec(r4);
    return t4 ? (r4 = t4[1]).length <= 4 ? { r: parseInt(r4[0] + r4[0], 16), g: parseInt(r4[1] + r4[1], 16), b: parseInt(r4[2] + r4[2], 16), a: 4 === r4.length ? n(parseInt(r4[3] + r4[3], 16) / 255, 2) : 1 } : 6 === r4.length || 8 === r4.length ? { r: parseInt(r4.substr(0, 2), 16), g: parseInt(r4.substr(2, 2), 16), b: parseInt(r4.substr(4, 2), 16), a: 8 === r4.length ? n(parseInt(r4.substr(6, 2), 16) / 255, 2) : 1 } : null : null;
  }, "hex"], [function(r4) {
    var t4 = v.exec(r4) || m.exec(r4);
    return t4 ? t4[2] !== t4[4] || t4[4] !== t4[6] ? null : a2({ r: Number(t4[1]) / (t4[2] ? 100 / 255 : 1), g: Number(t4[3]) / (t4[4] ? 100 / 255 : 1), b: Number(t4[5]) / (t4[6] ? 100 / 255 : 1), a: void 0 === t4[7] ? 1 : Number(t4[7]) / (t4[8] ? 100 : 1) }) : null;
  }, "rgb"], [function(t4) {
    var n3 = l2.exec(t4) || p.exec(t4);
    if (!n3) return null;
    var e4, u3, a4 = g({ h: (e4 = n3[1], u3 = n3[2], void 0 === u3 && (u3 = "deg"), Number(e4) * (r2[u3] || 1)), s: Number(n3[3]), l: Number(n3[4]), a: void 0 === n3[5] ? 1 : Number(n3[5]) / (n3[6] ? 100 : 1) });
    return f2(a4);
  }, "hsl"]], object: [[function(r4) {
    var n3 = r4.r, e4 = r4.g, u3 = r4.b, o4 = r4.a, i4 = void 0 === o4 ? 1 : o4;
    return t2(n3) && t2(e4) && t2(u3) ? a2({ r: Number(n3), g: Number(e4), b: Number(u3), a: Number(i4) }) : null;
  }, "rgb"], [function(r4) {
    var n3 = r4.h, e4 = r4.s, u3 = r4.l, a4 = r4.a, o4 = void 0 === a4 ? 1 : a4;
    if (!t2(n3) || !t2(e4) || !t2(u3)) return null;
    var i4 = g({ h: Number(n3), s: Number(e4), l: Number(u3), a: Number(o4) });
    return f2(i4);
  }, "hsl"], [function(r4) {
    var n3 = r4.h, a4 = r4.s, o4 = r4.v, i4 = r4.a, s4 = void 0 === i4 ? 1 : i4;
    if (!t2(n3) || !t2(a4) || !t2(o4)) return null;
    var h3 = (function(r5) {
      return { h: u(r5.h), s: e2(r5.s, 0, 100), v: e2(r5.v, 0, 100), a: e2(r5.a) };
    })({ h: Number(n3), s: Number(a4), v: Number(o4), a: Number(s4) });
    return b(h3);
  }, "hsv"]] };
  var N = function(r4, t4) {
    for (var n3 = 0; n3 < t4.length; n3++) {
      var e4 = t4[n3][0](r4);
      if (e4) return [e4, t4[n3][1]];
    }
    return [null, void 0];
  };
  var x = function(r4) {
    return "string" == typeof r4 ? N(r4.trim(), y.string) : "object" == typeof r4 && null !== r4 ? N(r4, y.object) : [null, void 0];
  };
  var M = function(r4, t4) {
    var n3 = c2(r4);
    return { h: n3.h, s: e2(n3.s + 100 * t4, 0, 100), l: n3.l, a: n3.a };
  };
  var H = function(r4) {
    return (299 * r4.r + 587 * r4.g + 114 * r4.b) / 1e3 / 255;
  };
  var $ = function(r4, t4) {
    var n3 = c2(r4);
    return { h: n3.h, s: n3.s, l: e2(n3.l + 100 * t4, 0, 100), a: n3.a };
  };
  var j = (function() {
    function r4(r5) {
      this.parsed = x(r5)[0], this.rgba = this.parsed || { r: 0, g: 0, b: 0, a: 1 };
    }
    return r4.prototype.isValid = function() {
      return null !== this.parsed;
    }, r4.prototype.brightness = function() {
      return n(H(this.rgba), 2);
    }, r4.prototype.isDark = function() {
      return H(this.rgba) < 0.5;
    }, r4.prototype.isLight = function() {
      return H(this.rgba) >= 0.5;
    }, r4.prototype.toHex = function() {
      return r5 = o2(this.rgba), t4 = r5.r, e4 = r5.g, u3 = r5.b, i4 = (a4 = r5.a) < 1 ? s2(n(255 * a4)) : "", "#" + s2(t4) + s2(e4) + s2(u3) + i4;
      var r5, t4, e4, u3, a4, i4;
    }, r4.prototype.toRgb = function() {
      return o2(this.rgba);
    }, r4.prototype.toRgbString = function() {
      return r5 = o2(this.rgba), t4 = r5.r, n3 = r5.g, e4 = r5.b, (u3 = r5.a) < 1 ? "rgba(" + t4 + ", " + n3 + ", " + e4 + ", " + u3 + ")" : "rgb(" + t4 + ", " + n3 + ", " + e4 + ")";
      var r5, t4, n3, e4, u3;
    }, r4.prototype.toHsl = function() {
      return d(c2(this.rgba));
    }, r4.prototype.toHslString = function() {
      return r5 = d(c2(this.rgba)), t4 = r5.h, n3 = r5.s, e4 = r5.l, (u3 = r5.a) < 1 ? "hsla(" + t4 + ", " + n3 + "%, " + e4 + "%, " + u3 + ")" : "hsl(" + t4 + ", " + n3 + "%, " + e4 + "%)";
      var r5, t4, n3, e4, u3;
    }, r4.prototype.toHsv = function() {
      return r5 = h(this.rgba), { h: n(r5.h), s: n(r5.s), v: n(r5.v), a: n(r5.a, 3) };
      var r5;
    }, r4.prototype.invert = function() {
      return w({ r: 255 - (r5 = this.rgba).r, g: 255 - r5.g, b: 255 - r5.b, a: r5.a });
      var r5;
    }, r4.prototype.saturate = function(r5) {
      return void 0 === r5 && (r5 = 0.1), w(M(this.rgba, r5));
    }, r4.prototype.desaturate = function(r5) {
      return void 0 === r5 && (r5 = 0.1), w(M(this.rgba, -r5));
    }, r4.prototype.grayscale = function() {
      return w(M(this.rgba, -1));
    }, r4.prototype.lighten = function(r5) {
      return void 0 === r5 && (r5 = 0.1), w($(this.rgba, r5));
    }, r4.prototype.darken = function(r5) {
      return void 0 === r5 && (r5 = 0.1), w($(this.rgba, -r5));
    }, r4.prototype.rotate = function(r5) {
      return void 0 === r5 && (r5 = 15), this.hue(this.hue() + r5);
    }, r4.prototype.alpha = function(r5) {
      return "number" == typeof r5 ? w({ r: (t4 = this.rgba).r, g: t4.g, b: t4.b, a: r5 }) : n(this.rgba.a, 3);
      var t4;
    }, r4.prototype.hue = function(r5) {
      var t4 = c2(this.rgba);
      return "number" == typeof r5 ? w({ h: r5, s: t4.s, l: t4.l, a: t4.a }) : n(t4.h);
    }, r4.prototype.isEqual = function(r5) {
      return this.toHex() === w(r5).toHex();
    }, r4;
  })();
  var w = function(r4) {
    return r4 instanceof j ? r4 : new j(r4);
  };
  var S = [];
  var k = function(r4) {
    r4.forEach(function(r5) {
      S.indexOf(r5) < 0 && (r5(j, y), S.push(r5));
    });
  };

  // node_modules/colord/plugins/lch.mjs
  var r3 = { grad: 0.9, turn: 360, rad: 360 / (2 * Math.PI) };
  var t3 = function(r4) {
    return "string" == typeof r4 ? r4.length > 0 : "number" == typeof r4;
  };
  var a3 = function(r4, t4, a4) {
    return void 0 === t4 && (t4 = 0), void 0 === a4 && (a4 = Math.pow(10, t4)), Math.round(a4 * r4) / a4 + 0;
  };
  var n2 = function(r4, t4, a4) {
    return void 0 === t4 && (t4 = 0), void 0 === a4 && (a4 = 1), r4 > a4 ? a4 : r4 > t4 ? r4 : t4;
  };
  var u2 = function(r4) {
    var t4 = r4 / 255;
    return t4 < 0.04045 ? t4 / 12.92 : Math.pow((t4 + 0.055) / 1.055, 2.4);
  };
  var h2 = function(r4) {
    return 255 * (r4 > 31308e-7 ? 1.055 * Math.pow(r4, 1 / 2.4) - 0.055 : 12.92 * r4);
  };
  var o3 = 96.422;
  var e3 = 100;
  var c3 = 82.521;
  var i3 = function(r4) {
    var t4, a4, u3 = { x: 0.9555766 * (t4 = r4).x + -0.0230393 * t4.y + 0.0631636 * t4.z, y: -0.0282895 * t4.x + 1.0099416 * t4.y + 0.0210077 * t4.z, z: 0.0122982 * t4.x + -0.020483 * t4.y + 1.3299098 * t4.z };
    return a4 = { r: h2(0.032404542 * u3.x - 0.015371385 * u3.y - 4985314e-9 * u3.z), g: h2(-969266e-8 * u3.x + 0.018760108 * u3.y + 41556e-8 * u3.z), b: h2(556434e-9 * u3.x - 2040259e-9 * u3.y + 0.010572252 * u3.z), a: r4.a }, { r: n2(a4.r, 0, 255), g: n2(a4.g, 0, 255), b: n2(a4.b, 0, 255), a: n2(a4.a) };
  };
  var l3 = function(r4) {
    var t4 = u2(r4.r), a4 = u2(r4.g), h3 = u2(r4.b);
    return (function(r5) {
      return { x: n2(r5.x, 0, o3), y: n2(r5.y, 0, e3), z: n2(r5.z, 0, c3), a: n2(r5.a) };
    })((function(r5) {
      return { x: 1.0478112 * r5.x + 0.0228866 * r5.y + -0.050127 * r5.z, y: 0.0295424 * r5.x + 0.9904844 * r5.y + -0.0170491 * r5.z, z: -92345e-7 * r5.x + 0.0150436 * r5.y + 0.7521316 * r5.z, a: r5.a };
    })({ x: 100 * (0.4124564 * t4 + 0.3575761 * a4 + 0.1804375 * h3), y: 100 * (0.2126729 * t4 + 0.7151522 * a4 + 0.072175 * h3), z: 100 * (0.0193339 * t4 + 0.119192 * a4 + 0.9503041 * h3), a: r4.a }));
  };
  var f3 = 216 / 24389;
  var b2 = 24389 / 27;
  var d2 = function(r4) {
    return { l: n2(r4.l, 0, 100), c: r4.c, h: (t4 = r4.h, (t4 = isFinite(t4) ? t4 % 360 : 0) > 0 ? t4 : t4 + 360), a: r4.a };
    var t4;
  };
  var p2 = function(r4) {
    return { l: a3(r4.l, 2), c: a3(r4.c, 2), h: a3(r4.h, 2), a: a3(r4.a, 3) };
  };
  var v2 = function(r4) {
    var a4 = r4.l, n3 = r4.c, u3 = r4.h, h3 = r4.a, o4 = void 0 === h3 ? 1 : h3;
    if (!t3(a4) || !t3(n3) || !t3(u3)) return null;
    var e4 = d2({ l: Number(a4), c: Number(n3), h: Number(u3), a: Number(o4) });
    return M2(e4);
  };
  var y2 = function(r4) {
    var t4 = (function(r5) {
      var t5 = l3(r5), a4 = t5.x / o3, n4 = t5.y / e3, u4 = t5.z / c3;
      return a4 = a4 > f3 ? Math.cbrt(a4) : (b2 * a4 + 16) / 116, { l: 116 * (n4 = n4 > f3 ? Math.cbrt(n4) : (b2 * n4 + 16) / 116) - 16, a: 500 * (a4 - n4), b: 200 * (n4 - (u4 = u4 > f3 ? Math.cbrt(u4) : (b2 * u4 + 16) / 116)), alpha: t5.a };
    })(r4), n3 = a3(t4.a, 3), u3 = a3(t4.b, 3), h3 = Math.atan2(u3, n3) / Math.PI * 180;
    return { l: t4.l, c: Math.sqrt(n3 * n3 + u3 * u3), h: h3 < 0 ? h3 + 360 : h3, a: t4.alpha };
  };
  var M2 = function(r4) {
    return t4 = { l: r4.l, a: r4.c * Math.cos(r4.h * Math.PI / 180), b: r4.c * Math.sin(r4.h * Math.PI / 180), alpha: r4.a }, n3 = t4.a / 500 + (a4 = (t4.l + 16) / 116), u3 = a4 - t4.b / 200, i3({ x: (Math.pow(n3, 3) > f3 ? Math.pow(n3, 3) : (116 * n3 - 16) / b2) * o3, y: (t4.l > 8 ? Math.pow((t4.l + 16) / 116, 3) : t4.l / b2) * e3, z: (Math.pow(u3, 3) > f3 ? Math.pow(u3, 3) : (116 * u3 - 16) / b2) * c3, a: t4.alpha });
    var t4, a4, n3, u3;
  };
  var x2 = /^lch\(\s*([+-]?\d*\.?\d+)%\s+([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)(deg|rad|grad|turn)?\s*(?:\/\s*([+-]?\d*\.?\d+)(%)?\s*)?\)$/i;
  var s3 = function(t4) {
    var a4 = x2.exec(t4);
    if (!a4) return null;
    var n3, u3, h3 = d2({ l: Number(a4[1]), c: Number(a4[2]), h: (n3 = a4[3], u3 = a4[4], void 0 === u3 && (u3 = "deg"), Number(n3) * (r3[u3] || 1)), a: void 0 === a4[5] ? 1 : Number(a4[5]) / (a4[6] ? 100 : 1) });
    return M2(h3);
  };
  function lch_default(r4, t4) {
    r4.prototype.toLch = function() {
      return p2(y2(this.rgba));
    }, r4.prototype.toLchString = function() {
      return r5 = p2(y2(this.rgba)), t5 = r5.l, a4 = r5.c, n3 = r5.h, (u3 = r5.a) < 1 ? "lch(" + t5 + "% " + a4 + " " + n3 + " / " + u3 + ")" : "lch(" + t5 + "% " + a4 + " " + n3 + ")";
      var r5, t5, a4, n3, u3;
    }, t4.string.push([s3, "lch"]), t4.object.push([v2, "lch"]);
  }

  // src/common/theme-file.ts
  k([lch_default]);
  var MAX_THEME_FILE_SIZE = 20 * 1024 * 1024;
  var defaultColors = {
    "--color-accent": "#4a9eff",
    "--color-text": "#e0e0e0",
    "--color-base00": "#1a1a1a",
    "--color-base01": "#2a2a2a",
    "--color-base02": "#3a3a3a",
    "--color-base03": "#5a5a5a"
  };
  function isValidColor(value) {
    return typeof value === "string" && value.length <= 100 && w(value).isValid();
  }
  function repairThemeColors(colors) {
    const result = {};
    for (const key of Object.keys(defaultColors)) {
      const color = colors[key];
      result[key] = isValidColor(color) ? color : defaultColors[key];
    }
    const text = w(result["--color-text"]);
    const base00 = w(result["--color-base00"]);
    const derived = {
      "--color-splashtext": text.toHex(),
      "--darken-background": base00.alpha(0.3).toHex(),
      "--color-homepage-sidebars-bg": base00.alpha(0.1).toHex()
    };
    for (const key of Object.keys(derived)) {
      const color = colors[key];
      result[key] = isValidColor(color) ? color : derived[key];
    }
    return result;
  }
  function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
  function validateThemeFile(value) {
    if (!isRecord(value) || value["format"] !== "smpp-theme" || value["version"] !== 1) {
      throw new Error("Bestand of versie wordt niet ondersteund.");
    }
    const theme = value["theme"];
    if (!isRecord(theme) || typeof theme["displayName"] !== "string" || !theme["displayName"].trim() || theme["displayName"].length > 200 || !isRecord(theme["cssProperties"])) {
      throw new Error("Invalid theme name or colors.");
    }
    const cssProperties = repairThemeColors(theme["cssProperties"]);
    let background = null;
    if (value["background"] != null) {
      const image = value["background"];
      if (!isRecord(image) || typeof image["imageData"] !== "string" || image["imageData"].length > MAX_THEME_FILE_SIZE || !/^data:image\/(png|jpeg|webp|gif|avif|bmp|x-icon);base64,[A-Za-z0-9+/]+={0,2}$/.test(
        image["imageData"]
      )) {
        throw new Error("De achtergrond moet een ingesloten afbeelding zijn.");
      }
      background = {
        metaData: { type: "file", link: "Imported background" },
        imageData: image["imageData"]
      };
    }
    return {
      format: "smpp-theme",
      version: 1,
      theme: { displayName: theme["displayName"].trim(), cssProperties },
      background
    };
  }

  // src/background-scripts/storage-cache.ts
  var StorageCache = class {
    constructor(keys, load) {
      this.load = load;
      browser.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && keys.some((key) => key in changes)) {
          this.invalidate();
        }
      });
    }
    load;
    #value;
    invalidate() {
      this.#value = void 0;
    }
    get() {
      if (!this.#value) {
        const value = this.load();
        this.#value = value;
        value.catch(() => {
          if (this.#value === value) this.#value = void 0;
        });
      }
      return this.#value;
    }
  };

  // src/background-scripts/themes.ts
  var nativeThemes;
  var categories;
  async function getAllThemes() {
    if (!nativeThemes) {
      nativeThemes = await loadJSON(
        "background-scripts/data/themes.json"
      );
    }
    let customThemes = await getAllCustomThemes();
    let themes = { ...nativeThemes, ...customThemes };
    return themes;
  }
  async function getThemeCategories(includeHidden = false) {
    let allCategories = await getAllThemeCategories();
    if (!includeHidden) {
      const { hidden, ...rest } = allCategories;
      allCategories = rest;
    }
    return allCategories;
  }
  async function getAllThemeCategories() {
    if (!categories) {
      categories = await loadJSON(
        "background-scripts/data/theme-categories.json"
      );
    }
    categories["quickSettings"] = await getQuickSettingsThemes();
    categories["custom"] = await getCustomCategory();
    return categories;
  }
  async function getFirstThemeInCategory(category, includeHidden) {
    let themeNames = await getThemeCategory(category);
    if (!themeNames) {
      return "error";
    }
    if (!includeHidden) {
      let hiddenThemeKeys = await getThemeCategory("hidden");
      themeNames = themeNames.filter(
        (themeKey) => !hiddenThemeKeys.includes(themeKey)
      );
    }
    if (!themeNames[0]) return "error";
    return themeNames[0];
  }
  async function getQuickSettingsThemes() {
    let data = await getSettingsData();
    return data.appearance.quickSettingsThemes;
  }
  async function getThemeCategory(category) {
    let categories2 = await getAllThemeCategories();
    return categories2[category];
  }
  async function getThemes(categorynames = ["all"], includeHidden = false, mustMatchAllCategories = false) {
    let themes = await getAllThemes();
    if (categorynames.includes("all")) return themes;
    const categories2 = await Promise.all(
      categorynames.map(
        (category) => getThemeCategory(category)
      )
    );
    const allThemeNames = categories2.flat();
    let allowedThemeNames;
    if (mustMatchAllCategories) {
      allowedThemeNames = allThemeNames.filter(
        (themeName) => categories2.every((cat) => cat.includes(themeName))
      );
    } else {
      allowedThemeNames = allThemeNames;
    }
    if (!includeHidden) {
      let hiddenThemeKeys = await getThemeCategory("hidden");
      allowedThemeNames = allowedThemeNames.filter(
        (themeKey) => !hiddenThemeKeys.includes(themeKey)
      );
    }
    const filteredThemes = Object.fromEntries(
      Object.entries(themes).filter(([key]) => allowedThemeNames.includes(key))
    );
    return filteredThemes;
  }
  async function getTheme(name) {
    let allThemes = await getAllThemes();
    let theme = allThemes[name];
    if (theme != void 0) {
      return theme;
    } else {
      console.error(`Invalid theme requested:"${name}", sent "error" theme`);
      return allThemes["error"];
    }
  }
  async function getSharedThemeId(shareId) {
    const cache = await loadThemeShareCache();
    for (let [theme, themeShareId] of Object.entries(cache)) {
      if (themeShareId === shareId) {
        return theme;
      }
    }
    return null;
  }
  async function getSharedTheme(shareId) {
    const id = await getSharedThemeId(shareId);
    if (!id) {
      return null;
    }
    return await getTheme(id);
  }
  var customThemesCache = new StorageCache(["customThemes"], async () => {
    const result = await browser.storage.local.get("customThemes");
    return result.customThemes || {};
  });
  async function getAllCustomThemes() {
    return structuredClone(await customThemesCache.get());
  }
  async function getCustomCategory() {
    const customThemes = await getAllCustomThemes();
    let customCategory = Object.keys(customThemes);
    return customCategory;
  }
  async function saveCustomTheme(data, id = void 0) {
    if (id === void 0) id = crypto.randomUUID();
    const customThemes = await getAllCustomThemes();
    customThemes[id] = data;
    await browser.storage.local.set({ customThemes });
    customThemesCache.invalidate();
    return id;
  }
  async function importThemeFile(input) {
    const file = validateThemeFile(input);
    const id = crypto.randomUUID();
    const customThemes = await getAllCustomThemes();
    customThemes[id] = file.theme;
    const update2 = { customThemes };
    if (file.background) {
      const images = (await browser.storage.local.get("images")).images || {};
      images[id] = file.background.metaData;
      update2["images"] = images;
      update2["SMPPImage-" + id] = file.background.imageData;
    }
    await browser.storage.local.set(update2);
    customThemesCache.invalidate();
    return id;
  }
  async function removeCustomTheme(id) {
    await purgeThemeShareCache(id);
    const customThemes = await getAllCustomThemes();
    delete customThemes[id];
    await removeImage(id);
    await removeImage("compressed-" + id);
    let data = await getSettingsData();
    let quickSettingsThemes = data.appearance.quickSettingsThemes.filter(
      (name) => {
        return name != id;
      }
    );
    setByPath(data, "appearance.quickSettingsThemes", quickSettingsThemes);
    await setSettingsData(data);
    await browser.storage.local.set({ customThemes });
    customThemesCache.invalidate();
  }
  async function installTheme(shareId) {
    const resp = await fetch("https://theme.smpp.be/" + shareId, {
      method: "GET",
      headers: {
        "Content-Type": "application/json"
      }
    });
    const json = await resp.json();
    const theme = {
      displayName: json.name,
      cssProperties: json.css
    };
    let id = await saveCustomTheme(theme);
    await updateThemeShareCache(id, shareId);
    const settingsData = await getSettingsData();
    settingsData.appearance.theme = id;
    await setSettingsData(settingsData);
    if (json.img_url) {
      const resp2 = await fetch(json.img_url);
      let filename = "ImportedFile.webp";
      if (json.img_filename && json.img_filename.trim() != "") {
        filename = json.img_filename.trim();
      }
      const base64 = await getBase64FromResponse(resp2);
      if (base64 === null) {
        throw new Error(
          "Failed to fetch img_url returned by the server while trying to create base64."
        );
      }
      const image = {
        metaData: {
          type: "file",
          link: filename
        },
        imageData: base64
      };
      await setImage(id, image);
    }
    return;
  }
  async function fetchAsUnit8Array(url) {
    try {
      const resp = await fetch(url);
      return new Uint8Array(await resp.arrayBuffer());
    } catch (e4) {
      return e4;
    }
  }
  function shareUrlFromShareId(id) {
    return "https://theme.smpp.be/" + id;
  }
  async function loadThemeShareCache() {
    const cache = await browser.storage.local.get("themeShareCache");
    if (!cache.themeShareCache) {
      return {};
    }
    return cache.themeShareCache;
  }
  async function purgeThemeShareCache(themeId) {
    const data = await loadThemeShareCache();
    delete data[themeId];
    await browser.storage.local.set({ themeShareCache: data });
  }
  async function getCachedShareId(themeId) {
    const data = await loadThemeShareCache();
    return data[themeId];
  }
  async function updateThemeShareCache(themeId, shareId) {
    const data = await loadThemeShareCache();
    data[themeId] = shareId;
    await browser.storage.local.set({ themeShareCache: data });
  }
  async function shareTheme(id) {
    const cachedShareId = await getCachedShareId(id);
    if (cachedShareId) {
      return shareUrlFromShareId(cachedShareId);
    }
    let theme = await getTheme(id);
    let image = await getImage(id);
    let hash = null;
    let imageData = null;
    if (image.imageData != "") {
      const data = await fetchAsUnit8Array(image.imageData);
      if (data instanceof Error) {
        throw new Error(
          "Failed to get image data while trying to sharing theme: " + data.message
        );
      }
      imageData = data;
      hash = fnv1aHash(imageData);
    }
    const apiTheme = {
      name: theme.displayName,
      css: theme.cssProperties,
      img_upload_chksum: hash,
      img_filename: image.metaData.link
    };
    const resp = await fetch("https://theme.smpp.be", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(apiTheme)
    });
    if (!resp.ok) {
      return new Error(await resp.text());
    }
    const themeInfo = await resp.json();
    if (themeInfo.needs_img && hash && imageData) {
      const resp2 = await fetch(
        "https://theme.smpp.be/" + themeInfo.id + "/image",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + themeInfo.edit_key
          },
          body: imageData.buffer
        }
      );
      if (!resp2.ok) {
        return new Error(await resp2.text());
      }
    }
    await updateThemeShareCache(id, themeInfo.id);
    return shareUrlFromShareId(themeInfo.id);
  }

  // src/background-scripts/settings.ts
  var settingsTemplate;
  var defaultSettings;
  async function getRawSettingsTemplate() {
    if (!settingsTemplate) {
      settingsTemplate = await loadJSON(
        "background-scripts/data/settings-template.json"
      );
    }
    return settingsTemplate;
  }
  async function getSettingsTemplate() {
    const template = await getRawSettingsTemplate();
    template.appearance.theme = Object.keys(await getThemes());
    return template;
  }
  async function getDefaultSettings() {
    if (!defaultSettings) {
      defaultSettings = await loadJSON(
        "background-scripts/data/default-settings.json"
      );
    }
    return defaultSettings;
  }
  async function loadSettingsData() {
    let data = (await browser.storage.local.get("settingsData")).settingsData;
    data = fillObjectWithDefaults(
      data,
      structuredClone(await getDefaultSettings())
    );
    let categorized = {};
    const template = await getRawSettingsTemplate();
    for (const cat of Object.keys(template)) {
      for (const fieldName of Object.keys(template[cat])) {
        if (!categorized[cat]) {
          categorized[cat] = {};
        }
        Object.assign(categorized[cat], { [fieldName]: data[fieldName] });
      }
    }
    return categorized;
  }
  var settingsCache = new StorageCache(["settingsData"], loadSettingsData);
  function invalidateSettingsCache() {
    settingsCache.invalidate();
  }
  async function getSettingsData() {
    return structuredClone(await settingsCache.get());
  }
  async function setSettingsData(data) {
    const settings = {};
    for (const category of Object.keys(data)) {
      Object.assign(settings, data[category]);
    }
    await browser.storage.local.set({ settingsData: settings });
    invalidateSettingsCache();
  }

  // src/background-scripts/data-background-script.ts
  function getDefaultCustomThemeData() {
    return {
      color_accent: "#a3a2ec",
      color_base00: "#38313a",
      color_base01: "#826882",
      color_base02: "#ac85b7",
      color_base03: "#c78af0",
      color_text: "#ede3e3"
    };
  }
  var defaultPlantData = {};
  async function getDefaultPlantData() {
    if (Object.keys(defaultPlantData).length == 0) {
      defaultPlantData = await loadJSON(
        "background-scripts/data/default-plant-data.json"
      );
    }
    return defaultPlantData;
  }
  async function getPlantAppData() {
    let data = await browser.storage.local.get("plantAppData");
    let plantAppData = data.plantAppData || getDefaultPlantData();
    return plantAppData;
  }
  async function getCustomThemeData() {
    let data = await browser.storage.local.get("customThemeData");
    return data.customThemeData || getDefaultCustomThemeData();
  }
  var fallBackColorData = {};
  async function getFallbackColorData() {
    if (Object.keys(fallBackColorData).length == 0) {
      fallBackColorData = await loadJSON(
        "background-scripts/data/delijn-kleuren.json"
      );
    }
  }
  async function getDelijnColorData() {
    try {
      let data = await browser.storage.local.get("delijnColorData");
      let delijnColorData;
      if (data.delijnColorData?.kleuren != void 0) {
        delijnColorData = data.delijnColorData;
      } else {
        delijnColorData = await fetchDelijnData(
          "https://api.delijn.be/DLKernOpenData/api/v1/kleuren"
        );
      }
      await browser.storage.local.set({
        delijnColorData
      });
      return delijnColorData;
    } catch (error) {
      console.error("Error retrieving Delijn Color Data:", error);
      return getFallbackColorData;
    }
  }
  async function setImage(id, data) {
    const imagesMetaData = (await browser.storage.local.get("images")).images || {};
    imagesMetaData[id] = data.metaData;
    await browser.storage.local.set({ images: imagesMetaData });
    const customId = "SMPPImage-" + id;
    await browser.storage.local.set({ [customId]: data.imageData });
  }
  async function getImage(id) {
    const imagesMetaData = (await browser.storage.local.get("images")).images || {};
    let metaData = imagesMetaData[id];
    if (!metaData)
      return {
        metaData: { type: "default", link: "" },
        imageData: ""
      };
    const customId = "SMPPImage-" + id;
    const image = (await browser.storage.local.get(customId))[customId] || "";
    return {
      metaData,
      imageData: image
    };
  }
  async function removeImage(id) {
    const imagesMetaData = (await browser.storage.local.get("images")).images || {};
    delete imagesMetaData[id];
    const customId = "SMPPImage-" + id;
    await browser.storage.local.remove([customId]);
    await browser.storage.local.set({ images: imagesMetaData });
  }
  async function getBase64FromResponse(response) {
    let blob = await response.blob();
    let base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return base64;
  }
  async function getBase642(link) {
    try {
      let response = await fetch(link);
      if (!response.ok) {
        console.error(
          `Failed to fetch image: ${response.status} ${response.statusText}`
        );
        return null;
      }
      return getBase64FromResponse(response);
    } catch (error) {
      console.error("Error converting image to base64:", error);
      return null;
    }
  }
  async function getFileData(link) {
    try {
      let response = await fetch(link);
      if (!response.ok) return null;
      let blob = await response.blob();
      let arrayBuffer = await blob.arrayBuffer();
      const urlParts = link.split("/");
      const filename = urlParts[urlParts.length - 1] || "image.jpg";
      return {
        arrayBuffer: Array.from(new Uint8Array(arrayBuffer)),
        mimeType: blob.type || "image/jpeg",
        filename
      };
    } catch (error) {
      console.error("Error getting file data:", error);
      return null;
    }
  }
  async function migrateImagesV6() {
    let settings = await getSettingsData();
    let images = (await browser.storage.local.get("images")).images || {};
    if (images["profilePicture"]) {
      let profileImage = {
        metaData: {
          type: images["profilePicture"].type,
          link: images["profilePicture"].link
        },
        imageData: images["profilePicture"].imageData
      };
      delete images["profilePicture"];
      await browser.storage.local.set({ images });
      await setImage("profilePicture", profileImage);
      images = (await browser.storage.local.get("images")).images || {};
    }
    if (images["backgroundImage"]) {
      let backgroundImage = {
        metaData: {
          type: images["backgroundImage"].type,
          link: images["backgroundImage"].link
        },
        imageData: images["backgroundImage"].imageData
      };
      delete images["backgroundImage"];
      await browser.storage.local.set({ images });
      if (backgroundImage.metaData.type == "link") {
        backgroundImage.imageData = await getBase642(
          backgroundImage.metaData.link
        );
        if (backgroundImage.imageData != null) {
          backgroundImage.metaData.type = "file";
        } else {
          backgroundImage.imageData = "";
          backgroundImage.metaData.type = "default";
        }
      }
      await setImage(settings.appearance.theme, backgroundImage);
    }
  }

  // src/background-scripts/style-registration.ts
  var STYLE_SCRIPT_ID = "smpp-style";
  async function getStyleMode() {
    const settings = await getSettingsData();
    return settings["appearance"]?.["smartschoolLook"] ? "classic" : "smpp";
  }
  async function registerStylesheet(mode) {
    const mainScript = browser.runtime.getManifest().content_scripts[0];
    const script = {
      id: STYLE_SCRIPT_ID,
      matches: mainScript.matches,
      excludeMatches: mainScript.exclude_matches,
      css: [`${mode}.css`],
      runAt: "document_start",
      allFrames: true,
      persistAcrossSessions: true,
      matchOriginAsFallback: true
      // equivalent of match_about_blank
    };
    try {
      await browser.scripting.registerContentScripts([script]);
    } catch (err) {
      console.warn("Registering stylesheet failed, retrying with fewer options", err);
      delete script.matchOriginAsFallback;
      delete script.persistAcrossSessions;
      await browser.scripting.registerContentScripts([script]);
    }
  }
  async function doSync() {
    const mode = await getStyleMode();
    const existing = await browser.scripting.getRegisteredContentScripts({
      ids: [STYLE_SCRIPT_ID]
    });
    if (existing.length > 0) {
      if (existing[0].css?.length === 1 && existing[0].css[0] === `${mode}.css`) {
        return;
      }
      await browser.scripting.unregisterContentScripts({ ids: [STYLE_SCRIPT_ID] });
    }
    await registerStylesheet(mode);
    console.log(`Registered ${mode}.css`);
  }
  var queue = Promise.resolve();
  function syncStyleRegistration() {
    queue = queue.then(doSync).catch((err) => console.error("Failed to sync stylesheet registration:", err));
    return queue;
  }
  function initStyleRegistration() {
    syncStyleRegistration();
    browser.runtime.onInstalled.addListener(() => syncStyleRegistration());
    browser.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.settingsData) syncStyleRegistration();
    });
  }

  // src/main-features/quick-menu/usage.ts
  var HALF_LIFE_MS = 30 * 24 * 60 * 6e4;
  function decayedScore(entry, now) {
    if (!entry) return 0;
    const age = Math.max(0, now - entry.time);
    return entry.score * Math.pow(2, -age / HALF_LIFE_MS);
  }

  // src/background-scripts/quick-menu-usage.ts
  var STORAGE_KEY = "quickMenuUsage";
  var MAX_ENTRIES = 200;
  var MIN_SCORE = 0.05;
  var queue2 = Promise.resolve();
  async function getQuickMenuUsage() {
    const stored = (await browser.storage.local.get(STORAGE_KEY))[STORAGE_KEY];
    return { entries: stored?.entries ?? {}, order: stored?.order ?? [] };
  }
  function update(change) {
    const run = queue2.then(async () => {
      const data = await getQuickMenuUsage();
      change(data);
      await browser.storage.local.set({ [STORAGE_KEY]: data });
    });
    queue2 = run.catch(() => void 0);
    return run;
  }
  function recordQuickMenuUse(key) {
    if (typeof key !== "string" || key === "" || key.length > 300) {
      return Promise.resolve();
    }
    return update((data) => {
      const now = Date.now();
      const entries = new Map(Object.entries(data.entries));
      entries.set(key, {
        score: decayedScore(entries.get(key), now) + 1,
        time: now
      });
      data.entries = Object.fromEntries(
        [...entries].filter(([, entry]) => decayedScore(entry, now) >= MIN_SCORE).sort((a4, b3) => decayedScore(b3[1], now) - decayedScore(a4[1], now)).slice(0, MAX_ENTRIES)
      );
    });
  }
  function setQuickMenuOrder(order) {
    if (!Array.isArray(order)) return Promise.resolve();
    return update((data) => {
      data.order = order.filter((key) => typeof key === "string").slice(0, MAX_ENTRIES);
    });
  }

  // src/main-features/achievements/registry.ts
  var achievements = [];
  function isAchievementId(id) {
    return achievements.some((achievement) => achievement.id === id);
  }

  // src/background-scripts/achievements.ts
  var STORAGE_KEY2 = "achievements";
  var queue3 = Promise.resolve();
  function enqueue(task) {
    const run = queue3.then(task);
    queue3 = run.catch(() => void 0);
    return run;
  }
  async function getAchievements() {
    const stored = await browser.storage.local.get(STORAGE_KEY2);
    return stored[STORAGE_KEY2] ?? {};
  }
  function unlockAchievement(id) {
    return enqueue(async () => {
      if (!isAchievementId(id)) throw new Error(`Unknown achievement: ${id}`);
      const unlocked = await getAchievements();
      if (unlocked[id] !== void 0) return false;
      unlocked[id] = Date.now();
      await browser.storage.local.set({ [STORAGE_KEY2]: unlocked });
      return true;
    });
  }
  function resetAchievements() {
    return enqueue(() => browser.storage.local.remove(STORAGE_KEY2));
  }

  // src/background-scripts/update-state.ts
  var STORAGE_KEY3 = "updateState";
  function initUpdateState() {
    browser.runtime.onInstalled.addListener(
      async (details) => {
        if (details.reason !== "update") return;
        const previous = releaseOf(details.previousVersion);
        const current = releaseOf(browser.runtime.getManifest().version);
        if (!previous || previous === current) return;
        await browser.storage.local.set({
          [STORAGE_KEY3]: {
            seenRelease: previous,
            readRelease: previous,
            splashRelease: previous,
            collapsed: false
          }
        });
      }
    );
  }

  // src/background-scripts/index.ts
  initStyleRegistration();
  initUpdateState();
  browser.runtime.onMessage.addListener(
    (message, _sender, sendResponse) => {
      handleMessage(message, sendResponse);
      return true;
    }
  );
  async function handleMessage(message, sendResponse) {
    try {
      if (message.action === "clearLocalStorage") {
        await browser.storage.local.clear();
        invalidateSettingsCache();
        sendResponse({ success: true });
        console.log("Cleared browser storage");
      }
      if (message.action === "importThemeFile") {
        const id = await importThemeFile(message.data);
        sendResponse({ id });
        return;
      }
      if (message.action === "getThemes") {
        let themes = await getThemes(
          message.categories,
          message.includeHidden,
          message.mustMatchAllCategories
        );
        sendResponse(themes);
      }
      if (message.action === "getTheme") {
        let theme = await getTheme(message.name);
        sendResponse(theme);
        console.log(`Theme ${message.name} sent.`);
      }
      if (message.action == "getThemeCategories") {
        let categories2 = await getThemeCategories(message.includeHidden);
        sendResponse(categories2);
        console.log(`Theme categories sent: ${categories2}`);
      }
      if (message.action == "getFirstThemeInCategory") {
        let themeName = await getFirstThemeInCategory(
          message.category,
          message.includeHidden
        );
        sendResponse(themeName);
        console.log(
          `First theme in category ${message.category} sent: ${themeName}`
        );
      }
      if (message.action === "saveCustomTheme") {
        let id = await saveCustomTheme(message.data, message.id);
        sendResponse(id);
        console.log(`Custom theme ${message.id} saved.`);
      }
      if (message.action === "removeCustomTheme") {
        await removeCustomTheme(message.id);
        sendResponse({ success: true });
        console.log(`Theme ${message.id} removed.`);
      }
      if (message.action === "markThemeAsModified") {
        await purgeThemeShareCache(message.name);
        sendResponse({ success: true });
      }
      if (message.action === "getSharedTheme") {
        const theme = await getSharedTheme(message.shareId);
        console.log("sending", theme);
        sendResponse({ theme });
      }
      if (message.action === "installTheme") {
        await installTheme(message.shareId);
        sendResponse({ success: true });
      }
      if (message.action === "shareTheme") {
        const output = await shareTheme(message.name);
        if (typeof output == "string") {
          console.log(`Theme ${message.name} was shared (url: ${output})`);
          sendResponse({ shareUrl: output });
        } else {
          sendResponse({ humanError: output.message });
        }
      }
      if (message.action === "setImage") {
        await setImage(message.id, message.data);
        sendResponse({ success: true });
        console.log(`Image with id:${message.id} saved.`);
      }
      if (message.action === "getImage") {
        const image = await getImage(message.id);
        sendResponse(image || null);
        console.log(`Image with id:${message.id} sent.`);
      }
      if (message.action === "removeImage") {
        await removeImage(message.id);
        sendResponse({ success: true });
      }
      if (message.action === "getBase64") {
        const base64 = await getBase642(message.link);
        sendResponse(base64 || null);
        console.log(`Image with link:${message.link} converted to base64.`);
      }
      if (message.action === "getFileData") {
        const file = await getFileData(message.link);
        sendResponse(file || null);
        console.log(`Image with link:${message.link} converted to Data.`);
      }
      if (message.action === "fetchWeatherData") {
        const weatherData = await fetchWeatherData(message.location);
        sendResponse(weatherData);
        console.log("Weather data fetched and sent.");
      }
      if (message.action === "fetchDelijnData") {
        const delijnData = await fetchDelijnData(message.url);
        sendResponse(delijnData);
        console.log("Delijn appdata fetched and sent.");
      }
      if (message.action === "fetchIRailData") {
        const iRailData = await fetchIRailData(message.url);
        sendResponse(iRailData);
        console.log("iRail data fetched and sent.");
      }
      if (message.action === "getDelijnColorData") {
        let delijnColorData = await getDelijnColorData();
        sendResponse(delijnColorData);
        console.log("Delijn color data fetched and sent.");
      }
      if (message.action === "setPlantAppData") {
        await browser.storage.local.set({ plantAppData: message.data });
        sendResponse({ success: true });
      }
      if (message.action === "getPlantAppData") {
        const plantAppData = await getPlantAppData();
        sendResponse(plantAppData);
        console.log("Plant appdata sent.");
      }
      if (message.action === "setSetting") {
        const settingsData = await getSettingsData();
        setByPath(settingsData, message.name, message.data);
        await setSettingsData(settingsData);
        await syncStyleRegistration();
        sendResponse({ success: true });
      }
      if (message.action === "getSetting") {
        const settingsData = await getSettingsData();
        sendResponse(getByPath(settingsData, message.name));
        console.log("Setting " + message.name + "sent");
      }
      if (message.action === "setSettingsData") {
        await setSettingsData(message.data);
        await syncStyleRegistration();
        sendResponse({ success: true });
        console.log("Settings data saved.");
      }
      if (message.action === "getSettingsData") {
        let settingsData = await getSettingsData();
        sendResponse(settingsData);
      }
      if (message.action === "getSettingsTemplate") {
        const settingsTemplate2 = await getSettingsTemplate();
        sendResponse(getByPath(settingsTemplate2, message.name));
        console.log("Settings options sent.");
      }
      if (message.action === "getUpdateState") {
        const stored = await browser.storage.local.get("updateState");
        sendResponse(stored.updateState ?? null);
      }
      if (message.action === "setUpdateState") {
        await browser.storage.local.set({ updateState: message.state });
        sendResponse({ success: true });
      }
      if (message.action === "getQuickMenuUsage") {
        sendResponse(await getQuickMenuUsage());
      }
      if (message.action === "recordQuickMenuUse") {
        await recordQuickMenuUse(message.key);
        sendResponse({ success: true });
      }
      if (message.action === "setQuickMenuOrder") {
        await setQuickMenuOrder(message.order);
        sendResponse({ success: true });
      }
      if (message.action === "getAchievements") {
        sendResponse(await getAchievements());
      }
      if (message.action === "unlockAchievement") {
        sendResponse({ unlocked: await unlockAchievement(message.id) });
      }
      if (message.action === "resetAchievements") {
        await resetAchievements();
        sendResponse({ success: true });
      }
      if (message.action === "getWidgetLayout") {
        console.log("Loading widget layout...");
        const data = await browser.storage.local.get("widgets");
        sendResponse(data.widgets);
      }
      if (message.action === "setWidgetLayout") {
        console.log("Saving widget layout...");
        await browser.storage.local.set({ widgets: message.layout });
        sendResponse({ success: true });
      }
      if (message.action === "getWidgetData") {
        console.log("Loading widget data...");
        const widgetId = "Game." + message.widget;
        let data = await browser.storage.local.get(widgetId);
        data = data[widgetId];
        sendResponse(data);
      }
      if (message.action === "setWidgetData") {
        console.log("Saving widget data...");
        let data = {};
        data["Game." + message.widget] = message.data;
        await browser.storage.local.set(data);
        sendResponse({ success: true });
      }
      if (message.action === "deleteWidgetData") {
        console.log("Deleting widget data...");
        await browser.storage.local.remove("Game." + message.widget);
        sendResponse({ success: true });
      }
      if (message.action === "getDataVersion") {
        let dataVersion = await browser.storage.local.get("dataVersion");
        console.log(dataVersion);
        if (Object.keys(dataVersion).length == 0) {
          await browser.storage.local.set({ dataVersion: 6 });
          dataVersion = 6;
        }
        sendResponse(dataVersion.dataVersion);
        console.log(`Data version ${dataVersion.dataVersion} sent.`);
      }
      if (message.action === "setDataVersion") {
        await browser.storage.local.set({ dataVersion: message.version });
        sendResponse({ success: true });
      }
      if (message.action === "getDelijnAppData") {
        const delijnAppData = await browser.storage.local.get("delijnAppData");
        await browser.storage.local.remove("delijnAppData");
        sendResponse(delijnAppData);
        console.log("delijnAppData sent.");
      }
      if (message.action === "getWeatherAppData") {
        const weatherAppData = await browser.storage.local.get("weatherAppData");
        await browser.storage.local.remove("weatherAppData");
        sendResponse(weatherAppData);
        console.log("weatherAppData sent.");
      }
      if (message.action === "getBackgroundImage") {
        const backgroundImage = await browser.storage.local.get("backgroundImage");
        await browser.storage.local.remove("backgroundImage");
        sendResponse(backgroundImage);
        console.log("Background image sent.");
      }
      if (message.action === "getRawSettingsData") {
        let rawSettingsData = (await browser.storage.local.get("settingsData")).settingsData;
        sendResponse(rawSettingsData);
        console.log("Raw settings data sent.");
      }
      if (message.action === "setRawSettingsData") {
        console.log("Saving raw settings data...");
        console.log(message.data);
        await browser.storage.local.set({ settingsData: message.data });
        invalidateSettingsCache();
        sendResponse({ success: true });
      }
      if (message.action === "migrateImagesV6") {
        console.log("Migrating images to V6...");
        await migrateImagesV6();
        sendResponse({ success: true });
      }
      if (message.action === "getCustomThemeData") {
        const customThemeData = await getCustomThemeData();
        sendResponse(customThemeData);
        console.log("Custom theme data data sent.");
      }
    } catch (err) {
      console.error("Service worker error:", err);
      sendResponse({ error: err.message || String(err) });
    }
  }
})();
