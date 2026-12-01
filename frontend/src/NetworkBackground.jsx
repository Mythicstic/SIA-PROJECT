import { useEffect, useRef } from "react";

export default function NetworkBackground({
  variant = "light",
  density = 0.9,
  linkDistance = 140,
  mouseRadius = 170,
  overlay = false,
  zIndex = -1,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const palette =
      variant === "dark"
        ? {
            bgTop: "#0b2a4a",
            bgBottom: "#0e4d63",
            dot: "120, 200, 235",
            line: "110, 190, 230",
            glow: "255, 214, 120",
            dotAlpha: 0.85,
            lineAlpha: 0.35,
          }
        : {
            bgTop: "#f4f8fc",
            bgBottom: "#e6f0f8",
            dot: "27, 100, 160",
            line: "40, 120, 180",
            glow: "20, 140, 200",
            dotAlpha: 0.55,
            lineAlpha: 0.22,
          };

    let w = 0;
    let h = 0;
    let dpr = 1;
    let particles = [];
    let raf = 0;
    const mouse = { x: -9999, y: -9999, active: false };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(Math.round(((w * h) / 10000) * density), 140);
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        r: Math.random() * 1.6 + 1,
      }));
    };

    const draw = () => {
      if (overlay) {
        ctx.clearRect(0, 0, w, h);
      } else {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, palette.bgTop);
        g.addColorStop(1, palette.bgBottom);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      if (mouse.active) {
        const rg = ctx.createRadialGradient(
          mouse.x, mouse.y, 0, mouse.x, mouse.y, mouseRadius * 1.6
        );
        rg.addColorStop(0, `rgba(${palette.glow}, 0.16)`);
        rg.addColorStop(1, `rgba(${palette.glow}, 0)`);
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);
      }

      for (const p of particles) {
        if (!reduceMotion) {
          p.x += p.vx;
          p.y += p.vy;
        }
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;

        if (mouse.active && !reduceMotion) {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const d = Math.hypot(dx, dy);
          if (d < mouseRadius && d > 0.01) {
            const force = (1 - d / mouseRadius) * 1.2;
            p.x += (dx / d) * force;
            p.y += (dy / d) * force;
          }
        }
      }

      ctx.lineWidth = 1;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < linkDistance) {
            const alpha = (1 - d / linkDistance) * palette.lineAlpha;
            ctx.strokeStyle = `rgba(${palette.line}, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        if (mouse.active) {
          const d = Math.hypot(a.x - mouse.x, a.y - mouse.y);
          if (d < mouseRadius * 1.3) {
            const alpha = (1 - d / (mouseRadius * 1.3)) * 0.5;
            ctx.strokeStyle = `rgba(${palette.glow}, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.stroke();
          }
        }
      }

      ctx.fillStyle = `rgba(${palette.dot}, ${palette.dotAlpha})`;
      for (const p of particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };

    const onMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    };
    const onLeave = () => {
      mouse.active = false;
    };
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(draw);
    };

    resize();
    raf = requestAnimationFrame(draw);

    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [variant, density, linkDistance, mouseRadius, overlay]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex,
        pointerEvents: "none",
      }}
    />
  );
}