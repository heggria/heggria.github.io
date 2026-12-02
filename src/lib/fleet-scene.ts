import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Group,
  NoToneMapping,
  NormalBlending,
  PerspectiveCamera,
  Points,
  Quaternion,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three'

const GROUND = 1
const TRACK = 2

function glowMaterial(pixelRatio: number) {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uBoost: { value: 1 }, uScale: { value: 1000 * pixelRatio }, uFog: { value: new Vector2(26, 52) },
      uReveal: { value: 0 }, uRip: { value: new Vector4(-99, -99, -99, -99) }, uRipTint: { value: new Color() },
    },
    vertexShader: `
      attribute float size; attribute float alpha; attribute vec3 tint; attribute float flow; attribute float kind; attribute float seq;
      uniform float uTime; uniform float uScale; uniform float uBoost; uniform vec2 uFog; uniform float uReveal; uniform vec4 uRip; uniform vec3 uRipTint;
      varying vec3 vColor; varying float vAlpha;
      void main() {
        vec3 pos = position; vec3 color = tint; float a = alpha; float s = size;
        if (seq > 0.0) {
          float e = uReveal - seq;
          a *= smoothstep(0.0, 0.035, e);
          if (kind > 1.5) { float edge = step(0.0, e) * exp(-e * e * 1400.0); a += edge * 0.9; s *= 1.0 + edge * 1.6; }
        }
        if (kind > 0.5 && kind < 1.5) {
          float d = length(pos.xz); float w = 0.0;
          for (int i = 0; i < 4; i++) {
            float age = uTime - uRip[i];
            if (age > 0.0 && age < 5.0) { float f = age * 5.2; w += exp(-pow((d - f) * 0.85, 2.0)) * (1.0 - age / 5.0); }
          }
          w = clamp(w, 0.0, 1.0);
          pos.y += w * 0.42; a += w * 0.5; s *= 1.0 + w * 0.7; color = mix(color, uRipTint, w);
        }
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float depth = -mv.z;
        float fog = 1.0 - smoothstep(uFog.x, uFog.y, depth);
        float pulse = flow > 0.0 ? 0.35 + 1.6 * pow(fract(flow * 6.0 - uTime * 0.45), 10.0) : 1.0;
        vColor = color; vAlpha = a * fog * pulse;
        gl_PointSize = s * uBoost * uScale / depth;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = pow(clamp(1.0 - d, 0.0, 1.0), 1.8) * vAlpha;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vColor * a, a);
      }`,
  })
}

class Cloud {
  geo = new BufferGeometry(); pos: Float32Array; tint: Float32Array; size: Float32Array; alpha: Float32Array; flow: Float32Array; kind: Float32Array; seq: Float32Array; n = 0
  constructor(public max: number) {
    this.pos = new Float32Array(max * 3); this.tint = new Float32Array(max * 3)
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.flow = new Float32Array(max)
    this.kind = new Float32Array(max); this.seq = new Float32Array(max)
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3)); this.geo.setAttribute('tint', new BufferAttribute(this.tint, 3))
    this.geo.setAttribute('size', new BufferAttribute(this.size, 1)); this.geo.setAttribute('alpha', new BufferAttribute(this.alpha, 1))
    this.geo.setAttribute('flow', new BufferAttribute(this.flow, 1)); this.geo.setAttribute('kind', new BufferAttribute(this.kind, 1))
    this.geo.setAttribute('seq', new BufferAttribute(this.seq, 1))
  }
  push(p: Vector3, c: Color, size: number, alpha: number, flow = 0, kind = 0, seq = 0) {
    if (this.n >= this.max || alpha <= .002) return
    const i = this.n++
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z
    this.tint[i * 3] = c.r; this.tint[i * 3 + 1] = c.g; this.tint[i * 3 + 2] = c.b
    this.size[i] = size; this.alpha[i] = alpha; this.flow[i] = flow; this.kind[i] = kind; this.seq[i] = seq
  }
  commit() {
    this.geo.setDrawRange(0, this.n)
    for (const k of ['position', 'tint', 'size', 'alpha', 'flow', 'kind', 'seq']) (this.geo.getAttribute(k) as BufferAttribute).needsUpdate = true
  }
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const easeOut = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3

