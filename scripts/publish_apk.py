#!/usr/bin/env python3
"""Put the STARTER build in the public repo's install/ folder, with install notes.
Never your own build: it carries your keys and accounts. The APK is checked against private/leak_patterns.txt.
Usage: python3 scripts/publish_apk.py PUBLIC_DIR STARTER_APK VERSION"""
import sys, os, re, shutil, hashlib, zipfile
pub, apk, ver = sys.argv[1], sys.argv[2], sys.argv[3]
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pats = [l.strip() for l in open(os.path.join(here, 'private', 'leak_patterns.txt'), encoding='utf-8') if l.strip() and not l.startswith('#')]
rx = re.compile('|'.join(pats), re.I) if pats else None
blob = open(apk, 'rb').read()
texts = [blob.decode('latin-1')]
with zipfile.ZipFile(apk) as z:
    for n in z.namelist():
        try: texts.append(z.read(n).decode('latin-1'))
        except Exception: pass
if rx and any(rx.search(t) for t in texts): sys.exit('PERSONAL DATA IN THIS APK: not published (is it the starter build?)')
d = os.path.join(pub, 'install'); shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
name = 'Saga.apk'; shutil.copy(apk, os.path.join(d, name))
sha = hashlib.sha256(blob).hexdigest()
open(os.path.join(d, 'README.md'), 'w', encoding='utf-8').write(f"""# Install Saga {ver}

**[Download Saga.apk](https://github.com/Sebastian-Cammilli/Saga/raw/main/install/Saga.apk)** ({len(blob) / 1048576:.1f} MB)

1. Open the link above on your Android phone (Android 8 or newer) and download the file.
2. Open it. If Android asks, allow your browser or file manager to install apps.
3. Open Saga. It starts empty: add your own accounts and keys in Settings.

Installing a newer version over an older one keeps your data. Saga also updates itself: Settings › About › Check for updates.

SHA-256: `{sha}`
""")
print(f'install/{name}: {ver}, {len(blob)} bytes, no personal data found')
