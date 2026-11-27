<?php
defined('ABSPATH') || exit(1);
$m=json_decode(file_get_contents(getenv('WU008_MANIFEST_PATH')),true,512,JSON_THROW_ON_ERROR);
$id=(int)$m['g008_gravityview']['view_id'];
$u=wp_get_current_user();
$admin=$u->user_login==='runtime_admin' && in_array('administrator',(array)$u->roles,true);
$all=GVCommon::get_all_views();
$present=false;
foreach($all as $v){if((int)$v->ID===$id)$present=true;}
$cap=GVCommon::has_cap('edit_gravityviews',$id);
$g=new \GravityKit\GravityView\PageBuilder\Gutenberg\Gutenberg();
$list=$g->get_views_list();
$filtered=apply_filters('gk/gravityview/gutenberg/blocks/views',$list);
$has=function($items)use($id){foreach((array)$items as $v){if(is_array($v)&&($v['value']??null)===(string)$id)return true;}return false;};
printf("PRS_LAB_ACTOR %s %s %d %d %d %d %d\n",getenv('PRS_MODE'),getenv('PRS_LOCALE'),$admin,$present,$cap,$has($list),$has($filtered));
