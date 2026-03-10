/**
 * FrameStrip – horizontal scrolling filmstrip of all frames.
 * Clicking a frame enlarges it in a lightbox below.
 */

import { useState } from "react";

const BASE = "http://localhost:8000";

export default function FrameStrip({ frames, inbetweenIndices }) {
  const [selected, setSelected] = useState(0);

  const labelFor = (idx) => {
    if (idx === 0) return { text: "KEY A", cls: "key" };
    if (idx === frames.length - 1) return { text: "KEY B", cls: "key" };
    return { text: `INBETWEEN ${idx}`, cls: "inbetween" };
  };

  return (
    <div className="frame-strip">
      {/* Scrollable thumbnail row */}
      <div className="strip-scroll">
        {frames.map((url, idx) => {
          const { text, cls } = labelFor(idx);
          const isKey = cls === "key";
          const isSel = idx === selected;

          return (
            <div
              key={idx}
              className="frame-card"
              onClick={() => setSelected(idx)}
              title={text}
            >
              <img
                src={BASE + url}
                alt={text}
                className={`frame-thumb ${isKey ? "is-key" : ""} ${isSel ? "selected" : ""}`}
              />
              <span className={`frame-label ${cls}`}>{text}</span>
            </div>
          );
        })}
      </div>

      {/* Enlarged view */}
      <div className="frame-lightbox">
        <img
          src={BASE + frames[selected]}
          alt={`Frame ${selected}`}
          className="lightbox-img"
        />
        <p className="lightbox-label">{labelFor(selected).text} · frame {selected + 1} of {frames.length}</p>
      </div>
    </div>
  );
}
