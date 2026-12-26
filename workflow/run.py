"""Recreate the December survey from the frozen v3 and site inputs. Does not publish."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys

W = Path(__file__).resolve().parent
REF = json.loads((W / 'reference.json').read_text('utf8'))

def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

def compare(folder, checks, strict):
    changed = []
    for name, expected in checks.items():
        f = folder / name
        if not f.is_file():
            raise SystemExit(f'Missing {f}. Check the extracted package and directory names.')
        if digest(f) != expected:
            changed.append(name)
    if changed:
        print('Different from 3.1:', ', '.join(changed), flush=True)
        if strict:
            raise SystemExit('Checksum mismatch')
    else:
        print(f'{len(checks)} SHA-256 matches in {folder}', flush=True)

def check(out, web, edited):
    subprocess.run([sys.executable,'-B',str(W/'verify.py'),str(out)],check=True)
    compare(out,REF['outputs'],not edited)
    if web:
        compare(out/'web',REF['web'],not edited)

def web_assets(out, inputs):
    sys.path.insert(0,str(out))
    import ground
    ground.web(inputs)
    web = out/'web'
    web.mkdir()
    shutil.copyfile(out/'grounds.bin',web/'grounds.bin')
    for model, dest, flags in [
        ('update.glb','survey18',['-kn','-km']),
        ('models/sun-court.glb','sun-court',['-km','-mm'])
    ]:
        opt = out/(dest+'-packed.glb')
        subprocess.run(['node',str(W/'node_modules/gltfpack/cli.js'),'-i',str(out/model),
            '-o',str(opt),'-cc',*flags,'-vtf','-vp','16','-vn','10'],check=True)
        level = 9
        (web/(dest+'.bin')).write_bytes(gzip.compress(opt.read_bytes(),compresslevel=level,mtime=0))

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('action',choices=['build','check'])
    p.add_argument('--inputs',type=Path,default=W.parent/'inputs')
    p.add_argument('--output',type=Path,default=W.parent/'build')
    p.add_argument('--web',action='store_true',help='Build/check the three campus data files too')
    p.add_argument('--edited',action='store_true',help='Report intentional output changes while enforcing geometry checks')
    args=p.parse_args()
    if not __debug__:
        raise SystemExit('Run without Python optimization flags')
    if args.action=='build':
        if args.output.is_symlink() or args.output.exists():
            raise SystemExit(f'Output already exists. Select a fresh --output path: {args.output}')
    out=args.output.resolve()
    inputs=args.inputs.resolve()
    if args.action=='build':
        if out.exists():
            raise SystemExit(f'Output already exists. Select a fresh --output path: {out}')
        compare(inputs,REF['inputs'],True)
        if args.web and not (shutil.which('node') and (W/'node_modules/gltfpack/cli.js').is_file()):
            raise SystemExit('Install Node.js, then run npm ci --prefix workflow --ignore-scripts')
        out.mkdir(parents=True)
        for sub in ['models','validation']:
            (out/sub).mkdir()
        for src in [*W.glob('*.py'),W/'signs.json',W/'placements.json',W/'reference.json',inputs/'sky.hdr']:
            if src.name!='run.py':
                shutil.copyfile(src,out/src.name)
        # Preserve the scope and credit notices alongside new distributions.
        for notice in ('LICENSE', 'LICENSING.md', 'LICENSES/CC-BY-SA-4.0.txt', 'CREDITS.txt'):
            (out/notice).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(W.parent/notice, out/notice)
        for name in ['architecture','theatre','assemble']:
            subprocess.run([sys.executable,'-B',str(out/(name+'.py'))]+([str(inputs)] if name=='assemble' else []),check=True,cwd=out)
        if args.web:
            web_assets(out,inputs)
    check(out,args.web,args.edited)

if __name__=='__main__':
    main()
