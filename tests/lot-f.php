<?php
// CLI local uniquement. Les contrôleurs s'exécutent dans un dossier jetable.
if (PHP_SAPI !== 'cli') exit;
function checkF($ok,$msg){if(!$ok)throw new RuntimeException($msg);}
function encodeF($v){return json_encode($v,JSON_THROW_ON_ERROR);}
function controllerF($root,$suffix){
    $p=proc_open([getenv('F_PHP')?:PHP_BINARY,"$root/run.php",$suffix],
      [1=>['pipe','w'],2=>['redirect',1]],$pipes);
    $s=stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    checkF(proc_close($p)===0 && json_validate($s), "Export $suffix ".substr($s,0,180));
    return json_decode($s,true,128,JSON_THROW_ON_ERROR);
}
$root=sys_get_temp_dir().'/lot-f-'.bin2hex(random_bytes(12));
$dir=$root.'/tps/D3-TEST-033';
mkdir($dir,0700,true);
register_shutdown_function(static function()use($root){
    $it=new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root,FilesystemIterator::SKIP_DOTS),RecursiveIteratorIterator::CHILD_FIRST);
    foreach($it as $file)$file->isDir()?rmdir($file->getPathname()):unlink($file->getPathname());
    rmdir($root);
});
foreach(['ctp_export','ctp_parc','paquet_tp','version','description_correction_loader',
 'exporter_correction','exporter_correction_individuelle','ctp_generation_evaluation'] as $file)
    checkF(copy("$argv[1]/$file.php","$root/$file.php"),$file);
require "$root/ctp_export.php";
file_put_contents("$root/auth.php",'<?php function exiger_professeur(){if(PHP_SAPI!=="cli")exit;}');
file_put_contents("$root/config.php",'<?php $pdo=new PDO("sqlite:".__DIR__."/test.db");$pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE,PDO::FETCH_ASSOC);');
file_put_contents("$root/run.php", <<<'RUN'
<?php
if(PHP_SAPI!=="cli")exit;
$_GET=['tp'=>1,'classe'=>1,'groupe'=>'tous','eleve'=>1];
require __DIR__.($argv[1] === 'solo'?'/exporter_correction_individuelle.php':'/exporter_correction.php');
RUN);
$case=json_decode(file_get_contents($argv[2]),false,128,JSON_THROW_ON_ERROR);
$manifest=['id'=>basename($dir),'missions'=>[],'modules'=>[['id'=>'r2d3-parc','type'=>'module','version'=>'30.1.0']],
    'resources'=>[['id'=>'parc-initial','path'=>'initial.json'],['id'=>'parc-role','path'=>'role.json']]];
