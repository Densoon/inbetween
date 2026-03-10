/**
 * DownloadBar – export buttons (GIF, ZIP, individual PNGs).
 */

export default function DownloadBar({ gifUrl, zipUrl, frames }) {
  return (
    <div className="download-bar">
      <span className="download-label">Export ↓</span>

      <a href={gifUrl} download="animation.gif" className="btn-download btn-gif">
        ⬇ GIF animation
      </a>

      <a href={zipUrl} download="frames.zip" className="btn-download btn-zip">
        ⬇ PNG sequence (.zip)
      </a>
    </div>
  );
}
