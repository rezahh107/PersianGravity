<?php
// Independent read-only logical comparison of the disposable WordPress DB.
mysqli_report(MYSQLI_REPORT_ERROR|MYSQLI_REPORT_STRICT);
function db_capture(): array {
    $db=new mysqli('127.0.0.1','root','wu008-root','wordpress',3306);
    $db->set_charset('utf8mb4');
    $tables=$db->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")->fetch_all(MYSQLI_NUM);
    $out=['schema'=>[], 'ordinary'=>[], 'options'=>[], 'volatile'=>[], 'sessions'=>[], 'user_meta'=>[]];
    foreach($tables as [$name,$kind]){
        if(!preg_match('/^[A-Za-z0-9_]+$/D',$name))throw new RuntimeException('Unexpected table identifier');
        $ident=chr(96).$name.chr(96);
        $create=$db->query('SHOW CREATE TABLE '.$ident)->fetch_row()[1];
        $out['schema'][$name]=hash('sha256',$create);
        $result=$db->query('SELECT * FROM '.$ident);
        $hashes=[];
        while($row=$result->fetch_assoc()){
            $h=hash('sha256',serialize($row));
            if(str_ends_with($name,'_options')&&isset($row['option_name'])){
                $key=$row['option_name'];
                $group=preg_match('/^_(?:site_)?transient_/',$key)||$key==='cron'?'volatile':'options';
                $out[$group][$name.':'.$key]=$h;
            }elseif(str_ends_with($name,'_usermeta')&&isset($row['meta_key'])){
                $group=$row['meta_key']==='session_tokens'?'sessions':'user_meta';
                $out[$group][$name.':'.$row['umeta_id']]=$h;
            }else{$hashes[]=$h;}
        }
        sort($hashes,SORT_STRING);
        $out['ordinary'][$name]=hash('sha256',serialize($hashes));
    }
    $db->close();
    return $out;
}
function db_diff(array $a,array $b): array{
    $counts=[];
    foreach(['schema','ordinary','options','volatile','sessions','user_meta'] as $group){
        $n=0;
        foreach(array_unique(array_merge(array_keys($a[$group]),array_keys($b[$group]))) as $k){
            if(($a[$group][$k]??null)!==($b[$group][$k]??null))++$n;
        }
        $counts[]=min($n,99999);
    }
    return $counts;
}
try{
    $cmd=$argv[1]??'';
    $file=$argv[2]??'';
    $data=db_capture();
    if($cmd==='capture'){
        if(file_put_contents($file,json_encode($data,JSON_THROW_ON_ERROR))===false)throw new RuntimeException('Capture write failed');
    }elseif($cmd==='compare'){
        $old=json_decode(file_get_contents($file),true,512,JSON_THROW_ON_ERROR);
        $phase=$argv[3]??'';
        $locale=$argv[4]??'';
        if(!in_array($phase,['BEFORE_FLUSH','AFTER_FLUSH','CLEANUP'],true)||!in_array($locale,['fa_IR','en_US','FINAL'],true))throw new RuntimeException('Unknown comparison target');
        echo 'PRS_LAB_DB '.$phase.' '.$locale.' '.implode(' ',db_diff($old,$data))."\n";
    }else{exit(2);}
}catch(Throwable $e){fwrite(STDERR,'PRS database probe unavailable'."\n");exit(1);}
