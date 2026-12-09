#!/usr/bin/env python3
"""Scan tracked files and all reachable Git history without printing secret values."""
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]

def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT), *args])

# Explicitly inspect both requested views; raw patches stay in memory, never in logs.
patches = git('log', '--all', '-p', '--no-ext-diff', '--format=commit %H')
tracked = git('ls-files', '-z').decode().split('\0')
private_values = set()

def collect(value, private=False):
    if isinstance(value, dict):
        for key, item in value.items():
            collect(item, private or bool(re.search(r'signkey|secret|seed|private|prfkey|idcredsec|randomness', key, re.I)))
    elif isinstance(value, list):
        for item in value:
            collect(item, private)
    elif private and isinstance(value, str) and len(value) >= 20:
        private_values.add(value.encode())

for directory in [ROOT / 'contract/private', ROOT / 'secrets', ROOT / '.private']:
    if directory.exists():
        for path in directory.rglob('*'):
            if path.is_file() and path.suffix == '.json':
                try:
                    collect(json.loads(path.read_text()))
                except (ValueError, UnicodeError):
                    pass

patterns = [
    rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',
    rb'\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b',
    rb'\bAKIA[A-Z0-9]{16}\b',
    rb'["\x27](?:signKey|privateKey|secretKey|seedPhrase)["\x27]\s*:\s*["\x27][a-zA-Z0-9 /+=_-]{20,}["\x27]',
]
failures = []

def scan(data, location):
    if any(secret in data for secret in private_values):
        failures.append({'location': location, 'issue': 'known private value detected (redacted)'})
    if any(re.search(pattern, data) for pattern in patterns):
        failures.append({'location': location, 'issue': 'credential signature detected (redacted)'})

def forbidden(path):
    parts = pathlib.PurePosixPath(path).parts
    name = pathlib.PurePosixPath(path).name
    return any(part in {'private', '.private', 'secrets', 'keystore'} for part in parts) or (
        (name == '.env' or name.startswith('.env.')) and name != '.env.example'
    ) or bool(re.search(r'(?:wallet|keypair|credentials).*\.json$|\.(?:secret|key|pem)$', name, re.I))

scan(patches, 'git log --all -p')
for path in filter(None, tracked):
    if forbidden(path):
        failures.append({'location': path, 'issue': 'private path is tracked'})
    full = ROOT / path
    if full.is_file():
        scan(full.read_bytes(), path)

objects = git('rev-list', '--objects', '--all').decode().splitlines()
blob_count = 0
for entry in objects:
    oid, _, path = entry.partition(' ')
    if git('cat-file', '-t', oid).strip() != b'blob':
        continue
    blob_count += 1
    if forbidden(path):
        failures.append({'location': path, 'issue': 'private path exists in reachable history'})
    scan(git('cat-file', 'blob', oid), f'history:{oid[:12]}:{path}')

result = {'passed': not failures, 'trackedFiles': len(list(filter(None, tracked))),
          'historyBlobs': blob_count, 'knownPrivateValuesCompared': len(private_values),
          'checks': ['git ls-files', 'git log --all -p', 'all reachable blobs', 'known private material comparison'],
          'failures': failures}
print(json.dumps(result, indent=2))
sys.exit(1 if failures else 0)
