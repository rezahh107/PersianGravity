"""Independent PGR WU008 product-content witness; no build/install/publish.
Contract: build-production-package.sh blob 07cc32e17161e8c35d277e33f6a180b8bcb7e218.
Compare immutable Git blobs, not builder staging or self-reported manifest.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import sys
import zipfile

ROOT = 'persian-gravityforms'
FILES = {'persian-gravityforms.php','uninstall.php','readme.txt'}
DIRS = {'admin','assets','includes','languages'}
GENERATED = 'release-manifest.json'

class Rejected(ValueError):
    pass

def require(ok, code):
    if not ok: raise Rejected(code)

def sha(data): return hashlib.sha256(data).hexdigest()

def git(repo,*args):
    p=subprocess.run(['git','-C',str(repo),*args],capture_output=True,check=True,timeout=60)
    return p.stdout

def safe_path(name):
    p=PurePosixPath(name)
    return bool(name) and not p.is_absolute() and not any(x in ('.','..','') for x in name.split('/')) and '\\' not in name and not any(ord(c)<32 for c in name)

def expected_product(repo,head,tree):
    require(re.fullmatch('[0-9a-f]{40}',head) and re.fullmatch('[0-9a-f]{40}',tree),'IDENTITY_FORMAT')
    require(git(repo,'rev-parse','HEAD').decode().strip()==head,'CHECKOUT_HEAD')
    require(git(repo,'rev-parse',head+'^{tree}').decode().strip()==tree,'CHECKOUT_TREE')
    # Path rules come from the existing documented build boundary, not the ZIP.
    raw=git(repo,'ls-tree','-r','-z',head,'--',*sorted(FILES|DIRS))
    result={}
    for record in raw.split(b'\0'):
        if not record: continue
        meta,name=record.split(b'\t',1)
        mode,kind,oid=meta.decode('ascii').split(' '); name=name.decode('utf-8')
        require(safe_path(name),'SOURCE_PATH')
        p=PurePosixPath(name); parts=p.parts
        if len(parts)>2 and parts[:2]==('languages','providers') and 'source' in parts[2:-1]:continue
        require((name in FILES or (len(parts)>1 and parts[0] in DIRS)) and name not in result,'SOURCE_SELECTION')
        require(mode in ('100644','100755') and kind=='blob' and not name.lower().endswith('.zip'),'SOURCE_FILE_KIND')
        result[name]=git(repo,'cat-file','blob',oid)
    require(FILES<=set(result) and DIRS<={PurePosixPath(p).parts[0] for p in result},'SOURCE_REQUIRED')
    return result

def unique(pairs):
    result={}
    for k,v in pairs:
        require(k not in result,'MANIFEST_DUPLICATE_KEY');result[k]=v
    return result

def verify(repo,zip_path,installed,head,tree,version,expected_zip_sha):
    require(re.fullmatch(r'(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)',version),'VERSION_FORMAT')
    expected=expected_product(repo,head,tree)
    with open(zip_path,'rb') as f:actual_zip_sha=hashlib.file_digest(f,'sha256').hexdigest()
    require(re.fullmatch('[0-9a-f]{64}',expected_zip_sha) and actual_zip_sha==expected_zip_sha,'ZIP_DIGEST')
    packaged={}
    with zipfile.ZipFile(zip_path) as z:
        infos=z.infolist()
        require(len(infos)<=5000 and sum(i.file_size for i in infos)<=256*1024**2,'ZIP_BOUNDS')
        for i in infos:
            name=i.filename
            require(not i.is_dir() and safe_path(name) and name.startswith(ROOT+'/') and stat.S_IFMT(i.external_attr>>16) in (0, stat.S_IFREG),'ZIP_PATH_KIND')
            rel=name[len(ROOT)+1:]
            require(rel not in packaged,'ZIP_DUPLICATE');packaged[rel]=z.read(i)
    require(set(packaged)==set(expected)|{GENERATED},'ZIP_FILE_SET')
    # Do not rely on the generated manifest as the content oracle.
    require(all(packaged[name]==data for name,data in expected.items()),'ZIP_SOURCE_CONTENT')
    generated=json.loads(packaged[GENERATED],object_pairs_hook=unique)
    require(isinstance(generated,dict) and type(generated.get('schema_version')) is int and generated=={'schema_version':1,'plugin':ROOT,'version':version,'source_commit':head,'source_tree':tree},'GENERATED_MANIFEST')
    require(installed.is_dir() and not installed.is_symlink(),'INSTALL_ROOT')
    observed={}
    for p in installed.rglob('*'):
        require(not p.is_symlink(),'INSTALL_SYMLINK')
        if p.is_dir():continue
        require(p.is_file(),'INSTALL_FILE_KIND')
        rel=p.relative_to(installed).as_posix(); require(rel in packaged,'INSTALL_FILE_SET')
        require(p.stat().st_size==len(packaged[rel]),'INSTALL_CONTENT');observed[rel]=p.read_bytes()
    require(set(observed)==set(packaged),'INSTALL_FILE_SET')
    require(all(observed[name]==data for name,data in packaged.items()),'INSTALL_CONTENT')
    return {'schema':'PGR_PRODUCT_CONTENT_WITNESS_V1','head':head,'tree':tree,'version':version,'zip_sha256':actual_zip_sha,
      'scope':'IMMUTABLE_SOURCE_ZIP_FRESH_INSTALL_CONTENT_ONLY','source_file_count':len(expected),'generated_file_count':1,
      'files':[{'path':p,'bytes':len(data),'sha256':sha(data),'kind':'generated' if p==GENERATED else 'git_blob'} for p,data in sorted(packaged.items())],
      'status':'PASS','runtime_qualification':'NOT_CLAIMED'}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('repo','zip','installed'):p.add_argument('--'+name,type=Path,required=True)
    for name in ('head','tree','version','zip-sha256'):p.add_argument('--'+name,required=True)
    a=p.parse_args()
    try: result=verify(a.repo,a.zip,a.installed,a.head,a.tree,a.version,a.zip_sha256)
    except Rejected as e: print('PGR_CONTENT_REJECTED:'+str(e),file=sys.stderr);return 2
    except (OSError,ValueError,TypeError,RuntimeError,zipfile.BadZipFile,subprocess.SubprocessError):print('PGR_CONTENT_REJECTED:INVALID_INPUT',file=sys.stderr);return 2
    print(json.dumps(result,sort_keys=True,indent=2));return 0
if __name__=='__main__':raise SystemExit(main())
