"""Refresh a complete offline snapshot, retaining installed data if a source fails."""
import argparse
from pathlib import Path
import shutil
import tempfile

from catalog import PUBLIC, build, encode, lookup_areas, mirror_sights, now, read
from tiles import tile_paths
from validate import check_catalog, check_files, validate


def index(base, areas):
    mirrors = mirror_sights(areas)
    docs = build(base, areas, mirrors)
    check_catalog(docs)
    files = {**mirrors, **{path: encode(obj) for path, obj in docs.items()}}
    for path, buf in files.items():
        out = base / path
        if not out.exists() or out.read_bytes() != buf:
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_bytes(buf)


def snapshot():
    return {p: (p.stat().st_mtime_ns, p.stat().st_size)
            for p in PUBLIC.rglob('*') if p.is_file()}


def refresh(check=False, index_only=False, version=None):
    areas = lookup_areas()
    size = check_files(PUBLIC)
    original = snapshot()
    installed = read(PUBLIC / 'tiles/release.json')['dataset_version']
    if not index_only:
        from archive import Archive, latest_release
        release = version or latest_release()
        print(f'Installed {installed}, selected {release}')
        if check:
            return
        expected = {path for area in areas for path, _ in tile_paths(area)}
        actual = {p.relative_to(PUBLIC).as_posix() for p in (PUBLIC / 'tiles').rglob('*.pbf')}
        if installed == release and expected == actual:
            print('No tile update needed')
            index_only = True
    if shutil.disk_usage(PUBLIC).free < size * 2 + 200_000_000:
        raise OSError('Insufficient free space for staged data')
    with tempfile.TemporaryDirectory(dir=PUBLIC.parent, prefix='.staging-') as name:
        stage, backup = Path(name) / 'new', Path(name) / 'previous'
        shutil.copytree(PUBLIC, stage, ignore=None if index_only else shutil.ignore_patterns('tiles'))
        if not index_only:
            archive = Archive(release)
            archive.fetch(areas, stage)
            (stage / 'tiles/release.json').write_bytes(encode(dict(
                dataset_version=release, source_updated_at=archive.osm_date, generated_at=now())))
        index(stage, areas)
        validate(stage)
        if original != snapshot():
            raise RuntimeError('Another process changed local data during staging. Retry after it finishes.')
        PUBLIC.rename(backup)
        try:
            stage.rename(PUBLIC)
        except BaseException:
            backup.rename(PUBLIC)
            raise
    print('Local catalog updated. Review the diff before publishing.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='check the planet release list only')
    mode.add_argument('--index', action='store_true', help='rebuild manifests and sight mirrors offline')
    mode.add_argument('--version', help='select an archive release instead of the latest')
    args = parser.parse_args()
    refresh(args.check, args.index, args.version)
