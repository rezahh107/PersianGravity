"""Runner-private source/HTTP receipt. Not an authorization or full transfer gate.
Never writes to the upload directory, and never copies a raw input. A complete
projection is distinct from a complete, admitted WU008 artifact set.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile

from project_source_evidence import (Rejected, require, hex_id, MAX_BYTES,
    discovery_metadata, residual_metadata, http_metadata, digest, identity)
from project_source_metadata import (discovery_classifications, gravityview_metadata,
    perks_metadata)

NAMES=('source-discovery.json','g008-residual-source-probe.json',
       'g008-gravityview-source-probe.json','g009-perks-source-probe.json',
       'wu008-wp-server.log')
PRODUCTS={'gravityforms':'GF','gravityflow':'FLOW','gravityview':'VIEW',
          'gravityperks':'PERKS','gpfileuploadpro':'FUP','gpadvancedselect':'ADVS'}


def checked_identity(head,tree,pgr_sha,locks,run,attempt):
    identity(head,tree,pgr_sha,locks)
    require(type(locks) is dict and set(locks)==set(PRODUCTS),'LOCK_SET')
    for row in locks.values():
        require(type(row) is dict and set(row)=={'version','sha256'} and
                type(row['version']) is str and re.fullmatch(r'\d{1,3}(?:\.\d{1,3}){2,3}',row['version']) and hex_id(row['sha256'],64),'LOCK_VALUE')
    require(type(run) is str and re.fullmatch(r'[1-9][0-9]{0,19}',run),'RUN_ID')
    require(type(attempt) is str and re.fullmatch(r'[1-9][0-9]{0,8}',attempt),'ATTEMPT')
    return {'head':head,'tree':tree,'package_sha256':pgr_sha,'run_id':run,'attempt':int(attempt),
            'vendor_locks':{p:dict(locks[p]) for p in PRODUCTS}}


def project_available(reader,head,tree,pgr_sha,locks,run,attempt):
    """Independent per-input validation: early failures do not erase other witnesses."""
    ident=checked_identity(head,tree,pgr_sha,locks,run,attempt)
    validators={
        NAMES[0]:lambda b:{'references':discovery_metadata(b,head,tree,pgr_sha,locks),
                           'classifications':discovery_classifications(b,head,locks)},
        NAMES[1]:lambda b:residual_metadata(b,head,tree,pgr_sha,locks),
        NAMES[2]:lambda b:gravityview_metadata(b,head,locks),
        NAMES[3]:lambda b:perks_metadata(b,head,locks),
        NAMES[4]:http_metadata,
    }
    rows={}
    for name in NAMES:
        try:
            raw=reader(name)
            require(type(raw) is bytes and len(raw)<=MAX_BYTES,'INPUT_BOUNDS')
        except FileNotFoundError:
            rows[name]={'status':'MISSING'};continue
        except (OSError,ValueError,TypeError,RuntimeError):
            rows[name]={'status':'READ_REJECTED'};continue
        row={'sha256':digest(raw),'bytes':len(raw)}
        try:
            row.update(status='PROJECTED',metadata=validators[name](raw))
        except (OSError,ValueError,TypeError,KeyError,IndexError,RuntimeError):
            # Never include untrusted exception details or raw input.
            row['status']='SCHEMA_REJECTED'
        rows[name]=row
    complete=all(row['status']=='PROJECTED' for row in rows.values())
    return {'schema':'WU008_PRIVATE_SOURCE_RECEIPT_V1',**ident,'inputs':rows,
            'source_projection':'COMPLETE' if complete else 'INCOMPLETE',
            'transfer_status':'NOT_ADMITTED','qualification':'NOT_CLAIMED'}


def read_regular(path, *, dir_fd=None):
    # Fixed paths only; no links, devices, FIFOs or unbounded reads. Detect a
    # concurrently changed input rather than silently accepting a mixed snapshot.
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=dir_fd)
    with os.fdopen(fd,'rb') as f:
        a=os.fstat(f.fileno())
        require(stat.S_ISREG(a.st_mode) and a.st_size<=MAX_BYTES,'FILE_KIND_SIZE')
        data=f.read(MAX_BYTES+1)
        b=os.fstat(f.fileno())
        key=lambda s:(s.st_dev,s.st_ino,s.st_mode,s.st_size,s.st_mtime_ns,s.st_ctime_ns)
        require(key(a)==key(b) and len(data)==a.st_size,'FILE_CHANGED')
    c=os.stat(path,follow_symlinks=False,dir_fd=dir_fd)
    require(key(a)==key(c),'FILE_REPLACED')
    return data


def filesystem_reader(root,http):
    def read(name):
        require(name in NAMES,'INPUT_NAME')
        if name==NAMES[-1]:return read_regular(http)
        # Bind the directory identity before opening any member.
        fd=os.open(root,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
        try:return read_regular(name,dir_fd=fd)
        finally:os.close(fd)
    return read


def save_private_receipt(parent,receipt):
    # Use a unique private directory and publish only one complete derived file.
    require(parent.is_dir() and not parent.is_symlink(),'PRIVATE_PARENT')
    root=Path(tempfile.mkdtemp(prefix='wu008-source-private-',dir=parent))
    raw=json.dumps(receipt,sort_keys=True,indent=2).encode()+b'\n'
    fd,tmp=tempfile.mkstemp(prefix='.pending-',dir=root)
    try:
        with os.fdopen(fd,'wb') as f:
            f.write(raw);f.flush();os.fsync(f.fileno())
        path=root/'source-metadata.json'
        os.replace(tmp,path)
        require(path.read_bytes()==raw,'PRIVATE_READBACK')
    finally:
        if os.path.exists(tmp):os.unlink(tmp)
    return path


def runtime_receipt(env):
    root=Path(env['WU008_ARTIFACT_DIR']);parent=Path(env['RUNNER_TEMP'])
    require(root==Path('/tmp/wu008-artifacts'),'RUNTIME_ROOT')
    # Current checkout, not a head declared by the evidence itself.
    def git(*args):return subprocess.check_output(['git',*args],stderr=subprocess.DEVNULL,timeout=30).decode().strip()
    head=env['WU008_PGR_SHA'];tree=env['WU008_PGR_TREE'];pgr_sha=env['WU008_PGR_PACKAGE_SHA256']
    require(git('rev-parse','HEAD')==head and git('rev-parse','HEAD^{tree}')==tree,'CHECKOUT_IDENTITY')
    locks={p:{'version':env['WU008_'+v+'_VERSION'],'sha256':env['WU008_'+v+'_SHA256']} for p,v in PRODUCTS.items()}
    receipt=project_available(filesystem_reader(root,Path('/tmp/wu008-wp-server.log')),head,tree,pgr_sha,locks,env['GITHUB_RUN_ID'],env['GITHUB_RUN_ATTEMPT'])
    path=save_private_receipt(parent,receipt)
    # Fixed output only; the private receipt is neither staged nor uploaded.
    print('WU008_PRIVATE_SOURCE_PROJECTION_'+receipt['source_projection'])
    print('WU008_PRIVATE_SOURCE_RECEIPT_SHA256 '+hashlib.sha256(path.read_bytes()).hexdigest())
    return receipt


def main():
    argparse.ArgumentParser(description=__doc__).parse_args()
    try:
        result=runtime_receipt(os.environ)
        return 0 if result['source_projection']=='COMPLETE' else 2
    except (OSError,ValueError,TypeError,KeyError,RuntimeError,subprocess.SubprocessError):
        print('WU008_PRIVATE_SOURCE_PROJECTION_REJECTED',file=sys.stderr)
        return 2

if __name__=='__main__':raise SystemExit(main())
