<?php
// This stub only reads/writes the synthetic state in its test directory.
$args = array_values( array_filter( array_slice( $argv, 1 ), fn($s) => ! str_starts_with($s, '--path=') ) );
if ( 'eval-file' === ($args[0] ?? null) && count($args)===2 ) {
    $name = basename($args[1]);
    if (!in_array($name,['module-disable-decision-fixture.php','module-disable-cancel-early-flush.php'],true)) exit(2);
    $argv = [__DIR__.'/module-decision-fixture-stub.php', __DIR__.'/'.$name]; $argc=2;
    require __DIR__.'/module-decision-fixture-stub.php';
    return;
}
if (($args[0]??null)==='option' && ($args[2]??null)==='WPLANG') {
    $p=getenv('TEST_STATE_FILE');$state=json_decode(file_get_contents($p),true,512,JSON_THROW_ON_ERROR);
    if (($args[1]??null)==='update' && count($args)===4) $state['options']['WPLANG']=$args[3];
    elseif (($args[1]??null)==='delete' && count($args)===3) unset($state['options']['WPLANG']);
    else exit(2);
    $state['options']=(object)$state['options'];file_put_contents($p,json_encode($state,JSON_THROW_ON_ERROR));return;
}
exit(2);
