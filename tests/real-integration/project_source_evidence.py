"""Bounded source and HTTP metadata projection; not full WU008 staging approval.
Raw evidence is not changed, copied, executed, or published. Source schema derives
from exact producer blobs 3746c468581bf1f5f88e660dc66abdd5ab15f451 and
8dd1d963a6edcd8b5f41d0b6798cb727a994d2bd (source-discovery 1.7.0 / residual 1.4.0).
"""
import collections
import hashlib
import json
import re

REFERENCE_KEYS = {
    'gravityforms': ('gform_admin','admin.min.css','wp_register_style(','wp_enqueue_style('),
    'gravityflow': ('gravityflow_inbox_field_value','date_created_human_readable','last_updated_human_readable','due_date_human_readable','gravityflow_status_args','gravityflow_entry_url_status_table','gravityflow_field_value_status_table','workflow_timestamp','date_created','last_updated','due_date','gravityflow_print_styles','timeline','gform_admin'),
    'gravityview': ('date_created','date_updated','apply_filters('),
}
OPERATIONS = ('wp_enqueue_style','wp_register_style','apply_filters','add_filter','reference')
RESIDUAL_FLAGS = {
    'status_due_date': '''table_reads_operational_due_getter_directly table_formats_due_inside_column_method table_echoes_direct_output table_native_empty_uses_dash_entity table_has_no_status_value_filter table_has_no_entry_url_proof_seam export_has_separate_due_branch export_uses_generic_status_filter due_getter_is_operational_filter overdue_uses_same_due_getter'''.split(),
    'entry_detail_schedule_due_expiration': '''exact_status_box_wrapper workflow_info_precedes_step_status_in_exact_wrapper workflow_info_uses_bounded_human_field_nodes entry_id_href_keeps_ascii_numeric_authority below_workflow_info_hook_is_supported_post_value_seam queued_step_reuses_bounded_human_field_nodes workflow_info_exposes_format_pattern_filter_only format_pattern_filter_precedes_due_and_expiration due_is_direct_operational_getter_render expiration_is_direct_operational_getter_render below_workflow_hook_is_after_direct_date_output date_format_hook_is_format_string_only_and_precedes_operational_values due_has_no_downstream_value_filter expiration_has_no_downstream_value_filter schedule_reads_operational_getter_directly schedule_prints_directly schedule_has_no_value_filter schedule_getter_is_operational_filter expiration_getter_is_operational_filter schedule_validation_uses_same_getter expiration_state_uses_same_getter shared_format_hook_scopes_submitted_last_updated_due_expiration flow_format_date_delegates_to_gravityforms gravityforms_format_date_reaches_date_i18n wordpress_date_i18n_exposes_supported_filter wordpress_date_i18n_treats_numeric_input_as_local_timestamp_with_offset schedule_date_branch_uses_configured_civil_date schedule_date_field_and_delay_localize_operational_timestamp schedule_date_timestamp_reads_configured_date schedule_date_field_timestamp_reads_configured_field_and_offset schedule_delay_timestamp_uses_step_timestamp_and_offset step_timestamp_reads_step_scoped_entry_meta queued_step_status_calls_schedule_renderer'''.split(),
    'timeline_history': '''header_formats_note_date_directly gravityforms_reads_host_time_format gravityforms_renders_date_and_time_separately note_body_is_separate_escaped_content timeline_reads_gravityforms_notes timeline_inserts_initial_entry_event initial_event_uses_entry_date_created timeline_order_is_host_owned timeline_full_array_filter_runs_after_host_reverse only_timeline_data_filter_mutates_note_array common_text_timeline_reuses_note_dates gravityforms_notes_are_persisted_in_utc gravityforms_notes_return_raw_date_created'''.split(),
    'print': '''reuses_entry_detail_grid optional_timeline_reuses_entry_detail_timeline no_print_specific_date_formatter print_style_hook_is_not_date_seam workflow_sidebar_not_rendered_by_print'''.split(),
}
MAX_BYTES=16*1024**2
class Rejected(ValueError): pass

def require(ok, code):
    if not ok: raise Rejected(code)

def exact_keys(obj, keys): return type(obj) is dict and set(obj)==set(keys)
def digest(data): return hashlib.sha256(data).hexdigest()
def unique(pairs):
    out={}
    for k,v in pairs:
        require(k not in out,'DUPLICATE_KEY');out[k]=v
    return out

def decode(data):
    require(isinstance(data,bytes) and len(data)<=MAX_BYTES,'INPUT_BOUNDS')
    try: result=json.loads(data,object_pairs_hook=unique,parse_constant=lambda _:require(False,'JSON_CONSTANT'))
    except Rejected: raise
    except (ValueError,TypeError,UnicodeError,RecursionError): raise Rejected('INVALID_JSON') from None
    require(type(result) is dict,'JSON_OBJECT')
    return result

def hex_id(value,n):return isinstance(value,str) and re.fullmatch('[a-f0-9]{'+str(n)+'}',value) is not None

