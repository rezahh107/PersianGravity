"""Private, fixed-schema projection of existing source evidence; no upload.
Source field inventory pinned to historical Snapshot B and checked against the
current producer source separately. No values or arbitrary keys from source
windows, paths, request URLs, or unknown records can enter the output.
A projection result is not transfer authorization or runtime qualification.
"""
import json
from pathlib import Path
from project_source_evidence import project,decode,require,exact_keys,digest,hex_id,REFERENCE_KEYS,Rejected

SCHEMA=json.loads(Path(__file__).with_name('source_boolean_fields.json').read_text())
PERKS_FIELDS={
 'file_upload_pro':('wp_localize_script_gpfup_constants_line','gettext_select_files_line','gettext_drop_files_here_line','gettext_or_line'),
 'advanced_select':('exact_style_handle_line','exact_style_asset_line','change_listener_plugin_line'),
}
ENUMS={
 'gform_admin.source_disposition':{'SOURCE_REACHABILITY_SUPPORTED_RUNTIME_CAUSALITY_REQUIRED','NOT_PROVEN'},
 'g008.flow_inbox.discovery_state':{'SOURCE_PROVEN_CANDIDATE','NOT_PROVEN'},
 'g008.flow_status.discovery_state':{'SOURCE_PROVEN_CANDIDATE','NOT_PROVEN'},
 'g008.flow_due_schedule_history_print.discovery_state':{'NOT_PROVEN'},
 'g008.gravityview.discovery_state':{'SOURCE_PRESENT_SEAM_NOT_PROVEN','NOT_PROVEN'},
}

def get(obj,path):
    for key in path.split('.'):
        require(type(obj) is dict and key in obj,'FIELD_MISSING')
        obj=obj[key]
    return obj

def boolean_projection(obj,paths):
    result={}
    for p in paths:
        value=get(obj,p)
        require(type(value) is bool,'BOOLEAN_TYPE')
        result[p]=value
    return result

def lock(locks,name):
    require(name in locks and type(locks[name]) is dict,'LOCK_MISSING')
    row=locks[name];require(hex_id(row.get('sha256'),64),'LOCK_HASH')
    return row

def discovery_classifications(discovery,head,locks):
    require(hex_id(head,40),'HEAD')
    d=decode(discovery)
    require(d.get('schema_version')=='1.7.0' and d.get('evidence_class')=='EXACT_INSTALLED_VENDOR_SOURCE_DISCOVERY' and d.get('exact_persiangravity_commit')==head,'DISCOVERY_IDENTITY')
    require(d.get('exact_versions')=={n:lock(locks,n)['version'] for n in REFERENCE_KEYS} and d.get('exact_package_sha256')=={n:lock(locks,n)['sha256'] for n in REFERENCE_KEYS},'DISCOVERY_PACKAGE')
    a=boolean_projection(d['classifications'],SCHEMA['source-discovery.json'])
    states={}
    for path,allowed in ENUMS.items():
        value=get(d['classifications'],path)
        require(type(value) is str and value in allowed,'DISCOVERY_STATE')
        states[path]=value
    return {'sha256':digest(discovery),'flags':a,'states':states}

def gravityview_metadata(gv,head,locks):
    require(hex_id(head,40),'HEAD')
    g=decode(gv)
    require(exact_keys(g,('schema_version','evidence_class','program','product','exact_version','exact_package_sha256','exact_gravityforms_version','exact_gravityforms_package_sha256','exact_persiangravity_head','source_contract','independent_fail_closed','evidence_boundary','provenance')),'GV_SCHEMA')
    require(g['schema_version']=='3.0.0' and g['evidence_class']=='G008_GRAVITYVIEW_METADATA_ONLY_SOURCE_PROBE' and g['program']=='G-008' and g['product']=='GravityView' and g['exact_persiangravity_head']==head,'GV_IDENTITY')
    require(g['exact_version']==lock(locks,'gravityview')['version'] and g['exact_package_sha256']==lock(locks,'gravityview')['sha256'] and g['exact_gravityforms_version']==lock(locks,'gravityforms')['version'] and g['exact_gravityforms_package_sha256']==lock(locks,'gravityforms')['sha256'],'GV_PACKAGE')
    # This is not a replacement for the existing GV privacy or source gate.
    b=boolean_projection(g['source_contract'],SCHEMA['g008-gravityview-source-probe.json'])
    independent=boolean_projection(g['independent_fail_closed'],('date_created','date_updated'))
    boundary=boolean_projection(g['evidence_boundary'],('metadata_only','raw_source_persisted'))
    require(boundary=={'metadata_only':True,'raw_source_persisted':False},'GV_BOUNDARY')
    return {'sha256':digest(gv),'flags':b,'independent_fail_closed':independent,'boundary':boundary}

def perks_metadata(perks,head,locks):
    require(hex_id(head,40),'HEAD')
    p=decode(perks)
    require(exact_keys(p,('schema_version','evidence_class','exact_persiangravity_commit','exact_versions','exact_package_sha256','observations','licensed_source_exported')),'PERKS_SCHEMA')
    require(p['schema_version']=='1.0.0' and p['evidence_class']=='G009_EXACT_INSTALLED_GRAVITY_PERKS_SOURCE_PROBE' and p['exact_persiangravity_commit']==head and p['licensed_source_exported'] is False,'PERKS_IDENTITY')
    names=('gravityperks','gpfileuploadpro','gpadvancedselect')
    require(p['exact_versions']=={n:lock(locks,n)['version'] for n in names} and p['exact_package_sha256']=={n:lock(locks,n)['sha256'] for n in names},'PERKS_PACKAGE')
    require(exact_keys(p['observations'],PERKS_FIELDS),'PERKS_INVENTORY')
    lines={}
    for group,fields in PERKS_FIELDS.items():
        record=p['observations'][group];require(exact_keys(record,('source_file',*fields)),'PERKS_FIELDS')
        for k in fields:
            v=record[k];require(type(v) is int and 0<v<=100000000,'PERKS_LINE')
            lines[group+'.'+k]=v
    return {'sha256':digest(perks),'line_observations':lines}

def extra_projection(discovery,gv,perks,head,locks):
    return {'schema':'WU008_SOURCE_CLASSIFICATION_METADATA_V1','head':head,
            'source_discovery':discovery_classifications(discovery,head,locks),
            'gravityview':gravityview_metadata(gv,head,locks),
            'perks':perks_metadata(perks,head,locks),
            'scope':'FIXED_FIELDS_ONLY','runtime_qualification':'NOT_CLAIMED','transfer_status':'NOT_ADMITTED'}

def combined_projection(discovery,residual,gv,perks,http,head,tree,pgr_sha,locks):
    prior=project(discovery,residual,http,head,tree,pgr_sha,locks)
    result=extra_projection(discovery,gv,perks,head,locks)
    result['original_projection']=prior
    return result