$sha=hash('sha256',encodeF($case->base));
foreach(['tp.json'=>$manifest,'initial.json'=>$case->base,'role.json'=>['actorId'=>$case->actor,'supportLevel'=>1]] as $path=>$value){
    $raw=encodeF($value);
    $files[$path]=hash('sha256',$raw);
    $data[$path]=base64_encode($raw);
    if($path==='tp.json')file_put_contents("$dir/tp.json",$raw);
}
file_put_contents("$dir/empreintes.json",encodeF(['archive'=>$sha,'files'=>$files]));
file_put_contents("$dir/ressources.php",'<?php return '.var_export($data,true).';');
[$ctx,$base]=c2_e2_base($dir,$manifest,$sha);
require "$root/config.php";
$pdo->exec("CREATE TABLE tp_copies (id INTEGER PRIMARY KEY,tp_id INTEGER,eleve_id INTEGER,courante INTEGER,copie_ref,generation_travail INTEGER);
 CREATE TABLE tp_remises (tp_id INTEGER,eleve_id INTEGER,statut);
 CREATE TABLE tp_copies_versions (copie_id INTEGER,tp_id INTEGER,preparation_id,sha_preparation);
 CREATE TABLE tp_versions (tp_id INTEGER,sha_archive,version_paquet);
 CREATE TABLE tp_h1_modules (copie_id INTEGER,module_id,etat);
 CREATE TABLE tp_preparations(id INTEGER,tp_id,contenu_prive);
 CREATE TABLE tp(id INTEGER,code,titre,actif);
 CREATE TABLE classes(id INTEGER,nom);
 CREATE TABLE eleves(id INTEGER,classe_id INTEGER,actif,nom,prenom,groupe_b);
 CREATE TABLE tp_competences(tp_id,competence_id);
 CREATE TABLE competences(id,code,libelle);
 CREATE TABLE tp_questions(id,cle,libelle,reponse_attendue,ordre,tp_id INTEGER);
 CREATE TABLE tp_question_corriges_champs(question_id,champ,valeur);
 CREATE TABLE tp_question_competences(question_id,competence_id);
 INSERT INTO tp_questions VALUES(1,1,'Diagnostic','',1,1);
 CREATE TABLE reponses_tp(tp_id,eleve_id,champ,valeur);
 INSERT INTO tp VALUES(1,'D3-TEST-033','Recette',1);
 INSERT INTO tp_preparations VALUES(1,1,'[]');
 INSERT INTO classes VALUES(1,'CIEL');
 INSERT INTO eleves VALUES(1,1,1,'A','Test',0),(2,1,1,'B','Témoin',0)");
$pdo->prepare("INSERT INTO tp_versions VALUES(1,?,'1.0.0')")->execute([$sha]);
$deposit=function($state,$revision)use($ctx,$case){
    [, $str]=c2_parc_depot($state,[$ctx,$case->base],$revision);
    $d=json_decode($str);$d->finalized=true;
    return encodeF($d);
};
foreach([1=>$case->state,2=>$case->base] as $i=>$state){
    $pdo->prepare("INSERT INTO tp_copies VALUES(?,1,?,1,?,1)")->execute([$i,$i,hash('sha256','test'.$i)]);
    $pdo->prepare('INSERT INTO tp_copies_versions VALUES(?,1,1,?)')->execute([$i,hash('sha256','[]')]);
    $pdo->prepare("INSERT INTO tp_h1_modules VALUES(?,'r2d3-parc:1a',?)")->execute([$i,$deposit($state,1)]);
}
checkF(!c2_parc_exports($pdo,1,[1,2],$dir),'Non rendu');
$pdo->exec("INSERT INTO tp_remises VALUES(1,1,'rendu'),(1,2,'rendu')");
$batch=controllerF($root,'batch')['copies'];
$solo=controllerF($root,'solo')['parc'];
checkF(count($batch)===2 && $batch[0]['parc']===$solo,'Individuel / collectif');
checkF($batch[1]['parc']['references']['copie']!==$solo['references']['copie'],'Isolation');
$r=$solo['preuves_techniques'];
$legacy=$case->name==='legacy';
$initialHash=hash('sha256',encodeF($case->state));
$timeline=$r['r2']['details_chronologie']??[];
checkF(empty($batch[1]['parc']['preuves_techniques']['r2']['details_chronologie']),'Témoin contaminé');
if($legacy){
    checkF(!$timeline && in_array('chronologie_commune_absente',$r['limites'],true),'Ancienne copie');
    checkF(!isset($case->state->pedagogicalTrace),'Conversion silencieuse');
    $saved=json_decode($pdo->query("SELECT etat FROM tp_h1_modules WHERE copie_id=1")->fetchColumn());
    checkF(hash('sha256',encodeF($saved->state))===$initialHash,'Ancienne copie réécrite');
    echo "legacy : revue manuelle, état conservé\n";
    exit;
}
$rows=[];
foreach($r['r2']['details_chronologie']??[] as $row)$rows[$row['sequence']]=$row;
checkF(count($rows)===count($timeline),'Séquence dupliquée');
$count=$total=0;
$mask=['usb_key-contre'=>'canonEject','cloud-contre'=>'canonView','smb-contre'=>'canonView'][$case->name]??null;
$masked=0;
$policies=[];
foreach($case->state->pedagogicalTrace->entries??[] as $entry){
    $d=$entry->r2->detail033??null;
    if(!$d || $entry->sequence<=count($case->base->pedagogicalTrace->entries??[]))continue;
    $total++;
    $row=$rows[$entry->sequence]??[];
    $actual=$row['preuve_r2']['detail033']??[];
    if(!$actual){
        checkF($mask===$d->operation,"Détail manquant $entry->sequence/$d->operation");
        $third=$mask==='canonEject';
        checkF(in_array($third?'r2_acteur_incoherent':'r2_preuve_033_non_confirmee',$r['limites'],true),'Limite absente');
        if($third)checkF(($row['origine']??null)!=='eleve_declare','Attribution au mauvais élève');
        $masked++;
        continue;
    }
    if($d->operation==='canonSend' && str_starts_with($case->name,'smtp-'))
        $policies[]=[$actual['strict'],$actual['disclosed']];
    foreach(['operation','changed','technical','disclosed','strict','success','scope','page','scanId','assessment','jobId'] as $k)
        checkF(($actual[$k]??null)===json_decode(encodeF($d->$k??null),true),"Divergence $k");
    if($d->operation==='advance')checkF($row['origine']==='moteur','Avancement');
    $delivery=$entry->outcome->result->result->delivery??null;
    if($d->operation==='canonSend' && $delivery)checkF($row['preuve_r2']['livraison033']===json_decode(encodeF($delivery),true),'Réception');
    $count++;
}
checkF($total>0 && $count+$masked===$total,'Comptage');
if(str_starts_with($case->name,'smtp-')){
    $strict=$case->name!=='smtp-report';
    checkF($policies===($case->name==='smtp-ok'?[[true,false]]:[[$strict,true],[$strict,false]]),'F1');
}
// Altérations de copies en mémoire uniquement, après export et avant toute note.
function coherentF(array $native,array $resumed,array $solo,array $batch):bool{
    if(!$native || encodeF($native)!==encodeF($resumed) || $solo!==$batch)return false;
    $seen=[];
    foreach($solo['preuves_techniques']['r2']['details_chronologie']??[] as $line){
        $n=$line['sequence'];
        if(isset($seen[$n]))return false;
        $seen[$n]=true;
    }
    return true;
}
$native=$case->state->pedagogicalTrace->entries;
$resumed=$case->resumed->entries;
$collective=$batch[0]['parc'];
checkF(coherentF($native,$resumed,$solo,$collective),'Transfert initial');
$indices=array_keys(array_filter($timeline,fn($e)=>isset($e['preuve_r2']['detail033'])));
$last=end($indices);
checkF($last!==false,'Aucune preuve vérifiable');
foreach(['detail','auteur','remise','doublon','reprise'] as $fault){
    $a=$solo;$b=$collective;$copy=$resumed;
    $lines=&$b['preuves_techniques']['r2']['details_chronologie'];
    switch($fault){
        case 'detail':unset($lines[$last]['preuve_r2']['detail033']);break;
        case 'auteur':unset($a['preuves_techniques']['r2']['details_chronologie'][$last]['auteur']);break;
        case 'remise':$b['references']['remise']=$batch[1]['parc']['references']['remise'];break;
        case 'doublon':$lines[]=$lines[$last];break;
        case 'reprise':array_pop($copy);break;
    }
    unset($lines);
    checkF(!coherentF($native,$copy,$a,$b),"Anomalie ignorée $fault");
}
echo "$case->name $count/$total, $masked masqué(s), 5 écarts détectés\n";
if($case->name==="smtp-report")require __DIR__."/lot-f-retour.php";
