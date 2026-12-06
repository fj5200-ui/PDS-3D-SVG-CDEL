#!/usr/bin/env python3
"""Create the integration-only npm package without source-workspace scripts."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--out', type=Path, default=ROOT / 'dist')
args = parser.parse_args()
destination = args.out.resolve()
destination.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(prefix='pds-runtime-') as temporary:
    stage = Path(temporary) / 'package'
    shutil.copytree(ROOT, stage, ignore=shutil.ignore_patterns(
        '.git', 'node_modules', '__pycache__', '*.pyc', 'dist'
    ))
    metadata = json.loads((stage / 'package.json').read_text())
    metadata.pop('scripts', None)
    (stage / 'package.json').write_text(
        json.dumps(metadata, ensure_ascii=False, indent=2) + '\n'
    )
    result = subprocess.run([
        'npm', 'pack', '--offline', '--ignore-scripts',
        '--pack-destination', str(destination), '--json'
    ], cwd=stage, capture_output=True, text=True, check=True)
    receipt = json.loads(result.stdout)
    (destination / 'npm-pack-receipt.json').write_text(
        json.dumps(receipt, ensure_ascii=False, indent=2) + '\n'
    )
    for item in receipt:
        print(json.dumps({key: item[key] for key in (
            'name', 'version', 'filename', 'size', 'unpackedSize', 'entryCount'
        )}, ensure_ascii=False))
