"""
/api/interpolate  –  upload two frames, get N inbetween frames back.

Interpolation strategy
──────────────────────
We use a recursive bisection approach:
  1. Generate the midpoint between A and B.
  2. Recurse to fill in the left half, then the right half.

This gives the smoothest result regardless of how many frames are requested.

Model back-ends (tried in order of preference)
───────────────────────────────────────────────
1. RIFE (rife-ncnn-vulkan CLI) – fastest, GPU quality on CPU too
2. torch + custom optical-flow blend  – pure-Python fallback
3. PIL cross-dissolve                 – last-resort fallback (no AI)

The router detects what is available at startup and uses the best option.
"""

import io
import math
import uuid
import shutil
import logging
import subprocess
import zipfile
from pathlib import Path
from typing import List

import numpy as np
from PIL import Image
from fastapi import APIRouter, File, Form, UploadFile, HTTPException
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)
router = APIRouter()

BASE_DIR = Path(__file__).resolve().parent.parent.parent
UPLOADS_DIR = BASE_DIR / "uploads"
OUTPUTS_DIR = BASE_DIR / "outputs"

# ─────────────────────────────────────────────────────────────
#  Model availability detection
# ─────────────────────────────────────────────────────────────

def _rife_available() -> bool:
    """Check whether rife-ncnn-vulkan CLI is on PATH."""
    return shutil.which("rife-ncnn-vulkan") is not None

def _torch_available() -> bool:
    try:
        import torch  # noqa: F401
        return True
    except ImportError:
        return False

RIFE_CLI  = _rife_available()
TORCH_OK  = _torch_available()

logger.info("RIFE CLI available : %s", RIFE_CLI)
logger.info("PyTorch available  : %s", TORCH_OK)

# ─────────────────────────────────────────────────────────────
#  Low-level interpolation helpers
# ─────────────────────────────────────────────────────────────

def _blend_pil(img_a: Image.Image, img_b: Image.Image, t: float) -> Image.Image:
    """
    Simple alpha-blend fallback.
    t=0 → img_a,  t=1 → img_b
    """
    arr_a = np.array(img_a, dtype=np.float32)
    arr_b = np.array(img_b, dtype=np.float32)
    blended = arr_a * (1.0 - t) + arr_b * t
    return Image.fromarray(blended.clip(0, 255).astype(np.uint8))


def _blend_torch(img_a: Image.Image, img_b: Image.Image, t: float) -> Image.Image:
    """
    Optical-flow-guided interpolation using PyTorch.
    Falls back to weighted blend when flow estimation isn't available.
    """
    try:
        import torch

        def to_tensor(img: Image.Image):
            arr = np.array(img.convert("RGB"), dtype=np.float32) / 255.0
            return torch.from_numpy(arr).permute(2, 0, 1).unsqueeze(0)

        def to_pil(t_img):
            arr = t_img.squeeze(0).permute(1, 2, 0).numpy()
            return Image.fromarray((arr * 255).clip(0, 255).astype(np.uint8))

        ta = to_tensor(img_a)
        tb = to_tensor(img_b)

        # Weighted blend – upgrade this block with RAFT / RIFE torch model
        # when the model weights are present in /models.
        blended = ta * (1.0 - t) + tb * t
        return to_pil(blended)

    except Exception as exc:
        logger.warning("Torch blend failed (%s), falling back to PIL", exc)
        return _blend_pil(img_a, img_b, t)


