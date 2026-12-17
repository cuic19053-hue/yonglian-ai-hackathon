"""Rerun the old Chrome checks serially without replacing earlier round evidence."""
from pathlib import Path
import os
import shutil
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test'/'r2'
SUITES=('trial','browser','acceptance','storage','desk','visual','edges')

def main():
    failed=[]
    OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        folder=Path(tmp).resolve()
        assert folder.parent == OUT.resolve()
        suite=folder/'test'
        suite.mkdir()
        for pattern in ('*.html','*.css','*.js','*.svg'):
            for f in ROOT.glob(pattern):
                shutil.copyfile(f,folder/f.name)
        shutil.copytree(ROOT/'test'/'visual',suite/'visual')
        env=dict(os.environ,TMP=tmp,TEMP=tmp,TMPDIR=tmp,HOTEL_BROWSER='chrome',HOTEL_WIDTHS='1440,390')
        for name in SUITES:
            path=Path('test')/(name+'.py')
            shutil.copyfile(ROOT/path,folder/path)
            print('Running',path,flush=True)
            result=subprocess.run([sys.executable,'-X','utf8',str(path)],cwd=folder,env=env)
            if result.returncode:
                failed.append(name)
    print('Suites',len(SUITES),'passed',len(SUITES)-len(failed),'failed',len(failed),failed)
    return int(bool(failed))

if __name__=='__main__':
    sys.exit(main())
