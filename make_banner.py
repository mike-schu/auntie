"""Draw the 320x180 Android TV banner for Auntie as a PNG, using only the standard library."""

import struct
import sys
import zlib

WIDTH, HEIGHT = 320, 180

GLYPHS = {
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "I": ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
}


def draw(path: str) -> None:
    """Render the banner and write it to path."""
    pixels = []
    for y in range(HEIGHT):
        row = []
        for x in range(WIDTH):
            t = (x + y) / (WIDTH + HEIGHT)
            row.append((int(40 + 150 * t), int(10 + 10 * t), int(70 + 60 * (1 - t))))
        pixels.append(row)

    text, scale, gap = "AUNTIE", 7, 6
    text_width = len(text) * 5 * scale + (len(text) - 1) * gap
    left, top = (WIDTH - text_width) // 2, (HEIGHT - 7 * scale) // 2
    for index, char in enumerate(text):
        for gy, line in enumerate(GLYPHS[char]):
            for gx, bit in enumerate(line):
                if bit == "1":
                    for dy in range(scale):
                        for dx in range(scale):
                            px = left + index * (5 * scale + gap) + gx * scale + dx
                            py = top + gy * scale + dy
                            pixels[py][px] = (255, 255, 255)

    raw = b"".join(b"\x00" + bytes(c for p in row for c in p) for row in pixels)

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", WIDTH, HEIGHT, 8, 2, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as handle:
        handle.write(png)


if __name__ == "__main__":
    draw(sys.argv[1])
