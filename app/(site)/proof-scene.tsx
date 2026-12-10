"use client";

import { useEffect, useRef, useState } from "react";
import hero from "@/app/_data/hero.json";
import { IsoPoster } from "@/components/iso-poster";

/*
 * The homepage proof: a real reviewed file built as a city of characters, printed like a risograph proof.
 * Black ink is a 45-degree halftone of the lit city, red ink is a 15-degree halftone of the flagged code, a little
 * out of register. The pen strikes each flagged line and its characters rise as it passes.
 */

const KEYWORDS = new Set("import from const let var function return if else for of in new async await export type interface class extends throw try catch".split(" "));
const CHAR_W = 0.62;
const ROW = 1.4;
const MAX_COLS = 76;

type Kind = "kw" | "id" | "str" | "num" | "punct";
const HEIGHT: Record<Kind, number> = { kw: 1.7, id: 1.05, num: 0.95, str: 0.55, punct: 0.38 };
const SHADE: Record<Kind, number> = { kw: 0.52, id: 0.8, num: 0.74, str: 0.93, punct: 0.66 };

function classify(line: string): Kind[] {
  const out: Kind[] = new Array(line.length).fill("punct");
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      let j = i + 1;
      while (j < line.length && line[j] !== ch) j += line[j] === "\\" ? 2 : 1;
      out.fill("str", i, Math.min(line.length, j + 1));
      i = j + 1;
    } else if (/[A-Za-z_$]/.test(ch)) {
      let j = i;
      while (j < line.length && /[\w$]/.test(line[j])) j++;
      out.fill(KEYWORDS.has(line.slice(i, j)) ? "kw" : "id", i, j);
      i = j;
    } else if (/\d/.test(ch)) {
      let j = i;
      while (j < line.length && /[\d_.]/.test(line[j])) j++;
      out.fill("num", i, j);
      i = j;
    } else i++;
  }
  return out;
}

