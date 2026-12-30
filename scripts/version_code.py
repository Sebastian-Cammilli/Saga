#!/usr/bin/env python3
"""0.9.10: Android's internal version number, from the version name. The one place it's worked out; build.sh asks here.

    major * 100000 + minor * 1000 + patch * 10 (+ a fourth number, 0 to 9)
    0.9.9 was 990 (typed by hand) · 0.9.10 → 9100 · 0.10.0 → 10000 · 1.0.0 → 100000

Android refuses an APK whose number is lower than the installed one's. Minor and patch go up to 99, the fourth
number up to 9: beyond that two versions would get the same or a lower number, so it stops instead.
Usage: python3 scripts/version_code.py 0.9.10"""
import re, sys
LAST_BY_HAND = 990  # 0.9.9, the last APK numbered by hand


def version_code(v):
    if not re.fullmatch(r"\d+\.\d+(\.\d+){0,2}", v):
        raise ValueError(f"not a version number: {v}")
    a, b, c, d = ([int(x) for x in v.split(".")] + [0, 0])[:4]
    if b > 99 or c > 99 or d > 9 or a > 20000:
        raise ValueError(f"{v}: minor and patch go up to 99, a fourth number up to 9")
    return a * 100000 + b * 1000 + c * 10 + d


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    try:
        n = version_code(sys.argv[1])
    except ValueError as e:
        sys.exit(str(e))
    if n <= LAST_BY_HAND:
        sys.exit(f"{sys.argv[1]} would be {n}, not above {LAST_BY_HAND}: phones with 0.9.9 would refuse it")
    print(n)
