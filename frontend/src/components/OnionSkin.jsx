/**
 * OnionSkin – animator's onion-skin overlay view.
 * Shows Frame A (red tint) and Frame B (blue tint) overlaid on top of
 * a selected inbetween frame so animators can judge arc and spacing.
 *
 * Props:
 *   frameAUrl  – local blob URL of the original uploaded Frame A
 *   frameBUrl  – local blob URL of the original uploaded Frame B
 *   frames     – list of server-relative URLs for all generated frames
 */

import { useState } from "react";

const BASE = "http://localhost:8000";

export default function OnionSkin({ frameAUrl, frameBUrl, frames }) {
  const [opacityA, setOpacityA] = useState(0.4);
  const [opacityB, setOpacityB] = useState(0.4);
  const [frameIdx, setFrameIdx] = useState(Math.floor(frames.length / 2));

  // Middle frame is the "current" drawing reference
  const currentFrame = BASE + frames[frameIdx];

  return (
    <div className="onion-skin">
      {/* Controls */}
      <div className="onion-controls">
        <div className="onion-control">
          <label style={{ color: "var(--accent-a)" }}>Frame A opacity</label>
          <input
            type="range" min={0} max={1} step={0.05}
            value={opacityA}
            onChange={(e) => setOpacityA(Number(e.target.value))}
            className="slider"
          />
          <span style={{ fontSize: 11, color: "var(--muted)" }}>{Math.round(opacityA * 100)}%</span>
        </div>

        <div className="onion-control">
          <label style={{ color: "var(--accent-b)" }}>Frame B opacity</label>
          <input
            type="range" min={0} max={1} step={0.05}
            value={opacityB}
            onChange={(e) => setOpacityB(Number(e.target.value))}
            className="slider"
          />
          <span style={{ fontSize: 11, color: "var(--muted)" }}>{Math.round(opacityB * 100)}%</span>
        </div>

        <div className="onion-control">
          <label>Reference frame</label>
          <input
            type="range" min={0} max={frames.length - 1} step={1}
            value={frameIdx}
            onChange={(e) => setFrameIdx(Number(e.target.value))}
            className="slider"
          />
          <span style={{ fontSize: 11, color: "var(--muted)" }}>
            Frame {frameIdx + 1} of {frames.length}
          </span>
        </div>
      </div>

      {/* Stacked canvas */}
      <div className="onion-canvas-wrap" style={{ width: "100%", maxWidth: 600 }}>
        {/* Base / reference frame */}
        <img src={currentFrame} alt="current frame" className="onion-base" style={{ width: "100%" }} />

        {/* Frame A overlay – warm tint via CSS mix-blend + opacity */}
        <img
          src={frameAUrl}
          alt="Frame A overlay"
          className="onion-layer"
          style={{
            opacity: opacityA,
            mixBlendMode: "screen",
            filter: "sepia(1) saturate(3) hue-rotate(-30deg)", /* amber tint */
          }}
        />

        {/* Frame B overlay – cool tint */}
        <img
          src={frameBUrl}
          alt="Frame B overlay"
          className="onion-layer"
          style={{
            opacity: opacityB,
            mixBlendMode: "screen",
            filter: "sepia(1) saturate(3) hue-rotate(200deg)", /* violet tint */
          }}
        />
      </div>

      <p style={{ marginTop: 12, fontSize: 11, color: "var(--muted)" }}>
        <span style={{ color: "var(--accent-a)" }}>■</span> Frame A &nbsp;
        <span style={{ color: "var(--accent-b)" }}>■</span> Frame B &nbsp;
        · Adjust opacity sliders to fine-tune the onion-skin overlay.
      </p>
    </div>
  );
}