def identity(head,tree,pgr_sha,locks):
    require(hex_id(head,40) and hex_id(tree,40) and hex_id(pgr_sha,64),'IDENTITY_FORMAT')
    require(type(locks) is dict and set(REFERENCE_KEYS)<=set(locks),'LOCK_INVENTORY')
    for p in REFERENCE_KEYS:
        v=locks[p];require(type(v) is dict and isinstance(v.get('version'),str) and re.fullmatch(r'\d{1,3}(?:\.\d{1,3}){2,3}',v['version']) and hex_id(v.get('sha256'),64),'LOCK_FORMAT')
    versions={p:locks[p]['version'] for p in REFERENCE_KEYS}
    hashes={p:locks[p]['sha256'] for p in REFERENCE_KEYS}
    return versions,hashes

def discovery_metadata(discovery_raw,head,tree,pgr_sha,locks):
    versions,hashes=identity(head,tree,pgr_sha,locks)
    a=decode(discovery_raw)
    require(exact_keys(a,('schema_version','evidence_class','exact_persiangravity_commit','exact_persiangravity_tree','exact_persiangravity_package_sha256','exact_versions','exact_package_sha256','classifications','references')),'DISCOVERY_SCHEMA')
    require(a['schema_version']=='1.7.0' and a['evidence_class']=='EXACT_INSTALLED_VENDOR_SOURCE_DISCOVERY' and type(a['classifications']) is dict,'DISCOVERY_SCHEMA')
    require((a['exact_persiangravity_commit'],a['exact_persiangravity_tree'],a['exact_persiangravity_package_sha256'])==(head,tree,pgr_sha) and a['exact_versions']==versions and a['exact_package_sha256']==hashes,'DISCOVERY_IDENTITY')
    refs=a['references'];require(exact_keys(refs,REFERENCE_KEYS),'REFERENCE_PRODUCTS')
    summary={}
    for product,needles in REFERENCE_KEYS.items():
        require(exact_keys(refs[product],needles),'REFERENCE_INVENTORY');summary[product]={}
        for needle in needles:
            rows=refs[product][needle];require(type(rows) is list and len(rows)<=50000,'REFERENCE_BOUNDS')
            counts=collections.Counter()
            for row in rows:
                require(exact_keys(row,('file','line','operation')) and isinstance(row['file'],str) and 0<len(row['file'])<=4096 and type(row['line']) is int and 1<=row['line']<=100000000 and isinstance(row['operation'],str) and row['operation'] in OPERATIONS,'REFERENCE_SHAPE')
                counts[row['operation']]+=1
            summary[product][needle]={'count':len(rows),'operations':{op:counts[op] for op in OPERATIONS}}
    return {'original_sha256':digest(discovery_raw),'original_bytes':len(discovery_raw),'reference_counts':summary,'classifications':'ORIGINAL_REMAINS_RESTRICTED'}

def residual_metadata(residual_raw,head,tree,pgr_sha,locks):
    versions,hashes=identity(head,tree,pgr_sha,locks)
    b=decode(residual_raw)
    require(exact_keys(b,('schema_version','evidence_class','exact','source_contract','method_sources','targets')) and b['schema_version']=='1.4.0' and b['evidence_class']=='G008_RESIDUAL_EXACT_SOURCE_PROBE' and type(b['method_sources']) is dict and type(b['targets']) is dict,'RESIDUAL_SCHEMA')
    require(b['exact']=={'version':versions['gravityflow'],'sha256':hashes['gravityflow'],'gravityformsVersion':versions['gravityforms'],'gravityformsSha256':hashes['gravityforms'],'pgr_sha':head},'RESIDUAL_IDENTITY')
    contract=b['source_contract'];require(exact_keys(contract,RESIDUAL_FLAGS),'CONTRACT_INVENTORY');flags={}
    for group,keys in RESIDUAL_FLAGS.items():
        require(exact_keys(contract[group],keys) and all(type(contract[group][k]) is bool for k in keys),'CONTRACT_SHAPE')
        flags[group]={k:contract[group][k] for k in keys}
    return {'original_sha256':digest(residual_raw),'original_bytes':len(residual_raw),'source_contract':flags,'source_methods_and_windows':'ORIGINAL_REMAINS_RESTRICTED'}

def http_metadata(http_raw):
    require(isinstance(http_raw,bytes) and len(http_raw)<=MAX_BYTES,'HTTP_BOUNDS')
    lines=http_raw.splitlines()
    return {'original_sha256':digest(http_raw),'original_bytes':len(http_raw),'line_count':len(lines),'request_lines_with_query':sum(bool(re.search(rb'\b(?:GET|POST|HEAD)\s+[^\s]+\?',line)) for line in lines)}

def project(discovery_raw,residual_raw,http_raw,head,tree,pgr_sha,locks):
    versions,hashes=identity(head,tree,pgr_sha,locks)
    return {'schema':'WU008_SOURCE_HTTP_METADATA_V1','scope':'TWO_SOURCE_REPORTS_AND_HTTP_LOG_METADATA_ONLY',
        'head':head,'tree':tree,'persiangravity_package_sha256':pgr_sha,'exact_versions':versions,'exact_package_sha256':hashes,
        'discovery':discovery_metadata(discovery_raw,head,tree,pgr_sha,locks),
        'residual':residual_metadata(residual_raw,head,tree,pgr_sha,locks),
        'http':http_metadata(http_raw),'full_privacy_gate':'NOT_PROVEN','qualification':'NOT_CLAIMED'}
