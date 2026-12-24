"use client";

import { useEffect, useRef } from "react";

import {
  BLOCK_GROUP,
  createShape,
  type ShapeName,
  type ShapePoint,
} from "@/components/home/point-shapes";

/** Resting tilt, and how far each shape sways from side to side. */
const POSE: Record<ShapeName, { tilt: number; sway: number }> = {
  nyu: { tilt: 0.12, sway: 0.55 },
  ai: { tilt: 0.62, sway: 0.5 },
  work: { tilt: 0.28, sway: 0.4 },
  ball: { tilt: 0.3, sway: 0 },
  music: { tilt: 0.72, sway: 0.3 },
  lang: { tilt: 0.05, sway: 0.42 },
};

const STACKED_QUERY = "(max-width: 1023px)";
const CAMERA = 3.4;

type Controller = {
  setShape: (shape: ShapeName) => void;
  setHighlight: (project: number | null) => void;
  destroy: () => void;
};

const createCloud = (
  canvas: HTMLCanvasElement,
  blocks: number,
): Controller | null => {
  const context = canvas.getContext("2d");
  if (!context) return null;

  const stacked = window.matchMedia(STACKED_QUERY);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const total = stacked.matches ? 2200 : 4600;
  const styles = getComputedStyle(canvas);
  const ink = `hsl(${styles.getPropertyValue("--home-ink")})`;
  const accent = `hsl(${styles.getPropertyValue("--home-accent")})`;

  const current = Float32Array.from(
    { length: total * 3 },
    () => (Math.random() - 0.5) * 4,
  );
  const easing = Float32Array.from(
    { length: total },
    () => 0.045 + Math.random() * 0.09,
  );

  let shape: ShapeName | null = null;
  let target: ShapePoint[] = [];
  let highlight: number | null = null;
  let width = 0;
  let height = 0;
  let tilt = 0.3;
  let dragYaw = 0;
  let dragTilt = 0;
  let pointer: { id: number; x: number; y: number } | null = null;
  let visible = true;
  let frame = 0;
  let previous = 0;

  const draw = (time: number) => {
    if (!shape || !width) return;

    const seconds = time / 1000;
    // Ease by elapsed time so 60 Hz and 120 Hz screens morph at the same speed.
    const steps = Math.min(4, Math.max(0, (time - previous) / (1000 / 60)));
    previous = time;

    const isStacked = stacked.matches;
    const radius = isStacked
      ? Math.min(width * 0.31, height * 0.31)
      : Math.min(width * 0.19, height * 0.29);
    const centerX = isStacked ? width / 2 : width * 0.74;
    const centerY = height * (isStacked ? 0.55 : 0.46);
    const dot = isStacked ? 1.5 : 2;
    const pose = POSE[shape];

    tilt = still ? pose.tilt : tilt + (pose.tilt - tilt) * (1 - 0.94 ** steps);
    const yaw =
      dragYaw +
      (still ? 0.3 : shape === "ball" ? seconds * 0.5 : Math.sin(seconds * 0.45) * pose.sway);
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const cosTilt = Math.cos(tilt + dragTilt);
    const sinTilt = Math.sin(tilt + dragTilt);
    const accentGroup = highlight === null ? -1 : BLOCK_GROUP + highlight;
    const accented: number[] = [];

    context.clearRect(0, 0, width, height);
    context.fillStyle = ink;

    for (let i = 0; i < total; i++) {
      const [toX, restY, toZ, group] = target[i];
      let toY = restY;
      if (shape === "music") {
        const distance = Math.hypot(toX, toZ);
        toY =
          Math.sin(distance * 9 - (still ? 0 : seconds * 3.2)) *
          0.15 *
          (1.15 - distance * 0.6);
      }

      const at = i * 3;
      const ease = still ? 1 : 1 - (1 - easing[i]) ** steps;
      const x = (current[at] += (toX - current[at]) * ease);
      const y = (current[at + 1] += (toY - current[at + 1]) * ease);
      const z = (current[at + 2] += (toZ - current[at + 2]) * ease);

      const turnedX = x * cosYaw - z * sinYaw;
      const turnedZ = x * sinYaw + z * cosYaw;
      const tiltedY = y * cosTilt - turnedZ * sinTilt;
      const depth = y * sinTilt + turnedZ * cosTilt;
      const scale = CAMERA / Math.max(0.5, CAMERA + depth);
      const screenX = centerX + turnedX * radius * scale;
      const screenY = centerY + tiltedY * radius * scale;
      const size = Math.max(0.7, dot * scale * (1.05 - depth * 0.42));

      if (group === 1 || group === accentGroup) accented.push(screenX, screenY, size);
      else context.fillRect(screenX, screenY, size, size);
    }

    context.fillStyle = accent;
    for (let i = 0; i < accented.length; i += 3) {
      context.fillRect(accented[i], accented[i + 1], accented[i + 2], accented[i + 2]);
    }
  };

  const tick = (time: number) => {
    draw(time);
    frame = visible ? requestAnimationFrame(tick) : 0;
  };
  const start = () => {
    if (still || frame || !visible) return;
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const redrawIfStill = () => {
    if (still) draw(0);
  };

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    // Resizing clears the canvas, so repaint now instead of flashing blank.
    draw(still ? 0 : performance.now());
  };

  const onPointerDown = (event: PointerEvent) => {
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (pointer?.id !== event.pointerId) return;
    dragYaw -= (event.clientX - pointer.x) * 0.008;
    // Vertical touch drags belong to page scrolling.
    if (event.pointerType === "mouse") {
      dragTilt = Math.max(
        -0.7,
        Math.min(0.7, dragTilt - (event.clientY - pointer.y) * 0.005),
      );
    }
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    redrawIfStill();
  };
  const onPointerEnd = () => {
    pointer = null;
  };

  const resizeObserver = new ResizeObserver(resize);
  const visibilityObserver = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    start();
  });

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);
  resizeObserver.observe(canvas);
  visibilityObserver.observe(canvas);

  return {
    setShape(next) {
      if (next === shape) return;
      shape = next;
      target = createShape(next, total, { blocks, fontFamily: styles.fontFamily });
      redrawIfStill();
      start();
    },
    setHighlight(project) {
      highlight = project;
      redrawIfStill();
    },
    destroy() {
      visible = false;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
    },
  };
};

type PointCloudProps = {
  shape: ShapeName;
  blocks: number;
  highlight: number | null;
  className?: string;
};

export const PointCloud = ({ shape, blocks, highlight, className }: PointCloudProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cloudRef = useRef<Controller | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    const cloud = createCloud(canvasRef.current, blocks);
    cloudRef.current = cloud;
    return () => {
      cloud?.destroy();
      cloudRef.current = null;
    };
  }, [blocks]);

  useEffect(() => {
    cloudRef.current?.setShape(shape);
  }, [shape, blocks]);

  useEffect(() => {
    cloudRef.current?.setHighlight(highlight);
  }, [highlight, blocks]);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
};
