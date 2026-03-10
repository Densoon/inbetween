/**
 * UploadZone – drag-and-drop / click-to-upload image input.
 * Props:
 *   label       – "Frame A" / "Frame B"
 *   sublabel    – descriptive text
 *   accent      – CSS color string for this zone's highlight
 *   value       – current { file, url } or null
 *   onChange    – callback({ file, url })
 */

import { useRef, useState } from "react";

export default function UploadZone({ label, sublabel, accent, value, onChange }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef();

  const handle = (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    onChange({ file, url });
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    handle(file);
  };

  return (
    <div
      className={`upload-zone ${value ? "has-image" : ""} ${dragging ? "drag-over" : ""}`}
      style={{ "--accent-color": accent }}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      onClick={() => inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={(e) => handle(e.target.files[0])}
      />

      {value ? (
        <div className="zone-preview-wrap">
          <img src={value.url} alt={label} className="zone-preview" />
          <span className="zone-replace">Click to replace</span>
        </div>
      ) : (
        <>
          <span className="zone-icon">⬆</span>
          <span className="zone-label">{label}</span>
          <span className="zone-sublabel">{sublabel}</span>
          <span className="zone-hint">PNG / JPEG</span>
          <span className="zone-drag-hint">← Hier klicken oder Bild reinziehen</span>
        </>
      )}
    </div>
  );
}
