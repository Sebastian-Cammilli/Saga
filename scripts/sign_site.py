#!/usr/bin/env python3
"""0.9.10: sign the whole public copy, so the Raspberry Pi can check an update before applying it (site/verify-update.js).
Run it LAST, after export_public.py, make_ota.py and publish_apk.py: any file changed afterwards makes the Pi refuse the update.
It stages everything in PUBLIC_DIR (git add) and writes update/site-manifest.json (path → SHA-256) and its signature.
When uploading by hand, upload the update/ folder last: until then the Pi sees an incomplete release and waits.
Usage: python3 scripts/sign_site.py PUBLIC_DIR [KEY.pem]      (default key: private/ota_key.pem)"""
import sys, os, re, json, time, base64, hashlib, subprocess, tempfile
here = os.path.dirname(os.path.abspath(__file__))
pub = os.path.abspath(sys.argv[1]); key = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '..', 'private', 'ota_key.pem')
if not os.path.exists(key): sys.exit('no update key: ' + key)
LIST, SIG = 'update/site-manifest.json', 'update/site-manifest.sig'
def git(*a, **k): return subprocess.run(['git', '-C', pub, *a], check=True, capture_output=True, **k).stdout
git('add', '-A')
if os.path.exists(os.path.join(pub, 'install/Saga.apk')): git('add', '-f', 'install/Saga.apk')
files = {}
for e in git('ls-files', '-s', '-z').decode().split('\0'):
    if not e: continue
    meta, name = e.split('\t', 1); mode, blob, _ = meta.split()
    if name in (LIST, SIG): continue
    if mode not in ('100644', '100755'): sys.exit(f'{name} is not a normal file')
    files[name] = hashlib.sha256(git('cat-file', 'blob', blob)).hexdigest()
version = re.search(r'const VERSION = "([\d.]+)"', open(os.path.join(pub, 'web/app.js'), encoding='utf-8').read()).group(1)
text = json.dumps({'purpose': 'saga-website-update', 'format': 1, 'version': version, 'made': int(time.time()), 'files': files}, indent=0, sort_keys=True).encode() + b'\n'
os.makedirs(os.path.join(pub, 'update'), exist_ok=True)
with open(os.path.join(pub, LIST), 'wb') as f: f.write(text)
sig = subprocess.run(['openssl', 'dgst', '-sha256', '-sign', key, os.path.join(pub, LIST)], check=True, capture_output=True).stdout
with open(os.path.join(pub, SIG), 'w') as f: f.write(base64.b64encode(sig).decode() + '\n')
git('add', LIST, SIG)
print(f'website update {version}: {len(files)} files signed. Commit, then check with: node site/verify-update.js HEAD')
