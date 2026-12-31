<?php
// Inclusion par lot-f.php dans le bac à sable SQLite.
if(PHP_SAPI!=='cli'||!isset($root,$solo))exit;
foreach(['ctp_resultats_archives','importer_correction','importer_correction_individuelle'] as $file)
    checkF(copy("$argv[1]/$file.php","$root/$file.php"),$file);
foreach(['criteres','niveaux','corrections'] as $file)file_put_contents("$root/bootstrap_$file.php",'');
$pdo->exec("CREATE TABLE tp_copies_seances(copie_id INTEGER,tp_id INTEGER,eleve_id INTEGER,evaluation_avant,evaluation_saisie);
 INSERT INTO tp_copies_seances VALUES(1,1,1,NULL,0);
 CREATE TABLE competences_referentiel(id,code,libelle,actif);
 INSERT INTO competences_referentiel VALUES(1,'C01','Test',1);
 CREATE TABLE criteres_competences(id,competence_id,ordre,actif);
 INSERT INTO criteres_competences VALUES(1,1,1,1);
 CREATE TABLE tp_criteres(tp_id INTEGER,critere_id,ordre);
 INSERT INTO tp_criteres VALUES(1,1,1);
 CREATE TABLE niveaux(id,code,libelle,couleur,couleur_texte,valeur,actif);
 INSERT INTO niveaux VALUES(1,'A','Avant','','',12,1),(2,'B','Après','','',15,1);
 CREATE TABLE evaluations_tp(id INTEGER PRIMARY KEY,tp_id INTEGER,eleve_id INTEGER);
 INSERT INTO evaluations_tp VALUES(1,1,1);
 CREATE TABLE evaluations_criteres(evaluation_id,critere_id,niveau_id INTEGER,code_historique,libelle_historique,
   UNIQUE(evaluation_id,critere_id));
 INSERT INTO evaluations_criteres VALUES('1','1',1,'A','Avant');
 CREATE TABLE corrections_tp(evaluation_id PRIMARY KEY,points_reussis,a_ameliorer,pour_progresser,date_import)");
file_put_contents("$root/config.php", <<<'ADAPTER'
<?php
class LocalDB extends PDO {
    function query(string $q,?int $mode=null,mixed ...$args):PDOStatement|false {
        if($q==='SHOW COLUMNS FROM evaluations_criteres')$q="SELECT name AS Field FROM pragma_table_info('evaluations_criteres')";
        return parent::query($q,$mode,...$args);
    }
    function prepare(string $q,array $options=[]):PDOStatement|false {
        $q=str_replace([' FOR UPDATE','NOW()'],['','CURRENT_TIMESTAMP'],$q);
        if(str_contains($q,' ON DUPLICATE KEY UPDATE ')){
            [$sql,$update]=explode(' ON DUPLICATE KEY UPDATE ',$q);
            $q=$sql.' ON CONFLICT DO UPDATE SET '.preg_replace('/VALUES\((\w+)\)/','excluded.$1',$update);
        }
        return parent::prepare($q,$options);
    }
}
$pdo=new LocalDB('sqlite:'.__DIR__.'/test.db');
$pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE,PDO::FETCH_ASSOC);
ADAPTER);
file_put_contents("$root/import.php", <<<'RUN'
<?php
if(PHP_SAPI!=='cli')exit;
$_POST=['tp'=>1,'classe'=>1,'groupe'=>'tous','eleve'=>1];
$_FILES=['correction'=>['error'=>0,'tmp_name'=>__DIR__.'/grade.json','size'=>filesize(__DIR__.'/grade.json')]];
require __DIR__.($argv[1]==='solo'?'/importer_correction_individuelle.php':'/importer_correction.php');
RUN);
$original=$solo['references'];
$pdo->prepare("UPDATE tp_h1_modules SET etat=? WHERE copie_id=1")->execute([$deposit($case->state,2)]);
$current=controllerF($root,'solo')['parc']['references'];
checkF(array_keys(array_diff_assoc($original,$current))===['remise'],'R-02');
$errors=0;
foreach(['solo','batch'] as $mode){
    $pdo->exec('UPDATE tp_copies SET generation_travail=1 WHERE id=1');
    foreach(['valide'=>$current,'remise'=>$original,'copie'=>array_replace($current,['copie'=>$batch[1]['parc']['references']['copie']]),
       'generation'=>array_replace($current,['generation'=>2]),'ancienne-generation'=>$current] as $kind=>$refs){
        if($kind==='ancienne-generation')$pdo->exec('UPDATE tp_copies SET generation_travail=2 WHERE id=1');
        $pdo->exec("UPDATE evaluations_criteres SET niveau_id=1,code_historique='A',libelle_historique='Avant';
                    UPDATE tp_copies_seances SET evaluation_saisie=0; DELETE FROM corrections_tp");
        $one=['eleve_id'=>1,'references'=>$refs,'competences'=>['C01.1'=>'B'],
              'commentaires'=>['points_reussis'=>'Test','a_ameliorer'=>'','pour_progresser'=>'']];
        $payload=['tp'=>['id'=>1]]+($mode==='solo'?['format'=>'C2-correction']+$one:
            ['format'=>'C2-corrections-lot','corrections'=>[$one]]);
        file_put_contents("$root/grade.json",encodeF($payload));
        $p=proc_open([getenv('F_PHP')?:PHP_BINARY,"$root/import.php",$mode],[1=>['pipe','w'],2=>['redirect',1]],$pipes);
        $out=stream_get_contents($pipes[1]); fclose($pipes[1]);checkF($out==='',substr($out,0,180));
        checkF(proc_close($p)===0,'Import');
        $value=$pdo->query("SELECT valeur FROM evaluations_criteres JOIN niveaux ON niveau_id=niveaux.id")->fetchColumn();
        $expected=$kind==='valide'?15:12;
        echo "F3 $mode $kind : 12 -> $value (attendu $expected)\n";
        if($value!==$expected)$errors++;
    }
}
if($errors)exit(1);
