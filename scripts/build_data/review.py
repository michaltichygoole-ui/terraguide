"""Build a review-only data delta relative to a clean CI checkout."""
from hashlib import sha256
import os
from pathlib import Path
import shutil
import subprocess

from catalog import PUBLIC, ROOT, encode, read


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT).decode()


def changes():
    scope = PUBLIC.relative_to(ROOT).as_posix()
    tracked = git('diff', '--name-only', '-z', 'HEAD', '--', scope)
    added = git('ls-files', '-z', '--others', '--exclude-standard', '--', scope)
    return sorted(set(filter(None, (tracked + added).split('\0'))))


def package(out):
    release = read(PUBLIC / 'tiles/release.json')
    report = dict(base_commit=git('rev-parse', 'HEAD').strip(), tiles=release, files=[])
    for rel in changes():
        src = ROOT / rel
        if not src.is_file() or src.is_symlink() or not src.resolve().is_relative_to(PUBLIC):
            raise ValueError(f'Unexpected file or deletion in delta: {rel}')
        dest = out / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dest)
        report['files'].append(dict(path=rel, bytes=src.stat().st_size,
                                    sha256=sha256(src.read_bytes()).hexdigest()))
    if report['files']:
        (out / 'review.json').write_bytes(encode(report))
    return report


if __name__ == '__main__':
    dest = ROOT / 'generated' / 'data-review'
    if dest.exists():
        raise FileExistsError(f'Use a clean checkout, {dest} already exists')
    result = package(dest)
    rows = result['files']
    version = result['tiles']['dataset_version']
    summary = (
        f"### TerraGuide data review\n\n"
        f"- Base commit `{result['base_commit']}`\n"
        f"- OpenFreeMap release `{version}`\n"
        f"- {len(rows)} changed files ({sum(row['bytes'] for row in rows):,} bytes)\n\n"
        + ("See `review.json` for hashes. Review on the base commit before merging.\n"
           if rows else "No changes detected. No artifact needed.\n")
    )
    print(summary)
    if os.getenv('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as stream:
            stream.write(summary)
    if os.getenv('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as stream:
            stream.write(f"changed={'true' if rows else 'false'}\n")