export function startFleetScene(root: HTMLElement, canvas: HTMLCanvasElement) {
  let renderer: WebGLRenderer | null = null
  try { renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }) } catch { renderer = null }
  if (!renderer) return

  const blocked = Number(root.dataset.blocked) || 0.5
  const phoneMQ = matchMedia('(max-width: 560px)'), stackMQ = matchMedia('(max-width: 1100px)')
  let small = phoneMQ.matches, stacked = stackMQ.matches
  const dpr = Math.min(devicePixelRatio, 1.75)
  renderer.setPixelRatio(dpr)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  renderer.setClearColor(0x000000, 0)

  const scene = new Scene()
  const camera = new PerspectiveCamera(30, 1, .1, 100)
  const yard = new Group(); yard.rotation.y = -0.32; scene.add(yard)
  const mat = glowMaterial(dpr)

  type Pal = { night: boolean; trunk: Color; dim: Color; red: Color; merge: Color; ring: Color; dust: Color; vendors: Color[] }
  const palette = (): Pal => {
    const night = document.documentElement.dataset.theme === 'dark'
    const c = (hex: number) => (night ? new Color(hex) : new Color(hex).convertLinearToSRGB())
    return night
      ? { night, trunk: c(0xf2a65a), dim: c(0x7d6a58), red: c(0xff6b5a), merge: c(0xfff3e0), ring: c(0xf6cf7a), dust: c(0xffd9a8), vendors: [c(0xffa36b), c(0xf6cf7a), c(0x8fd3e8)] }
      : { night, trunk: c(0xc4572a), dim: c(0xb3a28c), red: c(0xcf3b2b), merge: c(0x2b241e), ring: c(0xb7861b), dust: c(0xb3a28c), vendors: [c(0xd4672f), c(0xb7861b), c(0x2f8aa3)] }
  }
  let pal = palette()

  const p = new Vector3()
  const trunk = new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(7, 0, 0), new Vector3(16, 0, 0)])
  const trunkLen = trunk.getLength()
  const lanes = small ? 5 : 7
  type Branch = { curve: CatmullRomCurve3; len: number; gateT: number; gate: Vector3; seqGate: number; flash: number; flashColor: Color; sweep: number; sweepColor: Color; ripple: number; rippleColor: Color }
  const branches: Branch[] = []
  function laneSeq(i: number, t: number) { return .04 + i * .025 + t * .5 }
  const trunkSeq = (t: number) => .64 + t * .34
  for (let i = 0; i < lanes; i++) {
    const k = i / (lanes - 1) - .5
    const y = Math.sin(i * 1.7) * .7, z = k * 16
    const curve = new CatmullRomCurve3([
      new Vector3(-14, y, z), new Vector3(-9, y * .8, z * .85), new Vector3(-4.5, y * .45, z * .45), new Vector3(-1.3, y * .1, z * .1), new Vector3(0, 0, 0),
    ])
    const gateT = .34 + .2 * ((i * 3) % lanes) / lanes
    branches.push({ curve, len: curve.getLength(), gateT, gate: curve.getPointAt(gateT), seqGate: laneSeq(i, gateT), flash: 0, flashColor: new Color(), sweep: 0, sweepColor: new Color(), ripple: 0, rippleColor: new Color() })
  }

  const statics = new Cloud(9000)
  function buildStatics() {
    statics.n = 0
    for (let x = -16; x <= 18; x += .9) for (let z = -12; z <= 12; z += .9) {
      const r = Math.hypot(x - 1, z) / 18
      statics.push(p.set(x, -2.4, z), pal.dim, .05, (pal.night ? .4 : .55) * Math.max(0, 1 - r * r), 0, GROUND, .02 + r * .5)
    }
    for (let i = 0; i <= 420; i++) { const t = i / 420; trunk.getPointAt(t, p); statics.push(p, pal.trunk, .075, .9 * (1 - Math.max(0, t - .7) / .3), t + .001, TRACK, trunkSeq(t)) }
    branches.forEach((b, i) => { for (let j = 0; j <= 260; j++) { const t = j / 260; b.curve.getPointAt(t, p); statics.push(p, pal.dim, .055, (pal.night ? .95 : 1) * Math.min(1, t * 2.2), 0, TRACK, laneSeq(i, t)) } })
    statics.commit()
  }
  buildStatics()
  yard.add(new Points(statics.geo, mat))

  const RING = 56, TRAIL = 30, SPARKS = 140, DUST = small ? 70 : 140
  const count = small ? 16 : 30
  const dyn = new Cloud(lanes * RING * 2 + count * (TRAIL + 1) + SPARKS + DUST + 4)
  yard.add(new Points(dyn.geo, mat))
  const u = new Vector3(1, 0, 0), v = new Vector3(0, 1, 0), toLocal = new Quaternion()
  function faceCamera() {
    toLocal.copy(yard.quaternion).invert()
    u.setFromMatrixColumn(camera.matrixWorld, 0).applyQuaternion(toLocal)
    v.setFromMatrixColumn(camera.matrixWorld, 1).applyQuaternion(toLocal)
  }

  type Train = { lane: number; vi: number; t: number; speed: number; vel: number; color: Color; state: 'run' | 'review' | 'back' | 'main'; pass: boolean; fade: number; timer: number; reviewer: number }
  const newTrain = (spread: boolean): Train => {
    const vi = (Math.random() * 3) | 0, lane = (Math.random() * lanes) | 0
    return { lane, vi, t: spread ? Math.random() * branches[lane].gateT * .95 : 0, speed: .05 + Math.random() * .035, vel: 0,
      color: pal.vendors[vi].clone(), state: 'run', pass: Math.random() > blocked, fade: 1, timer: 0, reviewer: (vi + 1 + ((Math.random() * 2) | 0)) % 3 }
  }
  const trains: Train[] = Array.from({ length: count }, () => newTrain(true))

  type Spark = { p: Vector3; v: Vector3; life: number; color: Color }
  const sparks: Spark[] = []
  const dust = Array.from({ length: DUST }, () => ({ p: new Vector3(-14 + Math.random() * 30, -2 + Math.random() * 6, -9 + Math.random() * 18), ph: Math.random() * 6.28, s: .05 + Math.random() * .08, a: .08 + Math.random() * .2 }))
  const rip = mat.uniforms.uRip.value as Vector4
  let ripIdx = 0, lastRip = -99, mergeGlow = 0, reveal = 0

  const q = new Vector3(), col = new Color()
  function trainPoint(tr: Train, back: number, out: Vector3) {
    const b = branches[tr.lane]
    if (tr.state === 'main') {
      const sDist = tr.t * trunkLen - back
      return sDist >= 0 ? trunk.getPointAt(sDist / trunkLen, out) : b.curve.getPointAt(Math.max(0, 1 + sDist / b.len), out)
    }
    const dir = tr.state === 'back' ? -1 : 1
    return b.curve.getPointAt(Math.min(1, Math.max(0, tr.t - dir * back / b.len)), out)
  }

  function merged(tr: Train, time: number) {
    mergeGlow = 1
    for (let k = 0; k < 7 && sparks.length < SPARKS; k++) {
      const a = Math.random() * Math.PI * 2, up = .4 + Math.random() * 1.1
      sparks.push({ p: new Vector3(), v: new Vector3(Math.cos(a) * .9 + .6, up, Math.sin(a) * .9), life: 1, color: tr.color.clone() })
    }
    if (time - lastRip > 1.3) { rip.setComponent(ripIdx, time); ripIdx = (ripIdx + 1) % 4; lastRip = time }
  }

  function step(dt: number, time: number) {
    for (let i = 0; i < trains.length; i++) {
      const tr = trains[i], b = branches[tr.lane]
      if (tr.state === 'run') {
        const before = tr.t
        const ease = before < b.gateT ? .3 + .7 * smooth(0, .09, b.gateT - before) : .55 + .45 * smooth(0, .18, before - b.gateT)
        tr.vel = tr.speed * ease
        tr.t += tr.vel * dt
        if (before < b.gateT && tr.t >= b.gateT) { tr.t = b.gateT; tr.state = 'review'; tr.timer = 0; tr.vel = 0 }
        if (tr.state === 'run' && tr.t >= 1) { tr.state = 'main'; tr.t = 0; merged(tr, time) }
      } else if (tr.state === 'review') {
        tr.timer += dt
        b.sweep = Math.min(1, tr.timer / .55); b.sweepColor.copy(pal.vendors[tr.reviewer])
        if (tr.timer >= .55) {
          b.sweep = 0; b.flash = 1; b.ripple = .001
          if (tr.pass) { tr.state = 'run'; b.flashColor.copy(pal.vendors[tr.reviewer]); b.rippleColor.copy(pal.vendors[tr.reviewer]) }
          else { tr.state = 'back'; tr.timer = 0; b.flashColor.copy(pal.red); b.rippleColor.copy(pal.red) }
        }
      } else if (tr.state === 'back') {
        tr.timer += dt
        tr.color.lerp(pal.red, Math.min(1, dt * 5))
        if (tr.timer < .4) { tr.t = b.gateT + Math.sin(tr.timer * 60) * .004 * (1 - tr.timer / .4); tr.vel = 0 }
        else { tr.vel = tr.speed * 1.3; tr.t -= tr.vel * dt; tr.fade -= dt * .75 }
        if (tr.fade <= 0 || tr.t <= 0) trains[i] = newTrain(false)
      } else {
        tr.vel = tr.speed * .45 * (b.len / trunkLen) * (1 + .6 * smooth(0, .4, tr.t))
        tr.t += tr.vel * dt
        if (tr.t > .82) tr.fade = Math.max(0, (1 - tr.t) / .18)
        if (tr.t >= 1) trains[i] = newTrain(false)
      }
    }
    for (const b of branches) {
      b.flash = Math.max(0, b.flash - dt * 1.6)
      if (b.ripple > 0) { b.ripple += dt * 1.15; if (b.ripple > 1) b.ripple = 0 }
    }
    mergeGlow = Math.max(0, mergeGlow - dt * 2.2)

    const trainsIn = smooth(.86, 1.02, reveal)
    dyn.n = 0
    faceCamera()
    branches.forEach((b) => {
      const ringIn = smooth(b.seqGate, b.seqGate + .08, reveal)
      if (ringIn <= 0) return
      for (let k = 0; k < RING; k++) {
        const f = k / RING, a = f * Math.PI * 2 + Math.PI / 2
        q.copy(b.gate).addScaledVector(u, Math.cos(a) * .46).addScaledVector(v, Math.sin(a) * .46)
        const swept = b.sweep > 0 && f <= b.sweep ? 1 : 0
        col.copy(pal.ring).lerp(b.flashColor, b.flash).lerp(b.sweepColor, swept)
        const shimmer = .22 * Math.sin(a * 3 - time * 1.6) ** 2
        dyn.push(q, col, swept ? .085 : .065, ringIn * (.45 + shimmer + .5 * b.flash + .45 * swept))
      }
      if (b.ripple > 0) {
        const r = .46 + easeOut(b.ripple) * 1.5, al = (1 - b.ripple) ** 2 * (b.rippleColor.equals(pal.red) ? .9 : .45)
        for (let k = 0; k < RING; k++) {
          const a = (k / RING) * Math.PI * 2
          q.copy(b.gate).addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r)
          dyn.push(q, b.rippleColor, .055, al)
        }
      }
    })
    if (trainsIn > 0) for (const tr of trains) {
      const b = branches[tr.lane]
      const world = tr.state === 'main' ? tr.vel * trunkLen : tr.vel * b.len
      const tail = Math.min(2.2, .25 + world * 1.7)
      const fade = tr.fade * trainsIn
      trainPoint(tr, 0, q)
      dyn.push(q, tr.color, pal.night ? .6 : .34, (pal.night ? .16 : .1) * fade)
      for (let k = 0; k < TRAIL; k++) {
        const f = k / TRAIL
        if (k > 0) trainPoint(tr, f * tail, q)
        col.copy(tr.color).lerp(pal.merge, k === 0 ? (pal.night ? .6 : .25) : 0)
        dyn.push(q, col, k === 0 ? .2 : .115 * (1 - f) + .02, (k === 0 ? 1 : (1 - f) ** 1.7 * .8) * fade)
      }
    }
    const mergeIn = smooth(.6, .7, reveal)
    dyn.push(p.set(0, 0, 0), pal.merge, (pal.night ? .5 : .3) * (1 + .7 * mergeGlow + .06 * Math.sin(time * 2)), .9 * mergeIn)
    if (pal.night) dyn.push(p.set(0, 0, 0), pal.trunk, 1.6 * (1 + mergeGlow), (.07 + .18 * mergeGlow) * mergeIn)
    for (let k = sparks.length - 1; k >= 0; k--) {
      const sp = sparks[k]
      sp.life -= dt * 1.3
      if (sp.life <= 0) { sparks.splice(k, 1); continue }
      sp.v.y -= dt * 1.6
      sp.p.addScaledVector(sp.v, dt * 1.4)
      dyn.push(sp.p, sp.color, .07 * sp.life + .02, sp.life ** 1.5 * .9)
    }
    for (const d of dust) {
      d.p.y += dt * .07; d.p.x += Math.sin(time * .2 + d.ph) * dt * .06
      if (d.p.y > 4) d.p.y = -2
      const tw = .6 + .4 * Math.sin(time * .9 + d.ph * 3)
      dyn.push(d.p, pal.dust, d.s, d.a * tw * (pal.night ? 1 : .35) * smooth(0, .5, reveal))
    }
    dyn.commit()
    mat.uniforms.uTime.value = time
  }

  let composer: { setSize: (w: number, h: number) => void; render: () => void } | null = null
  let bloom: { enabled: boolean; resolution: { set: (w: number, h: number) => void } } | null = null
  let bloomLoading = false
  let W = 1, H = 1

  async function ensureBloom() {
    if (composer || bloomLoading || !renderer) return
    bloomLoading = true
    try {
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        import('three/addons/postprocessing/EffectComposer.js'),
        import('three/addons/postprocessing/RenderPass.js'),
        import('three/addons/postprocessing/UnrealBloomPass.js'),
        import('three/addons/postprocessing/OutputPass.js'),
      ])
      const c = new EffectComposer(renderer)
      c.addPass(new RenderPass(scene, camera))
      const b = new UnrealBloomPass(new Vector2(Math.max(1, W), Math.max(1, H)), .95, .55, 0)
      b.enabled = pal.night
      c.addPass(b)
      c.addPass(new OutputPass())
      c.setSize(Math.max(1, W), Math.max(1, H))
      composer = c
      bloom = b
    } catch {
      composer = null
      bloom = null
    } finally {
      bloomLoading = false
    }
  }

  function applyTheme() {
    pal = palette()
    buildStatics()
    for (const tr of trains) if (tr.state !== 'back') tr.color.copy(pal.vendors[tr.vi])
    for (const d of sparks) d.color.copy(pal.trunk)
    mat.blending = pal.night ? AdditiveBlending : NormalBlending
    mat.premultipliedAlpha = !pal.night
    mat.needsUpdate = true
    if (pal.night) void ensureBloom()
    if (bloom) bloom.enabled = pal.night
    mat.uniforms.uBoost.value = pal.night ? 1 : 1.3
    ;(mat.uniforms.uRipTint.value as Color).copy(pal.trunk)
    if (renderer) renderer.toneMapping = pal.night ? ACESFilmicToneMapping : NoToneMapping
  }
  applyTheme()
  new MutationObserver(() => { applyTheme() }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

  const tags = [...root.querySelectorAll<HTMLElement>('[data-tag]')]
  const anchor: Record<string, Vector3> = { gate: branches[0].gate, main: trunk.getPointAt(.86) }
  const proj = new Vector3()
  function placeTags() {
    for (const el of tags) {
      proj.copy(anchor[el.dataset.tag!]).applyMatrix4(yard.matrixWorld).project(camera)
      const x = ((proj.x + 1) / 2) * W + (el.dataset.tag === 'gate' ? 34 : 18), y = ((1 - proj.y) / 2) * H - 5
      el.style.visibility = x > 0 && x + el.offsetWidth < W && y > 0 && y < H - 12 ? '' : 'hidden'
      el.style.transform = `translate(${x}px, ${y}px)`
    }
  }

  let px = 0, py = 0, tx = 0, ty = 0
  addEventListener('pointermove', (e) => { tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5 }, { passive: true })
  function resize() {
    W = root.clientWidth; H = root.clientHeight
    if (!W || !H || !renderer) return
    small = phoneMQ.matches; stacked = stackMQ.matches
    renderer.setSize(W, H, false)
    if (composer) composer.setSize(W, H)
    if (bloom) bloom.resolution.set(W, H)
    camera.aspect = W / H; camera.fov = 30
    if (stacked) camera.setViewOffset(W, H * 1.3, 0, 0, W, H); else camera.setViewOffset(W * 1.3, H, 0, 0, W, H)
    camera.updateProjectionMatrix()
    mat.uniforms.uScale.value = (H * dpr / 2) * camera.projectionMatrix.elements[5]
  }
  resize()
  new ResizeObserver(() => { resize() }).observe(root)

  const target = new Vector3()
  let clock = 0
  function frame(dt: number) {
    clock += dt
    px += (tx - px) * Math.min(1, dt * 2); py += (ty - py) * Math.min(1, dt * 2)
    const intro = 1 - easeOut(clock / 3.4)
    const az = .22 * Math.sin(clock * .045) + px * .22 - .12 * intro, el = .78 + py * .08 + .12 * intro
    target.set(stacked ? -1 : -1.5, 0, stacked ? 1 : 0)
    const dist = (small ? 23 : stacked ? 24 : 31) * (1 + .16 * intro)
    camera.position.set(target.x + Math.sin(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, target.z + Math.cos(az) * Math.cos(el) * dist)
    camera.lookAt(target)
    yard.updateMatrixWorld()
    mat.uniforms.uReveal.value = reveal
    if (pal.night && composer) composer.render(); else if (renderer) renderer.render(scene, camera)
    placeTags()
  }

  // Compact warmup spreads trains without blocking initial paint
  reveal = 1.2
  for (let i = 0; i < 45; i++) step(.15, i * .15)
  sparks.length = 0; rip.set(-99, -99, -99, -99); lastRip = -99
  reveal = 0
  let visible = true, last = performance.now(), time = 15
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = performance.now() }).observe(root)
  function loop(now: number) {
    requestAnimationFrame(loop)
    if (!visible || document.hidden) { last = now; return }
    const dt = Math.min((now - last) / 1000, .05); last = now; time += dt
    reveal = Math.min(1.2, reveal + dt / 2.1)
    step(dt, time); frame(dt)
  }
  requestAnimationFrame(loop)
  root.classList.add('ready')
}
