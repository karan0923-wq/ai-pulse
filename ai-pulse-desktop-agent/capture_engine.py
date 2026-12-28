"""
AI Pulse Desktop Agent — Continuous Capture Engine with Frame-Diff (Skydive-style)
- Background `mss` capture loop with adaptive FPS:
    - Idle:   2–4 FPS (default 3 FPS)
    - Active: 8–10 FPS (default 9 FPS) when boost() is called during a task
- Downscales cleanly (default 1024x576, JPEG q=55) for minimal Vision latency
- Zero-dependency fast frame-diff filter (64x36 thumbnail L1 diff) so identical
  frames are skipped and never re-sent to the API
"""

from __future__ import annotations

import io
import threading
import time
from dataclasses import dataclass
from typing import Optional

import mss
import pyautogui
from PIL import Image

DEFAULT_IDLE_FPS = 3.0
DEFAULT_ACTIVE_FPS = 9.0
DEFAULT_CAPTURE_WIDTH = 1024
DEFAULT_JPEG_QUALITY = 55
DIFF_THUMB_SIZE = (64, 36)
DEFAULT_DIFF_THRESHOLD = 1.6  # mean pixel diff (0..255) required to treat frame as changed


@dataclass(frozen=True)
class CapturedFrame:
    jpeg_bytes: bytes
    resized_w: int
    resized_h: int
    orig_w: int
    orig_h: int
    frame_id: int
    captured_at: float
    diff_score: float
    changed: bool


def _compute_thumb_diff(prev_thumb: bytes | None, curr_thumb: bytes) -> float:
    if prev_thumb is None or len(prev_thumb) != len(curr_thumb) or not curr_thumb:
        return 255.0
    total = 0
    # Step by 2 for ultra-low CPU overhead
    count = 0
    for i in range(0, len(curr_thumb), 2):
        total += abs(curr_thumb[i] - prev_thumb[i])
        count += 1
    return float(total) / float(max(1, count))


