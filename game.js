/* game.js — 音游模式：跟着《It's Happening》的谱子敲
 *
 * 谱面来自 score.js（window.ITH）。四条轨道按音高分：
 *   0 低音（左手和弦根音）   1 摆钟（中音区重复音）
 *   2 旋律中高              3 旋律高音
 * 键位 D F J K，手机上是四个触控键。
 *
 * 音频直接接进页面的 AudioContext 与 analyser，所以堆芯会跟着曲子起伏；
 * 每次击中有一次能量脉冲，传给 app.js 让控制棒跳一下。
 */
(function () {
  'use strict'

  var ITH = window.ITH
  if (!ITH) return

  var BEAT = ITH.beat
  var LANES = 4
  var KEYMAP = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 }
  var LANE_COLORS = ['#d8b975', '#c3cf87', '#9fc0b0', '#deec95']
  var WINDOWS = { perfect: 0.07, great: 0.13, good: 0.2 }
  var SCORES = { perfect: 1000, great: 650, good: 350 }

  var layer = document.getElementById('game-layer')
  var canvas = document.getElementById('game-canvas')
  var hudScore = document.getElementById('g-score')
  var hudCombo = document.getElementById('g-combo')
  var hudAcc = document.getElementById('g-acc')
  var judgeEl = document.getElementById('g-judge')
  var overlay = document.getElementById('g-overlay')
  var keyBar = document.getElementById('g-keys')
  var hud = layer ? layer.querySelector('.g-hud') : null
  if (!layer || !canvas) return

  var g = canvas.getContext('2d')
  var ctx = null
  var analyser = null
  var state = 'idle'
  var chart = []
  var cursor = 0
  var startAt = 0
  var timer = 0
  var raf = 0
  var voices = []
  var stats = null
  var boostVal = 0
  var judgeUntil = 0
  var sparks = []

  // ---------------------------------------------------------------- 谱面 --

  function laneOf(midi) {
    if (midi < 55) return 0
    if (midi < 69) return 1
    if (midi < 79) return 2
    return 3
  }

  function buildChart() {
    var hits = []
    for (var i = 0; i < ITH.notes.length; i++) {
      var n = ITH.notes[i]
      var midi = n.p[n.p.length - 1]
      if (n.voice === 'mel') {
        hits.push({ b: n.b, midi: midi })
      } else if (n.voice === 'lh') {
        hits.push({ b: n.b, midi: n.p[0] })
      } else if (n.voice === 'rh') {
        // 摆钟音型只取每小节第 1、3 拍，既保留"滴答"的节奏感，又不至于密到手忙脚乱
        var onBeat = Math.abs(n.b - Math.round(n.b)) < 0.01
        var beatInBar = ((n.b % ITH.barBeats) + ITH.barBeats) % ITH.barBeats
        if (onBeat && Math.abs(beatInBar - Math.round(beatInBar)) < 0.01 && Math.round(beatInBar) % 2 === 0) {
          hits.push({ b: n.b, midi: midi })
        }
      }
    }
    hits.sort(function (a, b) { return a.b - b.b })
    // 同一瞬间只留一个音，避免和弦变成双键
    var out = []
    for (var j = 0; j < hits.length; j++) {
      var last = out[out.length - 1]
      if (last && Math.abs(last.b - hits[j].b) < 0.04) {
        if (hits[j].midi > last.midi) { last.midi = hits[j].midi; last.lane = laneOf(hits[j].midi) }
        continue
      }
      out.push({ b: hits[j].b, midi: hits[j].midi, lane: laneOf(hits[j].midi), judged: false, result: null })
    }
    return out
  }

  // ---------------------------------------------------------------- 音频 --

  function voice(midi, when, dur, vel) {
    var freq = 440 * Math.pow(2, (midi - 69) / 12)
    var decay = Math.max(0.5, 1 - (midi - 62) / 80)
    var life = Math.min(3.4, Math.max(0.5, (dur * 1.6 + 0.55) * decay))
    var gain = ctx.createGain()
    var filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = Math.min(8200, 900 + freq * 3.2)
    filter.Q.value = 0.4
    var parts = [[1, 1], [2, 0.36], [3, 0.14], [4.01, 0.05]]
    var oscs = []
    for (var i = 0; i < parts.length; i++) {
      var osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = freq * parts[i][0]
      osc.detune.value = (Math.random() - 0.5) * 5
      var og = ctx.createGain()
      og.gain.value = parts[i][1] * 0.4
      osc.connect(og)
      og.connect(filter)
      osc.start(when)
      osc.stop(when + life + 0.1)
      oscs.push(osc)
    }
    filter.connect(gain)
    gain.connect(analyser)
    var peak = Math.max(0.012, vel) * 0.34
    gain.gain.setValueAtTime(0.0001, when)
    gain.gain.exponentialRampToValueAtTime(peak, when + 0.007)
    gain.gain.exponentialRampToValueAtTime(peak * 0.36, when + Math.min(dur + 0.15, 0.55))
    gain.gain.exponentialRampToValueAtTime(0.0001, when + life)
    voices.push({ oscs: oscs, gain: gain })
    if (voices.length > 128) voices.splice(0, voices.length - 128)
  }

  function pump() {
    if (state !== 'playing' || !ctx) return
    var now = ctx.currentTime
    var horizon = now + 0.7
    while (cursor < ITH.notes.length) {
      var n = ITH.notes[cursor]
      var when = startAt + n.b * BEAT
      if (when > horizon) break
      if (when > now - 0.1) {
        for (var i = 0; i < n.p.length; i++) voice(n.p[i], when, n.d * BEAT, n.v)
      }
      cursor++
    }
  }

  function silence() {
    for (var i = 0; i < voices.length; i++) {
      for (var j = 0; j < voices[i].oscs.length; j++) {
        try { voices[i].oscs[j].stop(0) } catch (err) { /* stopped */ }
      }
      try { voices[i].gain.disconnect() } catch (err) { /* gone */ }
    }
    voices = []
  }

  // ---------------------------------------------------------------- 判定 --

  function newStats() {
    return { score: 0, combo: 0, maxCombo: 0, perfect: 0, great: 0, good: 0, miss: 0, judged: 0 }
  }

  function paintHud() {
    hudScore.textContent = String(stats.score)
    hudCombo.textContent = stats.combo > 1 ? String(stats.combo) : '0'
    var total = stats.judged
    var acc = total === 0 ? 100 : (stats.perfect * 100 + stats.great * 75 + stats.good * 45) / total
    hudAcc.textContent = acc.toFixed(1) + '%'
  }

  function flashJudge(text, color) {
    judgeEl.textContent = text
    judgeEl.style.color = color
    judgeEl.style.opacity = '1'
    judgeEl.style.transform = 'translate(-50%, -50%) scale(1.04)'
    judgeUntil = performance.now() + 420
  }

  function judgeEvent(ev, quality) {
    ev.judged = true
    ev.result = quality
    stats.judged++
    if (quality === 'miss') {
      stats.miss++
      stats.combo = 0
      flashJudge('MISS', '#c98a7a')
      return
    }
    stats[quality]++
    stats.combo++
    if (stats.combo > stats.maxCombo) stats.maxCombo = stats.combo
    stats.score += SCORES[quality] + Math.min(200, stats.combo * 4)
    boostVal = Math.min(1, boostVal + (quality === 'perfect' ? 0.85 : quality === 'great' ? 0.6 : 0.35))
    flashJudge(quality === 'perfect' ? 'PERFECT' : quality === 'great' ? 'GREAT' : 'GOOD',
      quality === 'perfect' ? '#deec95' : quality === 'great' ? '#c3cf87' : '#9fc0b0')
    sparks.push({ lane: ev.lane, t: performance.now() })
    paintHud()
  }

  function hit(lane) {
    if (state !== 'playing' || !ctx) return
    var now = ctx.currentTime - startAt
    var best = null
    var bestDelta = 1
    for (var i = 0; i < chart.length; i++) {
      var ev = chart[i]
      if (ev.judged || ev.lane !== lane) continue
      var dt = now - ev.b * BEAT
      if (Math.abs(dt) > WINDOWS.good) continue
      if (Math.abs(dt) < bestDelta) { bestDelta = Math.abs(dt); best = ev }
      if (dt > WINDOWS.good) break
    }
    if (!best) return
    var abs = Math.abs(bestDelta)
    judgeEvent(best, abs <= WINDOWS.perfect ? 'perfect' : abs <= WINDOWS.great ? 'great' : 'good')
  }

  function sweepMisses() {
    if (!ctx) return
    var now = ctx.currentTime - startAt
    for (var i = 0; i < chart.length; i++) {
      var ev = chart[i]
      if (ev.judged) continue
      if (now - ev.b * BEAT > WINDOWS.good) {
        judgeEvent(ev, 'miss')
        paintHud()
      }
    }
  }

  // ---------------------------------------------------------------- 绘制 --

  function sizeCanvas() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2)
    var rect = canvas.getBoundingClientRect()
    canvas.width = Math.max(1, Math.round(rect.width * dpr))
    canvas.height = Math.max(1, Math.round(rect.height * dpr))
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    // 触控键压在判定线上，避免落在视口外面
    if (keyBar) keyBar.style.top = Math.round(canvas.clientHeight * 0.78 - 27) + 'px'
  }

  function draw(t) {
    raf = requestAnimationFrame(draw)
    var w = canvas.clientWidth
    var h = canvas.clientHeight
    g.clearRect(0, 0, w, h)
    if (state !== 'playing' || !ctx) return
    var now = ctx.currentTime - startAt
    var laneW = Math.min(96, w / 6)
    var left = w / 2 - laneW * 2
    var hitY = h * 0.78
    var approach = 1.7
    var topY = hitY - approach * 210

    g.fillStyle = 'rgba(8,11,9,0.58)'
    roundRect(g, left - 12, topY - 8, laneW * LANES + 24, hitY - topY + 16, 14)
    g.fill()

    for (var lane = 0; lane < LANES; lane++) {
      var x = left + lane * laneW
      g.fillStyle = 'rgba(222,236,149,0.045)'
      g.fillRect(x + 2, topY, laneW - 4, hitY - topY)
      g.strokeStyle = 'rgba(222,236,149,0.16)'
      g.lineWidth = 1
      g.strokeRect(x + 2, topY, laneW - 4, hitY - topY)
    }

    g.save()
    g.strokeStyle = LANE_COLORS[3]
    g.shadowColor = LANE_COLORS[3]
    g.shadowBlur = 14
    g.globalAlpha = 0.85
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(left, hitY)
    g.lineTo(left + laneW * LANES, hitY)
    g.stroke()
    g.restore()

    for (var i = 0; i < chart.length; i++) {
      var ev = chart[i]
      if (ev.judged) continue
      var dt = ev.b * BEAT - now
      if (dt > approach || dt < -0.3) continue
      var y = hitY - (dt / approach) * (hitY - topY)
      var x2 = left + ev.lane * laneW + laneW / 2
      var height = 12
      g.save()
      g.shadowColor = LANE_COLORS[ev.lane]
      g.shadowBlur = 12
      g.fillStyle = LANE_COLORS[ev.lane]
      g.globalAlpha = dt < 0 ? 0.3 : 1
      roundRect(g, x2 - laneW * 0.36, y - height / 2, laneW * 0.72, height, 5)
      g.fill()
      g.restore()
    }

    if (performance.now() > judgeUntil) judgeEl.style.opacity = '0'

    for (var s = sparks.length - 1; s >= 0; s--) {
      var sp = sparks[s]
      var age = (performance.now() - sp.t) / 340
      if (age > 1) { sparks.splice(s, 1); continue }
      var cx = left + sp.lane * laneW + laneW / 2
      g.beginPath()
      g.arc(cx, hitY, 10 + age * 40, 0, Math.PI * 2)
      g.strokeStyle = LANE_COLORS[sp.lane]
      g.globalAlpha = 1 - age
      g.lineWidth = 3
      g.stroke()
      g.globalAlpha = 1
    }
  }

  function roundRect(context, x, y, w, h, r) {
    context.beginPath()
    context.moveTo(x + r, y)
    context.lineTo(x + w - r, y)
    context.quadraticCurveTo(x + w, y, x + w, y + r)
    context.lineTo(x + w, y + h - r)
    context.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    context.lineTo(x + r, y + h)
    context.quadraticCurveTo(x, y + h, x, y + h - r)
    context.lineTo(x, y + r)
    context.quadraticCurveTo(x, y, x + r, y)
  }

  // ---------------------------------------------------------------- 流程 --

  function showOverlay(html) {
    overlay.innerHTML = html
    overlay.hidden = false
    if (hud) hud.style.display = 'none'
  }

  function idleOverlay() {
    showOverlay(
      '<div class="g-card">' +
      '<div class="g-eyebrow">RHYTHM MODE</div>' +
      '<h2>跟着谱子敲</h2>' +
      '<p>《It\'s Happening》按简谱重奏，2 分 29 秒，五段。四条轨：低音、摆钟、中音、高音。</p>' +
      '<p class="g-hint">键盘 D F J K ／ 手机点下方四个键。音符落到判定线时按下，越准分越高。</p>' +
      '<button id="g-start" class="g-start">开始演奏</button>' +
      '</div>'
    )
    var btn = document.getElementById('g-start')
    if (btn) btn.addEventListener('click', function () { document.getElementById('play').click() })
  }

  function resultOverlay() {
    var total = stats.judged || 1
    var acc = (stats.perfect * 100 + stats.great * 75 + stats.good * 45) / total
    var rank = acc >= 95 ? 'S' : acc >= 88 ? 'A' : acc >= 75 ? 'B' : 'C'
    window.ITHGame.lastResult = { score: stats.score, acc: acc, rank: rank }
    showOverlay(
      '<div class="g-card">' +
      '<div class="g-eyebrow">RESULT</div>' +
      '<h2>评级 <span class="g-rank">' + rank + '</span></h2>' +
      '<div class="g-result"><strong>' + stats.score + '</strong><small>SCORE</small></div>' +
      '<p>' + acc.toFixed(1) + '% 准确 · 最高连击 ' + stats.maxCombo +
      ' · PERFECT ' + stats.perfect + ' / GREAT ' + stats.great + ' / GOOD ' + stats.good + ' / MISS ' + stats.miss + '</p>' +
      '<button id="g-start" class="g-start">再来一次</button>' +
      '</div>'
    )
    var btn = document.getElementById('g-start')
    if (btn) btn.addEventListener('click', function () { document.getElementById('play').click() })
  }

  function begin() {
    if (state === 'playing') return
    state = 'playing'
    chart = buildChart()
    cursor = 0
    stats = newStats()
    paintHud()
    judgeEl.style.opacity = '0'
    overlay.hidden = true
    keyBar.hidden = false
    if (hud) hud.style.display = 'flex'
    startAt = ctx.currentTime + 1.0
    if (timer) clearInterval(timer)
    timer = setInterval(pump, 60)
    pump()
    sizeCanvas()
    if (!raf) raf = requestAnimationFrame(draw)
    var sweep = setInterval(function () {
      if (state !== 'playing') { clearInterval(sweep); return }
      sweepMisses()
    }, 60)
  }

  function finish() {
    if (state !== 'playing') return
    state = 'result'
    if (timer) clearInterval(timer)
    timer = 0
    silence()
    keyBar.hidden = true
    resultOverlay()
    paintHud()
    if (window.__reactorStop) window.__reactorStop()
  }

  function checkEnd() {
    if (state !== 'playing' || !ctx) return
    var now = ctx.currentTime - startAt
    if (now > ITH.totalBeats * BEAT + 0.6) finish()
  }

  document.addEventListener('keydown', function (event) {
    if (state !== 'playing') return
    var lane = KEYMAP[event.code]
    if (lane === undefined) return
    event.preventDefault()
    if (!event.repeat) hit(lane)
  })

  if (keyBar) {
    keyBar.addEventListener('pointerdown', function (event) {
      var btn = event.target.closest('[data-lane]')
      if (!btn) return
      event.preventDefault()
      var lane = Number(btn.getAttribute('data-lane'))
      hit(lane)
      btn.classList.add('press')
      setTimeout(function () { btn.classList.remove('press') }, 90)
    })
  }

  setInterval(checkEnd, 250)

  window.addEventListener('resize', function () {
    if (state === 'playing') sizeCanvas()
  })

  window.ITHGame = {
    mount: function () {
      layer.hidden = false
      sizeCanvas()
      if (state === 'idle') idleOverlay()
      if (state === 'result') { /* keep result visible */ }
    },
    hide: function () {
      layer.hidden = true
    },
    start: function () {
      if (!ctx) return
      begin()
    },
    /** app.js 在 start() 里调用：把音频图交进来 */
    attach: function (audioCtx, analyserNode) {
      ctx = audioCtx
      analyser = analyserNode
    },
    stop: function () {
      if (state === 'result') { if (timer) clearInterval(timer); timer = 0; silence(); return }
      state = 'idle'
      if (timer) clearInterval(timer)
      timer = 0
      silence()
      if (keyBar) keyBar.hidden = true
      if (layer && !layer.hidden) idleOverlay()
    },
    boost: function () {
      var v = boostVal
      boostVal = boostVal * 0.9
      if (boostVal < 0.002) boostVal = 0
      return v
    },
    state: function () { return state },
    debug: function () {
      return {
        state: state,
        notes: chart.length,
        score: stats ? stats.score : 0,
        judged: stats ? stats.judged : 0,
        combo: stats ? stats.combo : 0
      }
    }
  }

  idleOverlay()
  keyBar.hidden = true
})()