const COMPOSITE = /* glsl */ `
  uniform sampler2D tLum; uniform sampler2D tRed;
  uniform vec2 res; uniform vec3 paper; uniform vec3 ink; uniform vec3 red; uniform float cell; uniform vec2 shift;
  varying vec2 vUv;
  float screen(vec2 px, float ang, float dens) {
    float c = cos(ang), s = sin(ang);
    vec2 p = mat2(c, -s, s, c) * px / cell;
    float d = length(fract(p) - 0.5);
    float r = sqrt(clamp(dens, 0.0, 1.0)) * 0.66;
    return 1.0 - smoothstep(r - 0.09, r + 0.09, d);
  }
  float band(float l) { return floor(l * 4.0 + 0.5) / 4.0; }
  void main() {
    vec2 px = vUv * res; vec2 o = 1.0 / res;
    float L = band(texture2D(tLum, vUv).r);
    float e = abs(band(texture2D(tLum, vUv + vec2(o.x, 0.0)).r) - band(texture2D(tLum, vUv - vec2(o.x, 0.0)).r))
            + abs(band(texture2D(tLum, vUv + vec2(0.0, o.y)).r) - band(texture2D(tLum, vUv - vec2(0.0, o.y)).r));
    float edge = smoothstep(0.15, 0.4, e);
    float k = max(screen(px, 0.785, (1.0 - L) * 0.92), edge);
    vec4 R = texture2D(tRed, vUv + shift * o);
    float cov = step(0.02, R.r);
    float rd = cov * (0.38 + 0.5 * (1.0 - R.r));
    float r = cov * max(screen(px, 0.26, rd), step(0.95, rd));
    vec3 col = mix(paper, red, r * 0.94);
    col = mix(col, ink, k * 0.9);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function ProofScene() {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "live" | "failed">("idle");

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dispose = () => {};
    let started = false;

    const start = async () => {
      if (started) return;
      started = true;
      const THREE = await import("three");
      THREE.ColorManagement.enabled = false;
      const canvas = document.createElement("canvas");
      canvas.className = "proof-canvas";
      canvas.setAttribute("aria-hidden", "true");
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "low-power" });
      } catch {
        setState("failed");
        return;
      }
      el.appendChild(canvas);
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      renderer.setPixelRatio(dpr);

      // The city ------------------------------------------------------------------------------------------
      const lines = hero.lines.map((l) => l.slice(0, MAX_COLS));
      const added = new Set(hero.added);
      const flagged = new Map<number, [number, number][]>();
      for (const f of hero.flags) flagged.set(f.line, [...(flagged.get(f.line) ?? []), ...(f.spans as [number, number][])]);
      const inFlag = (line: number, col: number) => (flagged.get(line) ?? []).some(([s, e]) => col >= s && col < e);
      const cells: { x: number; z: number; h: number; shade: number; line: number; red: boolean }[] = [];
      lines.forEach((text, i) => {
        const kinds = classify(text);
        for (let c = 0; c < text.length; c++) {
          if (text[c] === " ") continue;
          const k = kinds[c];
          cells.push({ x: c * CHAR_W, z: i * ROW, h: HEIGHT[k], shade: SHADE[k], line: i + 1, red: inFlag(i + 1, c) });
        }
      });
      const box = new THREE.BoxGeometry(CHAR_W * 0.84, 1, ROW * 0.62);
      box.translate(0, 0.5, 0);
      const inkMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const blackMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
      const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const redLit = new THREE.MeshLambertMaterial({ color: 0xffffff });

      const plain = cells.filter((c) => !c.red);
      const reds = cells.filter((c) => c.red);
      const base = (y: number) => y;
      const m = new THREE.Matrix4();
      type Mat = InstanceType<typeof THREE.Material>;
      const plainMesh = new THREE.InstancedMesh<typeof box, Mat>(box, inkMat, plain.length + added.size);
      const tmpColor = new THREE.Color();
      plain.forEach((c, i) => {
        const lift = added.has(c.line) ? 0.22 : 0;
        m.makeScale(1, c.h, 1).setPosition(c.x, base(lift), c.z);
        plainMesh.setMatrixAt(i, m);
        plainMesh.setColorAt(i, tmpColor.setScalar(c.shade));
      });
      // Plinths under added lines: the change, raised from the page.
      [...added].forEach((line, j) => {
        const text = lines[line - 1] ?? "";
        const w = Math.max(2, text.trimEnd().length) * CHAR_W;
        const lead = (text.length - text.trimStart().length) * CHAR_W;
        m.makeScale((w - lead + 0.6) / (CHAR_W * 0.84), 0.22, (ROW * 0.92) / (ROW * 0.62)).setPosition(lead + (w - lead) / 2 - CHAR_W / 2, 0, (line - 1) * ROW);
        plainMesh.setMatrixAt(plain.length + j, m);
        plainMesh.setColorAt(plain.length + j, tmpColor.setScalar(0.88));
      });
      const redMesh = new THREE.InstancedMesh<typeof box, Mat>(box, redLit, reds.length);
      const setRed = (rise: (line: number) => number) => {
        reds.forEach((c, i) => {
          const lift = added.has(c.line) ? 0.22 : 0;
          m.makeScale(1, c.h * (1 + rise(c.line) * 1.4), 1).setPosition(c.x, lift, c.z);
          redMesh.setMatrixAt(i, m);
        });
        redMesh.instanceMatrix.needsUpdate = true;
      };
      setRed(() => 0);

      // The pen and its strikes: one bar across each flagged line, drawn left to right.
      const flagLines = [...flagged.keys()].sort((a, b) => a - b);
      const strikeGeo = new THREE.BoxGeometry(1, 0.16, 0.16);
      strikeGeo.translate(0.5, 0, 0);
      const strikes = flagLines.map((line) => {
        const spans = flagged.get(line)!;
        const s = Math.min(...spans.map((x) => x[0])), e = Math.max(...spans.map((x) => x[1]));
        const mesh = new THREE.Mesh<typeof strikeGeo, Mat>(strikeGeo, redLit);
        mesh.position.set((s - 1.2) * CHAR_W, 2.9, (line - 1) * ROW);
        mesh.userData.len = (e - s + 2.4) * CHAR_W;
        mesh.scale.x = 0.0001;
        return mesh;
      });
      const pen = new THREE.Group();
      const body = new THREE.Mesh<InstanceType<typeof THREE.CylinderGeometry>, Mat>(new THREE.CylinderGeometry(0.22, 0.22, 4.2, 10), inkMat);
      body.position.y = 2.5;
      const tip = new THREE.Mesh<InstanceType<typeof THREE.ConeGeometry>, Mat>(new THREE.ConeGeometry(0.22, 0.7, 10), redLit);
      tip.rotation.z = Math.PI;
      tip.position.y = 0.05;
      pen.add(body, tip);
      pen.rotation.set(0.35, 0, -0.55);

      const scene = new THREE.Scene();
      scene.add(plainMesh, redMesh, pen, ...strikes);
      scene.add(new THREE.AmbientLight(0xffffff, 1.15));
      const sun = new THREE.DirectionalLight(0xffffff, 2.5);
      sun.position.set(-6, 14, 9);
      scene.add(sun);
      const fill = new THREE.DirectionalLight(0xffffff, 0.7);
      fill.position.set(8, 4, -6);
      scene.add(fill);

      // The press: two passes into targets, then the halftone composite ---------------------------------------
      const tLum = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
      const tRed = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
      const css = () => getComputedStyle(document.documentElement);
      const colorOf = (name: string, fallback: string) => new THREE.Color(css().getPropertyValue(name).trim() || fallback);
      const uniforms = {
        tLum: { value: tLum.texture }, tRed: { value: tRed.texture }, res: { value: new THREE.Vector2(1, 1) },
        paper: { value: colorOf("--bg", "#f7f6f3") }, ink: { value: colorOf("--ink", "#161514") }, red: { value: colorOf("--red", "#d2321b") },
        cell: { value: 4.6 * dpr }, shift: { value: new THREE.Vector2(1.6 * dpr, -1.1 * dpr) },
      };
      const post = new THREE.Scene();
      const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: COMPOSITE,
      })));
      const repaint = () => {
        uniforms.paper.value = colorOf("--bg", "#f7f6f3");
        uniforms.ink.value = colorOf("--ink", "#161514");
        uniforms.red.value = colorOf("--red", "#d2321b");
      };

      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
      const fileW = MAX_COLS * CHAR_W * 0.7, fileD = lines.length * ROW;
      let viewH = 26, shiftX = 0, aspect = 1;
      // The frustum, for a view height: the band's own, or a close-up while a flagged line is in focus.
      const frameView = (vh: number) => {
        const halfH = vh / 2, halfW = halfH * aspect;
        camera.left = -halfW + shiftX * 2 * halfW; camera.right = halfW + shiftX * 2 * halfW;
        camera.top = halfH; camera.bottom = -halfH;
        camera.updateProjectionMatrix();
      };
      const resize = () => {
        const w = el.clientWidth, h = el.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        const pw = Math.floor(w * dpr), ph = Math.floor(h * dpr);
        tLum.setSize(pw, ph); tRed.setSize(pw, ph);
        uniforms.res.value.set(pw, ph);
        const wide = w > 980;
        viewH = wide ? 30 : 24;
        shiftX = 0;
        aspect = w / h;
        frameView(viewH);
      };
      resize();

      const draw = () => {
        // Black ink: the city lit in greys; red code prints white here so no black ink lands under the red.
        plainMesh.material = inkMat; redMesh.material = whiteMat; body.material = inkMat; tip.material = whiteMat; strikes.forEach((s) => (s.material = whiteMat));
        renderer.setClearColor(0xffffff, 1);
        renderer.setRenderTarget(tLum); renderer.render(scene, camera);
        // Red ink: only the flagged code, lit; everything else is a black occluder.
        plainMesh.material = blackMat; redMesh.material = redLit; body.material = blackMat; tip.material = redLit; strikes.forEach((s) => (s.material = redLit));
        renderer.setClearColor(0x000000, 1);
        renderer.setRenderTarget(tRed); renderer.render(scene, camera);
        renderer.setRenderTarget(null); renderer.render(post, postCam);
      };

      let pointerX = 0, pointerY = 0, px = 0, py = 0, raf = 0, visible = false, heroVisible = false, lastShot = 0;
      // Focus: the lens panel asks for one flagged line; the camera eases onto it and back.
      let focus: { x: number; z: number; strike: number } | null = null, fk = 0;
      const FOCUS_H = 17;
      const heroEl = document.querySelector<HTMLElement>("[data-proof-windows]");
      // Snapshots of the print fill the headline's letter windows while the hero is on screen. The image is encoded
      // off the main thread and decoded before it swaps in, and only the hero restyles, so no frame waits on it.
      let shooting = false, disposed = false, shotUrl = "";
      const snapshot = (now: number) => {
        if (shooting || !heroEl || !heroVisible || focus || fk > 0.01 || now - lastShot < 2200) return;
        lastShot = now;
        shooting = true;
        canvas.toBlob((blob) => {
          if (!blob || disposed) { shooting = false; return; }
          const url = URL.createObjectURL(blob);
          const img = new Image();
          img.src = url;
          img.decode().then(() => {
            if (disposed) return URL.revokeObjectURL(url);
            const style = heroEl.style;
            style.setProperty("--proof-img", `url(${url})`);
            style.setProperty("--proof-size", "760px auto");
            if (shotUrl) URL.revokeObjectURL(shotUrl);
            shotUrl = url;
          }, () => URL.revokeObjectURL(url)).finally(() => { shooting = false; });
        }, "image/webp", 0.7);
      };
      const t0 = performance.now();
      const STROKE = 1.5;
      const frame = (now: number) => {
        const t = reduced ? 1e6 : (now - t0) / 1000;
        // The camera drifts down the file and back, slowly; the pointer leans the view.
        const drift = reduced ? 0.35 : 0.5 - 0.5 * Math.cos((t / 46) * Math.PI * 2);
        px += (pointerX - px) * 0.05; py += (pointerY - py) * 0.05;
        const target = new THREE.Vector3(fileW * 0.62 + px * 3, 0, 6 + drift * Math.max(0, fileD - 16) + py * 2);
        fk += ((focus ? 1 : 0) - fk) * 0.09;
        const e = fk * fk * (3 - 2 * fk);
        if (focus) target.lerp(new THREE.Vector3(focus.x, 0.6, focus.z), e);
        else if (fk > 0.001) target.lerp(new THREE.Vector3(lastFocus.x, 0.6, lastFocus.z), e);
        frameView(viewH + (FOCUS_H - viewH) * e);
        camera.position.copy(target).add(new THREE.Vector3(7 + px * 5 * (1 - e), 36, 27));
        camera.lookAt(target);
        // The pen strikes each flagged line in turn, then lifts away.
        const step = focus ? Math.max(flagLines.length, Math.max(0, t - 0.6) / STROKE) : Math.max(0, t - 0.6) / STROKE;
        const active = Math.min(flagLines.length - 1, Math.floor(step));
        strikes.forEach((s, i) => { s.scale.x = Math.max(0.0001, s.userData.len * Math.min(1, Math.max(0, step - i))); });
        const rise = (line: number) => { const i = flagLines.indexOf(line); const k = Math.min(1, Math.max(0, step - i - 0.2)); return 1 - Math.pow(1 - k, 3); };
        setRed(rise);
        const cur = strikes[active];
        const done = step >= flagLines.length;
        pen.visible = !done || !!focus;
        const at = focus ? strikes[focus.strike] : cur;
        if (at) pen.position.set(at.position.x + at.scale.x, at.position.y + 0.1 + (focus ? Math.sin(t * 2.2) * 0.12 : 0), at.position.z);
        draw();
        snapshot(now);
        (window as Window & { __proofTap?: (c: HTMLCanvasElement) => void }).__proofTap?.(canvas);
        if ((!reduced || focus || fk > 0.001) && (visible || heroVisible || focus || fk > 0.001) && document.visibilityState === "visible") raf = requestAnimationFrame(frame);
        else raf = 0;
      };
      const kick = () => { if (!raf && (!reduced || focus || fk > 0.001)) raf = requestAnimationFrame(frame); };
      let lastFocus = { x: 0, z: 0, strike: 0 };
      const host = window as Window & { __proofFocus?: (line: number | null) => void };
      host.__proofFocus = (line) => {
        const spans = line ? flagged.get(line) : undefined;
        if (!line || !spans) { focus = null; kick(); return; }
        const a = Math.min(...spans.map((x) => x[0])), b = Math.max(...spans.map((x) => x[1]));
        focus = { x: ((a + b) / 2) * CHAR_W, z: (line - 1) * ROW, strike: flagLines.indexOf(line) };
        lastFocus = focus;
        kick();
      };
      raf = requestAnimationFrame((n) => { heroVisible = !!heroEl && heroEl.getBoundingClientRect().bottom > 0; lastShot = -1e9; frame(n); setState("live"); });

      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        pointerX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
        pointerY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
        kick();
      };
      const io = new IntersectionObserver((entries) => {
        for (const en of entries) { if (en.target === el) visible = en.isIntersecting; else heroVisible = en.isIntersecting; }
        if (visible || heroVisible) kick();
      });
      io.observe(el);
      if (heroEl) io.observe(heroEl);
      const ro = new ResizeObserver(() => { resize(); if (reduced) frame(performance.now()); kick(); });
      ro.observe(el);
      const onTheme = () => { repaint(); if (reduced) frame(performance.now()); kick(); };
      const mo = new MutationObserver(onTheme);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      const mq = matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", onTheme);
      addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("visibilitychange", kick);

      dispose = () => {
        disposed = true;
        if (shotUrl) URL.revokeObjectURL(shotUrl);
        cancelAnimationFrame(raf);
        delete host.__proofFocus;
        io.disconnect(); ro.disconnect(); mo.disconnect();
        mq.removeEventListener("change", onTheme);
        removeEventListener("pointermove", onMove);
        document.removeEventListener("visibilitychange", kick);
        tLum.dispose(); tRed.dispose(); box.dispose(); strikeGeo.dispose();
        [inkMat, blackMat, whiteMat, redLit].forEach((x) => x.dispose());
        renderer.dispose();
        canvas.remove();
      };
    };

    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData) { setState("failed"); return; }
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(() => void start(), { timeout: 1200 }); else setTimeout(() => void start(), 300);
    return () => dispose();
  }, []);

  return (
    <div ref={host} className={`proof-stage ${state}`}>
      {state === "failed" && <IsoPoster className="proof-fallback" />}
    </div>
  );
}
