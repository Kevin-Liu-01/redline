"use client";

import { useEffect, useRef, useState } from "react";
import { IsoPoster } from "@/components/iso-poster";
import { type Box, CARD, FLAG_LINES, FRAME, SLABS, STRIKES, TETHER } from "@/lib/scene-model";

type Palette = Record<"ink" | "ctx" | "add" | "flag" | "red" | "card", string>;

function palette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim() || "#888";
  return { ink: v("--cel-ink"), ctx: v("--cel-ctx"), add: v("--cel-add"), flag: v("--cel-flag"), red: v("--red"), card: v("--raise") };
}

/**
 * The hero object, live: the same model as the poster, cel-shaded with three tones and ink edges so it reads as a
 * drawing. three.js loads after first paint, only when the hero is on screen; the poster stays for reduced motion.
 */
export function HeroScene() {
  const host = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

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
      const canvas = document.createElement("canvas");
      canvas.className = "scene-canvas";
      canvas.setAttribute("aria-hidden", "true");
      el.appendChild(canvas);
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
      camera.position.set(20, 20, 20);
      camera.lookAt(0, 0, 0);

      const tones = new THREE.DataTexture(new Uint8Array([70, 165, 255]), 3, 1, THREE.RedFormat);
      tones.minFilter = tones.magFilter = THREE.NearestFilter;
      tones.needsUpdate = true;
      scene.add(new THREE.AmbientLight(0xffffff, 0.75));
      const sun = new THREE.DirectionalLight(0xffffff, 1.7);
      sun.position.set(-2, 10, 4);
      scene.add(sun);

      const world = new THREE.Group();
      scene.add(world);
      const edgeMat = new THREE.LineBasicMaterial({ color: 0x000000 });
      const mats: Record<keyof Palette, InstanceType<typeof THREE.MeshToonMaterial>> = {
        ink: new THREE.MeshToonMaterial({ gradientMap: tones }), ctx: new THREE.MeshToonMaterial({ gradientMap: tones }),
        add: new THREE.MeshToonMaterial({ gradientMap: tones }), flag: new THREE.MeshToonMaterial({ gradientMap: tones }),
        red: new THREE.MeshToonMaterial({ gradientMap: tones }), card: new THREE.MeshToonMaterial({ gradientMap: tones }),
      };
      const paint = () => {
        const p = palette();
        (Object.keys(mats) as (keyof Palette)[]).forEach((k) => mats[k].color.set(p[k]));
        edgeMat.color.set(p.ink);
      };
      paint();

      const geoms: { dispose(): void }[] = [];
      const make = (b: Box, mat: keyof Palette, anchorLeft = false) => {
        const g = new THREE.BoxGeometry(b.w, b.h, b.d);
        if (anchorLeft) g.translate(b.w / 2, 0, 0);
        const e = new THREE.EdgesGeometry(g);
        geoms.push(g, e);
        const mesh = new THREE.Mesh(g, mats[mat]);
        mesh.add(new THREE.LineSegments(e, edgeMat));
        mesh.position.set(anchorLeft ? b.x - b.w / 2 : b.x, b.y, b.z);
        world.add(mesh);
        return mesh;
      };
      const slabs = SLABS.map((s) => ({ mesh: make(s, s.kind), y: s.y, line: s.line }));
      const strikes = STRIKES.map((s) => make(s, "red", true));
      const tether = make(TETHER, "red", true);
      const card = make(CARD, "card");
      const pen = new THREE.Group();
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), mats.red);
      tip.rotation.z = Math.PI;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 6), mats.ink);
      body.position.y = 1.35;
      pen.add(tip, body);
      pen.rotation.z = -0.5;
      pen.rotation.x = 0.35;
      world.add(pen);

      const resize = () => {
        const w = el.clientWidth, h = el.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        // Fit FRAME inside the canvas without stretching, centered, exactly as the poster's viewBox does.
        const scale = Math.max(FRAME.w / w, FRAME.h / h);
        const cx = FRAME.x + FRAME.w / 2, cy = -(FRAME.y + FRAME.h / 2);
        camera.left = cx - (w * scale) / 2; camera.right = cx + (w * scale) / 2;
        camera.top = cy + (h * scale) / 2; camera.bottom = cy - (h * scale) / 2;
        camera.updateProjectionMatrix();
      };
      resize();

      let pointerX = 0, pointerY = 0, rotY = 0, rotX = 0, raf = 0, visible = true;
      const t0 = performance.now();
      const DRAW = 1.4;
      const frame = (now: number) => {
        const t = (now - t0) / 1000;
        // The pen strikes each flagged line in turn, then lifts away.
        strikes.forEach((m, i) => {
          const k = reduced ? 1 : Math.min(1, Math.max(0, (t - 0.3 - i * DRAW) / DRAW));
          m.scale.x = Math.max(0.0001, 1 - Math.pow(1 - k, 3));
        });
        const tk = reduced ? 1 : Math.min(1, Math.max(0, (t - 0.3 - STRIKES.length * DRAW) / 0.6));
        tether.scale.x = Math.max(0.0001, tk);
        card.scale.setScalar(reduced ? 1 : Math.max(0.0001, Math.min(1, (t - 0.3 - STRIKES.length * DRAW - 0.3) / 0.4)));
        const active = Math.min(STRIKES.length - 1, Math.floor(Math.max(0, t - 0.3) / DRAW));
        const s = STRIKES[active];
        const prog = strikes[active].scale.x;
        const lift = reduced ? 10 : Math.max(0, t - 0.3 - STRIKES.length * DRAW) * 6;
        pen.position.set(s.x - s.w / 2 + s.w * prog, s.y + 0.3 + lift, s.z + 0.1);
        pen.visible = lift < 8;
        const bob = (line: number) => (reduced ? 0 : Math.sin(t * 1.1 + line * 0.5) * 0.05);
        for (const { mesh, y, line } of slabs) mesh.position.y = y + bob(line);
        strikes.forEach((m, i) => { m.position.y = STRIKES[i].y + bob(FLAG_LINES[i]); });
        tether.position.y = TETHER.y + bob(FLAG_LINES[0]);
        card.position.y = CARD.y + bob(FLAG_LINES[0]);
        rotY += (pointerX * 0.32 - rotY) * 0.06;
        rotX += (pointerY * 0.1 - rotX) * 0.06;
        world.rotation.set(rotX, rotY, 0);
        renderer.render(scene, camera);
        if (!reduced && visible && document.visibilityState === "visible") raf = requestAnimationFrame(frame);
        else raf = 0;
      };
      const kick = () => { if (!raf && !reduced) raf = requestAnimationFrame(frame); };
      raf = requestAnimationFrame((n) => { frame(n); setLive(true); });

      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        pointerX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
        pointerY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
        kick();
      };
      const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
      io.observe(el);
      const ro = new ResizeObserver(() => { resize(); if (reduced) renderer.render(scene, camera); kick(); });
      ro.observe(el);
      const onVis = () => kick();
      const onTheme = () => { paint(); renderer.render(scene, camera); kick(); };
      const mo = new MutationObserver(onTheme);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      const mq = matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", onTheme);
      addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("visibilitychange", onVis);

      dispose = () => {
        cancelAnimationFrame(raf);
        io.disconnect(); ro.disconnect(); mo.disconnect();
        mq.removeEventListener("change", onTheme);
        removeEventListener("pointermove", onMove);
        document.removeEventListener("visibilitychange", onVis);
        geoms.forEach((g) => g.dispose());
        Object.values(mats).forEach((m) => m.dispose());
        renderer.dispose();
        canvas.remove();
      };
    };

    // Load after first paint, and only when the hero is on screen and the visitor isn't saving data.
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData) return;
    const gate = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      gate.disconnect();
      const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (idle) idle(() => void start(), { timeout: 1200 }); else setTimeout(() => void start(), 200);
    });
    gate.observe(el);
    return () => { gate.disconnect(); dispose(); };
  }, []);

  return (
    <div ref={host} className={`scene${live ? " live" : ""}`}>
      <IsoPoster className="scene-poster" />
    </div>
  );
}
