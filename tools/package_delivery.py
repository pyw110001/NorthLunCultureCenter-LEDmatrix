"""Package only reviewed deliverables. Never walk the input, test or working directories."""
import hashlib
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / 'release'
HTML = '北仑文化中心-三维映射模拟器.html'
GLB = '北仑文化中心-通用.glb'
OUT = RELEASE / '北仑文化中心-演示与模型.zip'
FILES = {
    HTML: RELEASE / HTML,
    '先读我.txt': ROOT / 'docs/现场演示.txt',
    '模型/Beilun.blend': ROOT / 'blender/Beilun.blend',
    '模型/' + GLB: RELEASE / GLB,
    '模型/fins.csv': ROOT / 'blender/fins.csv',
}
for guide in ['环绕展开-2038x800.png', '正面投影-2038x800.png']:
    FILES['模板/' + guide] = RELEASE / '模板' / guide
for notice in ['project.md', 'three-MIT.txt', 'react-bits.md', 'field.md', 'runtime.txt']:
    FILES['声明/' + notice] = ROOT / 'public/licenses' / notice


def digest(file):
    h = hashlib.sha256()
    with file:
        for data in iter(lambda: file.read(1024 * 1024), b''):
            h.update(data)
    return h.hexdigest()


def build():
    checksums = {}
    for name, file in FILES.items():
        if not file.is_file() or not file.stat().st_size:
            raise FileNotFoundError(f"Missing {file}. Run npm run package:delivery first.")
        checksums[name] = digest(file.open('rb'))
    path = OUT.with_suffix('.tmp.zip')
    try:
        with ZipFile(path, 'w', compression=ZIP_DEFLATED, compresslevel=6) as z:
            for name, file in FILES.items():
                z.write(file, name)
            z.writestr('SHA256SUMS.txt', ''.join(
                f'{value}  {name}\n' for name, value in checksums.items()).encode())
        with ZipFile(path) as check:
            assert check.namelist() == [*FILES.keys(), 'SHA256SUMS.txt']
            assert check.testzip() is None
            for name, expected in checksums.items():
                assert digest(check.open(name)) == expected, name
        path.replace(OUT)
        print(f'Verified {len(FILES)} files and checksum list  {OUT.name}  {OUT.stat().st_size/1048576:.2f} MiB')
        print('SHA256', digest(OUT.open('rb')))
    finally:
        path.unlink(missing_ok=True)


if __name__ == '__main__':
    build()
