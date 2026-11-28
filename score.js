/* score.js — It's Happening 的谱面数据
 *
 * 1 = F，4/4，♩ = 100，62 小节，实际落在 D 自然小调。
 * 钢琴缩编：调性、和声骨架（Dm–B♭–F–C）、六个核心音型照谱面，
 * 原曲的配器与内声部合并成两三个声部。
 *
 * 暴露 window.ITH，供 game.js 读取。
 */
(function () {
  'use strict'

  var F4 = 65
  var BAR_BEATS = 4
  var TOTAL_BARS = 62
  var TOTAL_BEATS = TOTAL_BARS * BAR_BEATS
  var DEG = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 }

  function midi(deg, oct) { return F4 + DEG[deg] + 12 * (oct || 0) }

  function tokenMidi(tok) {
    var deg = Number(tok[0])
    var oct = 0
    for (var i = 1; i < tok.length; i++) {
      if (tok[i] === "'") oct += 1
      else if (tok[i] === ',') oct -= 1
    }
    return midi(deg, oct)
  }

  function expand(start, text, vel, voice, out) {
    var at = start
    var tokens = text.trim().split(/\s+/)
    for (var i = 0; i < tokens.length; i++) {
      if (!tokens[i]) continue
      var pair = tokens[i].split(':')
      var dur = pair[1] === undefined ? 1 : Number(pair[1])
      if (pair[0] !== '-') {
        out.push({ b: at, d: dur, p: pair[0].split('+').map(tokenMidi), v: vel, voice: voice })
      }
      at += dur
    }
    return at
  }

  function buildScore() {
    var notes = []
    var CHORDS = [
      [50, 57, 62], // Dm
      [46, 53, 58], // Bb
      [41, 48, 53], // F
      [36, 43, 48] // C
    ]
    var OST_A = [62, 60, 62, 62, 62, 62, 65, 62, 62, 62, null, null, 62, 65, 62, null]
    var OST_B = [62, 60, 62, 62, 62, 62, 67, 62, 62, 62, null, null, 62, 67, 62, null]

    function chord(b, dur, pitches, vel, voice) {
      notes.push({ b: b, d: dur, p: pitches, v: vel, voice: voice })
    }

    function ostinatoBar(barStart, slots, vel) {
      for (var i = 0; i < slots.length; i++) {
        if (slots[i] == null) continue
        notes.push({
          b: barStart + i * 0.25,
          d: 0.22,
          p: [slots[i]],
          v: vel * (i % 4 === 0 ? 1.06 : 0.92),
          voice: 'rh'
        })
      }
    }

    function ostinatoBars(fromBar, toBar, vel) {
      for (var bar = fromBar; bar <= toBar; bar++) {
        ostinatoBar((bar - 1) * BAR_BEATS, bar % 2 === 1 ? OST_A : OST_B, vel)
      }
    }

    function chordBars(fromBar, toBar, vel) {
      for (var bar = fromBar; bar <= toBar; bar++) {
        chord((bar - 1) * BAR_BEATS, 3.9, CHORDS[(bar - 1) % 4], vel, 'lh')
      }
    }

    // A 段 1–12
    chordBars(1, 12, 0.44)
    ostinatoBars(1, 12, 0.5)
    expand(16, "1':3 -:1 2':1 3':1 2':1 6:1 6:2 1':2 1':4", 0.6, 'mel', notes)
    expand(32, "2':2 3':2 2':1 6:1 1':4 6:1 1':1 3':2 3':4", 0.62, 'mel', notes)

    // B 段 13–24
    var SEQ = "6:0.5 5:0.5 6:0.5 6:0.5 3':0.5 3':0.5 2':0.5 2':0.5 " +
      "6:0.5 6:0.5 2':0.5 6:0.5 1':0.5 6:0.5 7:0.5 6:0.5"

    for (var bar13 = 13; bar13 <= 20; bar13++) {
      var s13 = (bar13 - 1) * BAR_BEATS
      var root = CHORDS[(bar13 - 1) % 4]
      chord(s13, 1.85, [root[0], root[1]], 0.42, 'lh')
      chord(s13 + 2, 1.85, [root[2], root[1] + 12], 0.4, 'lh')
    }
    ostinatoBars(13, 20, 0.54)
    expand(48, SEQ, 0.62, 'mel', notes)
    expand(56, SEQ, 0.7, 'mel', notes)
    expand(64, SEQ, 0.78, 'mel', notes)

    for (var bar21 = 21; bar21 <= 24; bar21++) {
      var s21 = (bar21 - 1) * BAR_BEATS
      chord(s21, 3.9, CHORDS[(bar21 - 1) % 4], 0.5, 'lh')
      for (var i21 = 0; i21 < 8; i21++) {
        chord(s21 + i21 * 0.5, 0.45, [77, 81], 0.62 + i21 * 0.015, 'rh')
      }
    }

    // C 段 25–36
    var WALK = [[41, 48, 53], [40, 47, 52], [38, 45, 50]]
    for (var bar25 = 25; bar25 <= 30; bar25++) {
      var s25 = (bar25 - 1) * BAR_BEATS
      chord(s25, 3.9, WALK[(bar25 - 25) % 3], 0.52, 'lh')
      for (var i25 = 0; i25 < 8; i25++) {
        chord(s25 + i25 * 0.5, 0.45, [77, 81], 0.66 + i25 * 0.012, 'rh')
      }
    }
    for (var bar31 = 31; bar31 <= 33; bar31++) {
      var s31 = (bar31 - 1) * BAR_BEATS
      chord(s31, 3.9, [38, 45, 50], 0.44, 'lh')
      chord(s31, 1.6, [74, 81], 0.5, 'rh')
      chord(s31 + 2, 1.6, [74, 81], 0.44, 'rh')
    }
    chord(132, 3.9, [36, 43, 48], 0.44, 'lh')
    chord(136, 3.9, [46, 53, 58], 0.44, 'lh')
    chord(140, 3.9, [46, 53, 58], 0.44, 'lh')
    expand(132, '6:4 5:4 4:4', 0.52, 'mel', notes)

    // A′ 段 37–51
    chordBars(37, 44, 0.46)
    ostinatoBars(37, 44, 0.58)
    expand(144, "1':3 -:1 2':1 3':1 2':1 6:1 6:2 1':2 1':4", 0.68, 'mel', notes)
    expand(160, "2':2 3':2 2':1 6:1 1':4 6:1 1':1 3':2 3':4", 0.7, 'mel', notes)
    expand(176, SEQ, 0.78, 'mel', notes)
    expand(184, SEQ, 0.84, 'mel', notes)

    for (var bar49 = 49; bar49 <= 51; bar49++) {
      var s49 = (bar49 - 1) * BAR_BEATS
      chord(s49, 3.9, WALK[(bar49 - 49) % 3], 0.56, 'lh')
      for (var i49 = 0; i49 < 8; i49++) {
        chord(s49 + i49 * 0.5, 0.45, [77, 81], 0.72 + i49 * 0.015, 'rh')
      }
    }

    // D 段 52–62
    ostinatoBars(52, 56, 0.62)
    for (var bar52 = 52; bar52 <= 56; bar52++) {
      chord((bar52 - 1) * BAR_BEATS, 3.9, CHORDS[(bar52 - 1) % 4], 0.5, 'lh')
    }
    expand(204, "6:1 5:1 6:1 6:1 1':2 6:1 1':1 2':2 3':2 5':4", 0.8, 'mel', notes)
    expand(220, "6':2 5':2 6':4", 0.88, 'mel', notes)
    chord(220, 3.9, [38, 45, 50, 57], 0.6, 'lh')

    for (var bar57 = 57; bar57 <= 59; bar57++) {
      var s57 = (bar57 - 1) * BAR_BEATS
      chord(s57, 3.9, bar57 % 2 === 1 ? [38, 45, 50] : [46, 53, 58], 0.52, 'lh')
      for (var i57 = 0; i57 < 4; i57++) {
        chord(s57 + i57, 0.92, bar57 % 2 === 1 ? [77, 81] : [74, 81], 0.64, 'rh')
      }
    }
    chord(236, 11.5, [38, 45, 50], 0.5, 'lh')
    chord(236, 11.5, [74], 0.44, 'mel')
    chord(236, 11.5, [62, 69], 0.3, 'rh')

    notes.sort(function (a, b) { return a.b - b.b || a.p[0] - b.p[0] })
    return notes
  }

  var SECTIONS = [
    { id: 'A', from: 1, to: 12, name: 'A 段 · 摆钟' },
    { id: 'B', from: 13, to: 24, name: 'B 段 · 下行' },
    { id: 'C', from: 25, to: 36, name: 'C 段 · 锤击' },
    { id: 'A′', from: 37, to: 51, name: 'A′ 段 · 再现' },
    { id: 'D', from: 52, to: 62, name: 'D 段 · 过顶' }
  ]
  SECTIONS.forEach(function (s) { s.startBeat = (s.from - 1) * BAR_BEATS })

  window.ITH = {
    beat: 0.6,
    bpm: 100,
    barBeats: BAR_BEATS,
    totalBars: TOTAL_BARS,
    totalBeats: TOTAL_BEATS,
    notes: buildScore(),
    sections: SECTIONS,
    sectionAt: function (beat) {
      for (var i = SECTIONS.length - 1; i >= 0; i--) {
        if (beat >= SECTIONS[i].startBeat) return SECTIONS[i]
      }
      return SECTIONS[0]
    }
  }
})()