class ContinuousCaptureEngine:
    def __init__(
        self,
        idle_fps: float = DEFAULT_IDLE_FPS,
        active_fps: float = DEFAULT_ACTIVE_FPS,
        target_width: int = DEFAULT_CAPTURE_WIDTH,
        jpeg_quality: int = DEFAULT_JPEG_QUALITY,
        diff_threshold: float = DEFAULT_DIFF_THRESHOLD,
    ) -> None:
        self.idle_fps = max(1.0, min(6.0, float(idle_fps)))
        self.active_fps = max(self.idle_fps, min(12.0, float(active_fps)))
        self.target_width = max(640, min(1920, int(target_width)))
        self.jpeg_quality = max(35, min(90, int(jpeg_quality)))
        self.diff_threshold = max(0.2, float(diff_threshold))

        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._boosted = False
        self._thread: threading.Thread | None = None
        self._latest: Optional[CapturedFrame] = None
        self._prev_thumb: bytes | None = None
        self._frame_seq = 0
        self.skipped_identical_count = 0

    @property
    def is_running(self) -> bool:
        return self._thread is not None and self._thread.is_alive()

    @property
    def current_fps(self) -> float:
        return self.active_fps if self._boosted else self.idle_fps

    def boost(self) -> None:
        """Raise capture rate to active FPS (8–10 FPS) during an active task."""
        self._boosted = True

    def relax(self) -> None:
        """Drop capture rate back to idle FPS (2–4 FPS) when task finishes."""
        self._boosted = False

    def start(self) -> None:
        if self.is_running:
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._run_loop, name="PulseCaptureEngine", daemon=True)
        self._thread.start()
        print(f"[CAPTURE] Started (idle={self.idle_fps:.0f} FPS, active={self.active_fps:.0f} FPS, width={self.target_width}px)")

    def stop(self) -> None:
        self._stop_event.set()
        self._boosted = False

    def get_latest_frame(self, force_fresh: bool = False) -> Optional[CapturedFrame]:
        with self._lock:
            frame = self._latest
        if force_fresh or frame is None or (time.monotonic() - frame.captured_at) > 1.2:
            return self.capture_once(force_emit=True)
        return frame

    def capture_once(self, force_emit: bool = False) -> Optional[CapturedFrame]:
        try:
            mss_cls = getattr(mss, "MSS", mss.mss)
            with mss_cls() as sct:
                monitor = sct.monitors[1] if len(sct.monitors) > 1 else sct.monitors[0]
                raw = sct.grab(monitor)
                img = Image.frombytes("RGB", raw.size, raw.bgra, "raw", "BGRX")

            orig_w, orig_h = pyautogui.size()
            if img.width > self.target_width:
                ratio = float(self.target_width) / float(img.width)
                new_h = max(1, int(round(img.height * ratio)))
                img = img.resize((self.target_width, new_h), Image.Resampling.BILINEAR)

            thumb = img.convert("L").resize(DIFF_THUMB_SIZE, Image.Resampling.BILINEAR).tobytes()
            diff_score = _compute_thumb_diff(self._prev_thumb, thumb)
            changed = force_emit or (diff_score >= self.diff_threshold)

            if not changed:
                self.skipped_identical_count += 1
                with self._lock:
                    if self._latest is not None:
                        return CapturedFrame(
                            jpeg_bytes=self._latest.jpeg_bytes,
                            resized_w=self._latest.resized_w,
                            resized_h=self._latest.resized_h,
                            orig_w=self._latest.orig_w,
                            orig_h=self._latest.orig_h,
                            frame_id=self._latest.frame_id,
                            captured_at=time.monotonic(),
                            diff_score=diff_score,
                            changed=False,
                        )

            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=self.jpeg_quality)
            self._prev_thumb = thumb
            self._frame_seq += 1
            frame = CapturedFrame(
                jpeg_bytes=buf.getvalue(),
                resized_w=int(img.width),
                resized_h=int(img.height),
                orig_w=int(orig_w),
                orig_h=int(orig_h),
                frame_id=self._frame_seq,
                captured_at=time.monotonic(),
                diff_score=diff_score,
                changed=True,
            )
            with self._lock:
                self._latest = frame
            return frame
        except Exception as err:
            print(f"[CAPTURE ERR] {err}")
            return None

    def _run_loop(self) -> None:
        mss_cls = getattr(mss, "MSS", mss.mss)
        try:
            with mss_cls() as sct:
                monitor = sct.monitors[1] if len(sct.monitors) > 1 else sct.monitors[0]
                while not self._stop_event.is_set():
                    t0 = time.monotonic()
                    try:
                        raw = sct.grab(monitor)
                        img = Image.frombytes("RGB", raw.size, raw.bgra, "raw", "BGRX")
                        orig_w, orig_h = pyautogui.size()
                        if img.width > self.target_width:
                            ratio = float(self.target_width) / float(img.width)
                            new_h = max(1, int(round(img.height * ratio)))
                            img = img.resize((self.target_width, new_h), Image.Resampling.BILINEAR)

                        thumb = img.convert("L").resize(DIFF_THUMB_SIZE, Image.Resampling.BILINEAR).tobytes()
                        diff_score = _compute_thumb_diff(self._prev_thumb, thumb)
                        if diff_score >= self.diff_threshold or self._latest is None:
                            buf = io.BytesIO()
                            img.save(buf, format="JPEG", quality=self.jpeg_quality)
                            self._prev_thumb = thumb
                            self._frame_seq += 1
                            frame = CapturedFrame(
                                jpeg_bytes=buf.getvalue(),
                                resized_w=int(img.width),
                                resized_h=int(img.height),
                                orig_w=int(orig_w),
                                orig_h=int(orig_h),
                                frame_id=self._frame_seq,
                                captured_at=time.monotonic(),
                                diff_score=diff_score,
                                changed=True,
                            )
                            with self._lock:
                                self._latest = frame
                        else:
                            self.skipped_identical_count += 1
                    except Exception as inner_err:
                        print(f"[CAPTURE ERR] {inner_err}")

                    interval = 1.0 / self.current_fps
                    elapsed = time.monotonic() - t0
                    sleep_s = max(0.02, interval - elapsed)
                    self._stop_event.wait(sleep_s)
        except Exception as outer_err:
            print(f"[CAPTURE ERR] Capture loop stopped: {outer_err}")