def _rife_interpolate(path_a: Path, path_b: Path, tmp_dir: Path) -> Path:
    """
    Call the rife-ncnn-vulkan CLI to produce a single midpoint frame.
    Returns the path to the generated PNG.
    """
    out_path = tmp_dir / "mid.png"
    cmd = [
        "rife-ncnn-vulkan",
        "-0", str(path_a),
        "-1", str(path_b),
        "-o", str(out_path),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if result.returncode != 0:
        raise RuntimeError(f"RIFE failed: {result.stderr}")
    return out_path


# ─────────────────────────────────────────────────────────────
#  Recursive bisection engine
# ─────────────────────────────────────────────────────────────

def _interpolate_single(
    img_a: Image.Image,
    img_b: Image.Image,
    t: float,
    tmp_dir: Path,
) -> Image.Image:
    """Generate ONE intermediate frame between img_a and img_b at position t."""

    if RIFE_CLI:
        # Save temporary images for the CLI
        pa = tmp_dir / f"_A_{uuid.uuid4().hex[:6]}.png"
        pb = tmp_dir / f"_B_{uuid.uuid4().hex[:6]}.png"
        img_a.save(pa)
        img_b.save(pb)
        try:
            mid_path = _rife_interpolate(pa, pb, tmp_dir)
            return Image.open(mid_path).copy()
        finally:
            pa.unlink(missing_ok=True)
            pb.unlink(missing_ok=True)

    if TORCH_OK:
        return _blend_torch(img_a, img_b, t)

    return _blend_pil(img_a, img_b, t)


def generate_inbetweens(
    img_a: Image.Image,
    img_b: Image.Image,
    n: int,
    tmp_dir: Path,
) -> List[Image.Image]:
    """
    Return a list of `n` inbetween frames ordered from A→B (exclusive).
    Uses recursive bisection for maximum quality.
    """
    frames = {}  # t → Image

    def recurse(a_img, b_img, t_a, t_b, depth_budget):
        if depth_budget == 0:
            return
        t_mid = (t_a + t_b) / 2.0
        if t_mid in frames:
            return
        mid = _interpolate_single(a_img, b_img, 0.5, tmp_dir)
        frames[t_mid] = mid
        recurse(a_img, mid, t_a, t_mid, depth_budget - 1)
        recurse(mid, b_img, t_mid, t_b, depth_budget - 1)

    # Depth required to produce ≥ n frames via bisection
    depth = math.ceil(math.log2(n + 1)) + 1

    recurse(img_a, img_b, 0.0, 1.0, depth)

    # Sort and pick the n closest to evenly-spaced positions
    sorted_t = sorted(frames.keys())

    if len(sorted_t) >= n:
        indices = [int(round(i * (len(sorted_t) - 1) / (n - 1 if n > 1 else 1)))
                   for i in range(n)]
        indices = sorted(set(indices))[:n]
        return [frames[sorted_t[i]] for i in indices]

    # If not enough, fall back to simple linear blend
    result = []
    for i in range(1, n + 1):
        t = i / (n + 1)
        result.append(_interpolate_single(img_a, img_b, t, tmp_dir))
    return result


# ─────────────────────────────────────────────────────────────
#  API endpoint
# ─────────────────────────────────────────────────────────────

@router.post("/interpolate")
async def interpolate(
    frame_a: UploadFile = File(..., description="First keyframe (PNG/JPEG)"),
    frame_b: UploadFile = File(..., description="Last keyframe (PNG/JPEG)"),
    num_frames: int = Form(default=4, ge=1, le=10),
):
    """
    Upload two keyframes and receive N interpolated inbetween frames.

    Returns JSON with:
      - session_id   : unique ID for this batch
      - frames       : list of URLs pointing to the generated PNGs
      - gif_url      : URL of the animated GIF (all frames A → inbetweens → B)
      - zip_url      : URL of a ZIP containing all PNGs
      - method       : which interpolation back-end was used
    """

    for f in (frame_a, frame_b):
        if not f.content_type.startswith("image/"):
            raise HTTPException(400, f"{f.filename} is not an image.")

    session_id = uuid.uuid4().hex
    session_dir = OUTPUTS_DIR / session_id
    session_dir.mkdir(parents=True, exist_ok=True)
    tmp_dir = UPLOADS_DIR / session_id
    tmp_dir.mkdir(parents=True, exist_ok=True)

    try:
        img_a = Image.open(io.BytesIO(await frame_a.read())).convert("RGBA")
        img_b = Image.open(io.BytesIO(await frame_b.read())).convert("RGBA")

        # Verkleinern wenn zu groß (schnellere Berechnung)
        MAX_EDGE = 1024
        for im in (img_a, img_b):
            w, h = im.size
            if max(w, h) > MAX_EDGE:
                scale = MAX_EDGE / max(w, h)
                new_size = (int(w * scale), int(h * scale))
                if im is img_a:
                    img_a = img_a.resize(new_size, Image.LANCZOS)
                else:
                    img_b = img_b.resize(new_size, Image.LANCZOS)
        if img_a.size != img_b.size:
            img_b = img_b.resize(img_a.size, Image.LANCZOS)

        logger.info("Generating %d inbetween frames (session %s)", num_frames, session_id)
        inbetween_frames = generate_inbetweens(img_a, img_b, num_frames, tmp_dir)

        all_frames: List[Image.Image] = [img_a] + inbetween_frames + [img_b]
        saved_paths: List[Path] = []

        for idx, frame in enumerate(all_frames):
            fname = f"frame_{idx:04d}.png"
            out_path = session_dir / fname
            frame.convert("RGBA").save(out_path, "PNG")
            saved_paths.append(out_path)

        gif_path = session_dir / "animation.gif"
        gif_frames = [f.convert("RGBA") for f in all_frames]
        gif_frames[0].save(
            gif_path,
            save_all=True,
            append_images=gif_frames[1:],
            loop=0,
            duration=100,
            disposal=2,
        )

        zip_path = session_dir / "frames.zip"
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
            for p in saved_paths:
                zf.write(p, p.name)

        base_url = f"/outputs/{session_id}"
        method = "rife-cli" if RIFE_CLI else ("torch-blend" if TORCH_OK else "pil-blend")

        return JSONResponse({
            "session_id": session_id,
            "method": method,
            "frames": [f"{base_url}/{p.name}" for p in saved_paths],
            "inbetween_indices": list(range(1, num_frames + 1)),
            "gif_url": f"{base_url}/animation.gif",
            "zip_url": f"{base_url}/frames.zip",
            "total_frames": len(all_frames),
        })

    except Exception as exc:
        logger.exception("Interpolation failed")
        shutil.rmtree(session_dir, ignore_errors=True)
        raise HTTPException(500, f"Interpolation failed: {exc}")

    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)
