"""Offline draft provider. Keep medication identification and dosing with the pharmacist."""
import io
import json
import subprocess
import sys
from pathlib import Path
from threading import BoundedSemaphore

_workers = BoundedSemaphore(2)


def read_prescription_draft(data: bytes) -> list[dict]:
    """An unreadable document or unavailable worker still permits manual review."""
    if not _workers.acquire(blocking=False):
        return []
    try:
        worker = subprocess.run(
            [sys.executable, "-B", str(Path(__file__).resolve())],
            input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            check=True, timeout=30,
        )
        return [
            {"line_id": f"line-{i:03}", "raw_text": line, "match_status": "unmatched"}
            for i, line in enumerate(json.loads(worker.stdout), start=1)
        ]
    except (OSError, subprocess.SubprocessError, ValueError):
        return []
    finally:
        _workers.release()


def _extract(data):
    from diabetes_extraction import recognize
    from PIL import Image

    if not data.startswith(b"%PDF-"):
        with Image.open(io.BytesIO(data)) as image:
            if image.width * image.height > 12_000_000:
                raise ValueError("image size")
            return recognize(image)[0].splitlines()

    import pypdfium2 as pdf
    lines = []
    with pdf.PdfDocument(data) as document:
        if not 1 <= len(document) <= 6:
            raise ValueError("page count")
        for page in document:
            text_page = page.get_textpage()
            try:
                if text_page.count_chars() > 100_000:
                    raise ValueError("text length")
                text = text_page.get_text_bounded()
            finally:
                text_page.close()
            if not text.strip():
                width, height = page.get_size()
                if min(width, height) <= 0 or max(width, height) > 3000:
                    raise ValueError("page dimensions")
                text = recognize(page.render(scale=min(2.5, 2200 / max(width, height))).to_pil())[0]
            lines.extend(text.splitlines())
    return lines


if __name__ == "__main__":
    lines = [line.strip() for line in _extract(sys.stdin.buffer.read()) if line.strip()]
    print(json.dumps([line[:500] for line in lines[:100]]))

