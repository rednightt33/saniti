"""Keeps a copy of the pulled foreign flow files in the private bucket `terminal-display`, under `backup/stockbit_investor_flow/`
(UD819, the user 2026-12-25: "ok boleh"). The publisher and terminal-api only read, list and delete under `v1/`, so no page
serves these files and no cleanup removes them.
usage: backup_investor_flow.py save DIR      uploads the dates the copy lacks, then reads every file back and compares it
       backup_investor_flow.py restore DIR   downloads the dates DIR lacks (an existing file is never replaced)
A file in the copy that differs from the one in DIR is reported and never overwritten. Needs boto3; the bucket's login is read from Railway into
memory and never printed."""
import gzip,hashlib,os,sys
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','scripts')); os.environ.pop('RAILWAY_TOKEN',None); import railway_cli
import boto3
from botocore.config import Config
P='backup/stockbit_investor_flow/'
def main():
    how,d=sys.argv[1:3]; assert how in ('save','restore'); os.makedirs(d,exist_ok=True); v=railway_cli.variables('terminal-publisher'); g=lambda k:v['TERMINAL_BUCKET_'+k]; B=g('NAME')
    s=boto3.client('s3',endpoint_url=g('ENDPOINT'),region_name=g('REGION'),aws_access_key_id=g('ACCESS_KEY_ID'),aws_secret_access_key=g('SECRET_ACCESS_KEY'),
        config=Config(s3={'addressing_style':'virtual'},signature_version='s3v4',retries={'max_attempts':5},connect_timeout=10,read_timeout=60))
    held=lambda:{o['Key'][len(P):] for x in s.get_paginator('list_objects_v2').paginate(Bucket=B,Prefix=P) for o in x.get('Contents',[])}
    here=lambda:{n for n in os.listdir(d) if n.endswith('.csv.gz')}
    read=lambda n:s.get_object(Bucket=B,Key=P+n)['Body'].read(); local=lambda n:open(os.path.join(d,n),'rb').read(); sha=lambda b:hashlib.sha256(b).hexdigest()
    with ThreadPoolExecutor(8) as ex:
        if how=='save':
            new=sorted(here()-held()); list(ex.map(lambda n:s.put_object(Bucket=B,Key=P+n,Body=local(n),ContentType='application/gzip'),new))
        else:
            new=sorted(held()-here())
            def get(n):
                b=read(n); gzip.decompress(b); f=os.path.join(d,n)
                with open(f+'.part','wb') as h: h.write(b)
                os.rename(f+'.part',f)
            list(ex.map(get,new))
        both=sorted(here()&held()); bad=[n for n,same in zip(both,ex.map(lambda n:sha(read(n))==sha(local(n)),both)) if not same]
    print(how,'files moved',len(new),'| in the copy',len(held()),'| here',len(here()),'| read back equal',len(both)-len(bad),'| different',bad[:5],flush=True)
    sys.exit(1 if bad else 0)
if __name__=='__main__': main()
