/**
 * AI Inbetween Helper – Main App
 * Animators upload two keyframes and receive AI-interpolated inbetween frames.
 */

import { useState, useRef, useCallback } from "react";
import UploadZone from "./components/UploadZone";
import FrameStrip from "./components/FrameStrip";
import OnionSkin from "./components/OnionSkin";
import DownloadBar from "./components/DownloadBar";
import "./App.css";

const API = "http://localhost:8000/api";

export default function App() {
  const [frameA, setFrameA] = useState(null);   // { file, url }
  const [frameB, setFrameB] = useState(null);
  const [numFrames, setNumFrames] = useState(4);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);    // API response JSON
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("strip"); // "strip" | "onion"

  const handleGenerate = useCallback(async () => {
    if (!frameA || !frameB) return;
    setLoading(true);
    setError(null);
    setResult(null);

    const body = new FormData();
    body.append("frame_a", frameA.file);
    body.append("frame_b", frameB.file);
    body.append("num_frames", numFrames);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 Min
      const res = await fetch(`${API}/interpolate`, {
        method: "POST",
        body,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || res.statusText || "Server error");
      }
      const data = await res.json();
      setResult(data);
      setActiveTab("strip");
    } catch (e) {
      if (e.name === "AbortError") {
        setError("Zeit überschritten (max. 2 Min). Versuch kleinere Bilder oder weniger Zwischenbilder.");
      } else {
        setError(e.message || "Verbindung fehlgeschlagen – läuft das Backend auf http://localhost:8000?");
      }
    } finally {
      setLoading(false);
    }
  }, [frameA, frameB, numFrames]);

  const canGenerate = frameA && frameB && !loading;

  return (
    <div className="app">
      {/* ── Header ── */}
      <header className="header">
        <div className="header-inner">
          <div className="logo">
            <span className="logo-mark">◈</span>
            <div>
              <span className="logo-title">AI Inbetween</span>
              <span className="logo-sub">Helper</span>
            </div>
          </div>
          <p className="tagline">
            Upload two keyframes · Get smooth inbetweens · Export your sequence
          </p>
        </div>
      </header>

      <main className="main">
        {/* ── Upload Section ── */}
        <section className="upload-section">
          <h2 className="upload-section-title">Bilder hier ablegen oder klicken</h2>
          <div className="upload-grid">
            <UploadZone
              label="Frame A"
              sublabel="First Keyframe"
              accent="var(--accent-a)"
              value={frameA}
              onChange={setFrameA}
            />

            <div className="middle-controls">
              <div className="arrow-track">
                {[...Array(numFrames)].map((_, i) => (
                  <span key={i} className="dot-frame" />
                ))}
                <span className="arrow-line" />
              </div>

              <div className="slider-block">
                <label className="slider-label">
                  Inbetween Frames
                  <span className="slider-value">{numFrames}</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={numFrames}
                  onChange={(e) => setNumFrames(Number(e.target.value))}
                  className="slider"
                />
                <div className="slider-ticks">
                  <span>1</span><span>5</span><span>10</span>
                </div>
              </div>

              <button
                className={`btn-generate ${loading ? "loading" : ""}`}
                onClick={handleGenerate}
                disabled={!canGenerate}
              >
                {loading ? (
                  <>
                    <span className="spinner" />
                    Generating…
                  </>
                ) : (
                  <>
                    <span>◈</span> Generate Inbetweens
                  </>
                )}
              </button>
            </div>

            <UploadZone
              label="Frame B"
              sublabel="Last Keyframe"
              accent="var(--accent-b)"
              value={frameB}
              onChange={setFrameB}
            />
          </div>
        </section>

        {/* ── Error ── */}
        {error && (
          <div className="error-banner">
            ⚠ {error}
          </div>
        )}

        {/* ── Results ── */}
        {result && (
          <section className="results-section">
            <div className="results-header">
              <div className="results-meta">
                <span className="badge">{result.total_frames} frames</span>
                <span className="badge badge-method">{result.method}</span>
              </div>
              <div className="tab-group">
                <button
                  className={`tab ${activeTab === "strip" ? "active" : ""}`}
                  onClick={() => setActiveTab("strip")}
                >
                  Frame Strip
                </button>
                <button
                  className={`tab ${activeTab === "onion" ? "active" : ""}`}
                  onClick={() => setActiveTab("onion")}
                >
                  Onion Skin
                </button>
                <button
                  className={`tab ${activeTab === "gif" ? "active" : ""}`}
                  onClick={() => setActiveTab("gif")}
                >
                  Preview GIF
                </button>
              </div>
            </div>

            {activeTab === "strip" && (
              <FrameStrip
                frames={result.frames}
                inbetweenIndices={result.inbetween_indices}
              />
            )}

            {activeTab === "onion" && (
              <OnionSkin
                frameAUrl={frameA.url}
                frameBUrl={frameB.url}
                frames={result.frames}
              />
            )}

            {activeTab === "gif" && (
              <div className="gif-preview">
                <img
                  src={`http://localhost:8000${result.gif_url}`}
                  alt="Animated preview"
                  className="gif-img"
                />
                <p className="gif-caption">
                  {result.total_frames} frames · ~{result.total_frames * 100}ms loop
                </p>
              </div>
            )}

            <DownloadBar
              gifUrl={`http://localhost:8000${result.gif_url}`}
              zipUrl={`http://localhost:8000${result.zip_url}`}
              frames={result.frames}
            />
          </section>
        )}
      </main>

      <footer className="footer">
        AI Inbetween Helper · Open-source · Powered by RIFE / PIL interpolation
      </footer>
    </div>
  );
}