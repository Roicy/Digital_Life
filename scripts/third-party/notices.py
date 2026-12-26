"""Offline notices for the locked frontend and the actual Windows server build.

Run after npm ci and package-brain.ps1 with the same .venv Python interpreter.
No build paths or dependency index credentials are copied to the output.
"""
import json
import re
import sys
from importlib import metadata
from pathlib import Path

from packaging.requirements import Requirement
from packaging.utils import canonicalize_name as normalize

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / 'Digital_Body_Web'
SITE = ROOT / '.venv/Lib/site-packages'
TOC = ROOT / 'build/brain/work/DigitalLifeServer'
OUTPUT = ROOT / 'release/THIRD-PARTY-NOTICES.txt'
NOTICE = re.compile(r'^(?:licen[cs]e|notice|copying|copyright|authors)(?:$|[._-])', re.I)
sections = []
gaps = []


def read(path):
    return path.read_text(encoding='utf-8-sig').strip()


def license_files(folder):
    files = [p for p in folder.iterdir() if p.is_file() and NOTICE.match(p.name)]
    for sub in ('licenses', 'LICENSES'):
        if (folder / sub).is_dir():
            files.extend(p for p in (folder / sub).rglob('*') if p.is_file()
                         and (NOTICE.match(p.name) or p.suffix in ('.md', '.txt')))
    return [(p.relative_to(folder).as_posix(), read(p)) for p in sorted(set(files))]


def add(name, version, source, identifier, texts):
    heading = f'{name} {version}'
    if not texts:
        gaps.append(f'{heading}: no separate license text found. See the source above.')
    if not identifier or len(identifier) > 120 or '\n' in identifier:
        identifier = 'See accompanying terms'
    lines = [heading, f'Source: {source}', f'License: {identifier}']
    for label, text in texts:
        lines.append(f'\n[{label}]\n{text}')
    sections.append('\n'.join(lines))


def frontend():
    lock = json.loads(read(WEB / 'package-lock.json'))['packages']
    # If the tarball omits the license, reproduce the applicable standard
    # terms without borrowing another project's copyright attribution.
    mit = read(WEB / 'node_modules/react/LICENSE')
    mit = mit[mit.index('Permission is hereby granted'):]
    apache = read(WEB / 'node_modules/@dimforge/rapier3d-compat/LICENSE')
    assert 'Version 2.0, January 2004' in apache
    standard = {'MIT': mit, 'Apache-2.0': apache}
    included = set()
    for key, row in sorted(lock.items()):
        if not key or row.get('dev'):
            continue
        if not key.startswith('node_modules/') or '..' in Path(key).parts:
            raise ValueError('Unexpected npm lock path')
        folder = WEB / key
        package = json.loads(read(folder / 'package.json'))
        name, version = package['name'], row['version']
        if package['version'] != version:
            raise ValueError(f'Install the locked version of {name} with npm ci')
        if (name, version) in included:
            continue
        included.add((name, version))
        license_id = row.get('license') or package.get('license')
        texts = license_files(folder)
        if not texts and license_id in standard:
            gaps.append(f'{name} {version}: no standalone license file. Standard {license_id} terms '
                        'are supplied from the declared package license. Check upstream attribution.')
            author = package.get('author')
            if isinstance(author, dict):
                author = author.get('name')
            if author and '@' not in author:
                texts.append(('Author listed in package.json', author))
            texts.append(('Standard terms', standard[license_id]))
        if name == 'maath':
            for file in sorted((folder / 'dist').glob('easing-*.esm.js')):
                for body in re.findall(r'/\*(.*?)\*/', read(file), re.S):
                    if 'Permission is hereby granted' in body:
                        texts.append(('Bundled easing code', re.sub(r'^\s*\* ?', '', body, flags=re.M).strip()))
                break
        add(name, version, f'https://www.npmjs.com/package/{name}/v/{version}', license_id, texts)
    return len(included)


def backend():
    # PyInstaller collects some installed integrations not listed in
    # requirements.txt. Use its TOCs as well as the runtime dependency graph.
    installed = {}
    owners = {}
    for path in sorted(SITE.glob('*.dist-info')):
        dist = metadata.Distribution.at(path)
        key = normalize(dist.name)
        installed[key] = (dist, path)
        for file in dist.files or []:
            owners.setdefault(file.parts[0], set()).add(key)
    names = set()
    for toc in ('Analysis-00.toc', 'PYZ-00.toc', 'COLLECT-00.toc'):
        for module in set(re.findall(r'site-packages[\\/]+([\w.\-]+)', read(TOC / toc))):
            if module in owners:
                names.update(owners[module])
            else:
                gaps.append(f'Unmapped PyInstaller module: {module}')

    def include(spec):
        req = Requirement(spec)
        if req.marker and not req.marker.evaluate({'extra': ''}):
            return
        key = normalize(req.name)
        if key in names:
            return
        names.add(key)
        dist, _ = installed[key]
        for dep in dist.requires or []:
            include(dep)

    # Traverse the declared roots independently from the modules found in TOCs.
    collected, names = names, set()
    for line in read(ROOT / 'requirements.txt').splitlines():
        spec = line.partition('#')[0].strip()
        if spec:
            include(spec)
    names.update(collected)
    for key in sorted(names):
        dist, path = installed[key]
        fields = dist.metadata
        texts = license_files(path)
        if key == 'setuptools':
            for bundled in sorted((SITE / 'setuptools/_vendor').glob('*.dist-info')):
                for label, text in license_files(bundled):
                    texts.append((bundled.name + '/' + label, text))
        add(dist.name, dist.version, f'https://pypi.org/project/{dist.name}/{dist.version}/',
            fields.get('License-Expression') or fields.get('License'), texts)
    return len(names)


def main():
    if Path(sys.prefix).resolve() != SITE.parents[1].resolve():
        raise SystemExit('Run with the project .venv interpreter used by PyInstaller.')
    front = frontend()
    back = backend()
    py_license = next((p for p in (Path(sys.base_prefix) / 'LICENSE_PYTHON.txt',
                                   Path(sys.base_prefix) / 'LICENSE.txt') if p.is_file()), None)
    add('CPython', sys.version.split()[0], 'https://www.python.org/', 'PSF and bundled notices',
        [(py_license.name, read(py_license))] if py_license else [])
    header = [
        'Digital Life | Third-party notices',
        f'{front} npm package versions (production lockfile, including transitive and type packages).',
        f'{back} Python distributions (runtime requirements and PyInstaller bundle records).',
        'Electron and Chromium notices are shipped separately in the Windows application folder.',
        'This inventory covers packages. Artwork, avatars and native runtime DLLs need separate review.',
        'Source links identify the published packages. No packages were downloaded to generate this file.',
        '', 'Local package limitations:', *sorted(set(gaps)),
    ]
    report = ('\n\n' + '=' * 76 + '\n\n').join(['\n'.join(header), *sections]) + '\n'
    if re.search(r'(?i)(?:[a-z]:[\\/](?:Users|Program Files)|/home/[^/]+/|/Users/[^/]+/|'
                 r'-----BEGIN [A-Z ]*PRIVATE KEY-----|github_pat_|ghp_[0-9a-z]{20,})', report):
        raise ValueError('Unexpected private data or local paths detected in notices')
    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text(report, encoding='utf-8', newline='\n')
    print(f'Generated release/{OUTPUT.name}: npm={front}, Python={back}, notes={len(set(gaps))}')
    for gap in sorted(set(gaps)):
        print(gap)


if __name__ == '__main__':
    main()
