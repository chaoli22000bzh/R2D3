export const style = `
*{box-sizing:border-box;min-width:0}
:host{margin:0;--bg:#edf1f6;--ink:#17263a;--card:white;--line:#cdd5de;--muted:#516178;--blue:#065fae;--pale:#e1efff;--good:#006d42;--bad:#a52718;background:var(--bg);color:var(--ink);font:14px "Segoe UI",Arial,sans-serif}

:host([data-dark]){color-scheme:dark;--bg:#131920;--ink:#f2f6fc;--card:#252d37;--line:#4b586a;--muted:#c0ccdc;--blue:#8dcaff;--pale:#204566;--good:#72ebbb;--bad:#ffac9e}

button,input,select{font:inherit;background:var(--card);color:inherit;border:1px solid var(--line);border-radius:6px;padding:.56em .85em;max-width:100%}
button,select{cursor:pointer}
button{display:inline-flex;align-items:center;justify-content:center;gap:.45em}
button:hover:enabled{filter:brightness(.93)}
button:active:enabled{transform:translateY(1px)}
button:disabled{opacity:.6;cursor:default}
button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid #359dff;outline-offset:1px}
svg{width:1.35em;height:1.35em;flex:none;vertical-align:middle}
.row,nav,header,footer,.tabbar{display:flex;align-items:center;gap:8px}
.wrap,nav,footer{flex-wrap:wrap}
.grow{flex:1}
.bar{background:var(--card);border-bottom:1px solid var(--line);padding:10px 2vw;gap:9px}
.bar strong{font-size:15px;margin-right:8px}
.bar select{background:var(--bg);font-weight:600}
.active{background:var(--pale);color:var(--blue);border-color:var(--blue)}
.primary{background:#0868ba;color:white;border:1px solid #0868ba}

#work{max-width:1120px;padding:0 12px 20px;margin:auto}
.tabbar{padding:10px 0;flex-wrap:wrap}
.tabbar button{font-weight:600}
.tabbar small{margin-left:auto}
small,.muted{color:var(--muted)}
.good{color:var(--good)}
.bad{color:var(--bad)}
h1,h2,h3,p{margin:0 0 .7em}
h2{font-size:1.3em}
h3{font-size:1.05em}
p{line-height:1.5}
.pane{border:1px solid var(--line);border-radius:10px;background:var(--card);padding:17px}

#physical{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-top:10px;background:var(--card);padding:10px 14px;border:1px solid var(--line);border-radius:9px}
#physical span{color:var(--muted)}
#physical b{display:flex;align-items:center;gap:5px}

.bevel{background:linear-gradient(140deg,#414247,#141518 45%,#323337);padding:clamp(7px,1.3vw,16px);border:1px solid #141516;box-shadow:inset 0 2px #62646a,0 6px 12px #11213930;border-radius:20px;max-width:1000px;margin:auto}

#screen{container-type:inline-size;color-scheme:light;color:white;background:#202021;isolation:isolate;border:2px solid #111;position:relative;overflow:hidden;font-family:Arial,sans-serif}

.panel{display:flex;flex-direction:column;min-height:58.6cqw;font-size:1.65cqw;background:#2c2c2d}
.panel button,.panel input,.panel select{border-radius:3px;padding:.48em .62em;color:#151617;background:linear-gradient(#fff,#e3e5e7);border:1px solid #7b848b;box-shadow:0 1px 2px #0002;font-weight:500;line-height:1.18}

.panel button:disabled{opacity:.66}
.panel button svg{width:1.65em;height:1.65em}
.panel .blk,.panel header button,.panel footer button{background:#222;color:#fff;border:0;border-right:1px solid #454545;box-shadow:none;border-radius:0}

.panel header,.panel footer{background:#202020;color:#fff;gap:0;flex-wrap:nowrap;min-height:5.7cqw}
.panel header button{height:5.7cqw}
.panel header .ttl{justify-content:start;padding-left:1cqw;font-size:1.08em;flex:1;gap:.8em}
.panel header .mini,.panel footer{font-size:.82em}
.panel footer{min-height:4.1cqw}
.panel footer .grow{padding:0 1em}
.panel header .mini svg{color:#8cd2ff}
.panel .board{display:grid;grid-template-columns:78% 22%;flex:1}

.homegrid{display:grid;grid-template-columns:repeat(3,1fr);gap:1.1cqw;padding:2.6cqw 4cqw 1.3cqw}
.panel .tile{display:flex;flex-direction:column;gap:.2em;background:#252525;border:1px solid #414141;color:white;border-radius:1cqw;box-shadow:0 2px 3px #0003;font-size:1.03em;min-height:17.2cqw}
.tile span{min-height:2.4em}
.panel .tile svg{width:10cqw;height:9.4cqw;filter:drop-shadow(0 4px 3px #0009)}
.panel .tile:disabled{opacity:.83}
.panel .tile:hover:enabled{border-color:#a1dbff;background:#434343}
.dots{text-align:center;font-size:.82em;letter-spacing:.5em}

.rail{display:flex;flex-direction:column;background:#3a3b3d;gap:.35cqw;padding:.5cqw;font-size:.85em;border-left:1px solid #171717}
.rail>.row{padding:.3em .6em}
.rail .history{background:#b3b4b6;color:#111;min-height:7.6cqw;padding:0 .6em .4em;overflow-wrap:anywhere}
.history b{display:block;color:#111;background:#c9d2dc;padding:.3em .5em;margin:0 -.6em .45em;border-left:.6em solid #72bc8f;font-size:.91em}
.rail .blk{height:3.85cqw}
.rail .stop{margin-top:auto;color:white;background:#333;border-color:#393939}
.stop svg{color:#ff7358}

.panel .surface{flex:1;background:linear-gradient(130deg,var(--tone),var(--wash));display:flex;flex-direction:column;color:#141414}
.send{--tone:#007b45;--wash:#a3d8ba}
.mem{--tone:#74663c;--wash:#ddcfaa}
.web{--tone:#11618e;--wash:#a3c4d6}
.surface>.row:first-child{color:white;min-height:4.2cqw;padding:.45em 1em;background:var(--tone)}
.cols{display:grid;grid-template-columns:2fr 1fr;gap:1.15cqw;flex:1;padding:1.5cqw}
.stack{display:flex;flex-direction:column;gap:.55cqw}
.panel .option{display:flex;justify-content:start;text-align:left;gap:1em;flex:1}
.option svg{color:#235e7d}
.option small{display:block;font-size:.83em;color:#34383a;margin-bottom:.3em}
.panel .yellow{background:linear-gradient(#ffe676,#e4b527);border-color:#82671e}
.panel .green{color:white;background:linear-gradient(#3da975,#08603e);border-color:#084e36}
.panel .row>button{flex:1}
.panel .address{background:#fff;flex:1;min-height:11cqw;border:1px solid #70777b;overflow:auto}
.address .caption{color:#252525;background:#cfdbda;font-size:.9em;padding:.5em}
.address .target,.panel .picked{background:#ffdf00;color:#141414;padding:.55em;overflow-wrap:anywhere}
.panel .choices{display:grid;grid-template-columns:repeat(3,1fr);gap:.5em;flex:1}
.choices button{flex-direction:column}
.panel .choices svg{width:4em;height:3.8em}
.panel .start{background:linear-gradient(#239beb,#075696);border:1px solid #042d4e;color:white;font-size:1.18em;min-height:5.4cqw;font-weight:bold}
.panel .start svg{color:#76ff96}
.panel .runbar{display:flex;gap:.8em;padding:0 1.5cqw 1.3cqw;justify-content:end}
.runbar button{min-width:16cqw}
.panel .box{margin:1.5cqw;background:#e4e6ed;border:1px solid #747b81;padding:1.5cqw;flex:1;display:flex;flex-direction:column;gap:1cqw}
.panel .fileRow{justify-content:start;text-align:left;border-radius:0;padding:.6em;gap:1em;overflow-wrap:anywhere}
.panel .fileRow svg{color:#866b1b}
.panel .box label{display:grid;grid-template-columns:28% 1fr;gap:1em;align-items:center}
.box label input,.box label select{width:100%;background:#fff}
.panel .center{align-items:center;justify-content:center;text-align:center}
.panel .center svg{width:4em;height:4em;color:#195c89}
.panel .center p{max-width:85%}
.panel .hint{font-size:.9em;color:#434650}
.panel progress{width:70%;height:1.9em;accent-color:#008b61}

.pc{background:radial-gradient(ellipse at 68% 80%,#50bbef,#0658aa 44%,#06306f);padding:3% 3% 0;border-radius:10px;overflow:hidden;min-height:480px;display:flex;flex-direction:column;gap:12px}
.win{display:flex;flex-direction:column;flex:1;min-height:450px;background:var(--card);border:1px solid #ffffff66;box-shadow:0 9px 24px #001c443f;border-radius:9px;overflow:hidden}
.win>header{background:var(--bg);padding-left:12px;min-height:39px;font-size:13px}
.win>header button{border:0;background:none;border-radius:0;padding:.65em 1.25em}
.win>header button:last-child:hover{color:white;background:#bd142b}
.path{background:var(--bg);padding:7px;gap:10px;display:flex;align-items:center}
.path span{border:1px solid var(--line);background:var(--card);padding:.55em 1em;border-radius:6px;flex:1;overflow-wrap:anywhere}
.explore{display:grid;grid-template-columns:190px 1fr;flex:1}
.side{border-right:1px solid var(--line);padding:10px;background:var(--bg)}
.side button,.list button{border:0;background:transparent;justify-content:start;width:100%;text-align:left}
.side button.active,.side button:hover,.list button:hover{background:var(--pale)}
.side svg,.list svg{color:var(--blue)}
.list{padding:12px;overflow:auto}
.colsPC,.list .entry{display:grid;grid-template-columns:1fr 22% 25%;align-items:center;gap:8px;padding:10px;overflow-wrap:anywhere}
.colsPC{font-size:13px;border-bottom:1px solid var(--line);color:var(--muted)}
.entry span:first-child{display:flex;align-items:center;gap:8px}
.entry svg{color:#d24432}
.task{padding:8px;display:flex;align-items:center;justify-content:center;background:#e8f4ffed;color:#153359;gap:8px;margin:0 -4%;flex-wrap:wrap}
.task button{background:transparent;color:inherit;border:0}
.task .active{box-shadow:inset 0 -3px #1675cd;background:#fff9}
.desk{flex:1;display:flex;flex-wrap:wrap;align-content:start;gap:15px}
.desk button{flex-direction:column;color:white;background:#06367388;border:0;font-size:14px;width:125px;height:110px;text-shadow:0 1px 2px #000}
.desk svg{width:44px;height:44px}
.mailhead{background:#0e68b2;color:white;padding:13px;font-size:17px}
.mailrow{padding:14px;border-bottom:1px solid var(--line)}
.mailrow button{margin-top:5px}
.paper{width:18em;max-width:100%;aspect-ratio:210/297;background:white;color:#192838;box-shadow:0 3px 14px #0003;margin:0 auto;padding:1.45em;text-align:left;position:relative;font-size:1em}
.paper h2{color:#0a557b;font-size:1.28em;border-top:3px solid #1a8192;padding-top:.7em;margin-top:1.2em}
.paper div{padding:.52em 0;border-bottom:1px solid #bdc9d2;font-size:.87em}
.paper em{position:absolute;bottom:1.25em;font-size:.8em}
.paper.gray{filter:grayscale(1)}
.panel .paper{font-size:1.03em}
.panel .preview{display:grid;grid-template-columns:1fr 1fr;align-items:center}
.panel .preview .paper{font-size:.97em}
.viewer{padding:15px;background:#50545a;flex:1}
.viewer .paper{font-size:17px}
.space{padding:1em}

dialog{background:var(--card);color:var(--ink);border:1px solid var(--line);width:min(94vw,610px);max-height:91dvh;padding:0;border-radius:13px;box-shadow:0 15px 65px #0006}
dialog::backdrop{background:#05132580}
dialog>article{padding:22px;overflow-wrap:anywhere}
dialog footer{justify-content:end;border-top:1px solid var(--line);padding:12px;position:sticky;bottom:0;background:var(--card)}
.line{display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid var(--line);padding:.76em 0}
.line b{text-align:right}
.record{padding:9px 0;border-top:1px solid var(--line);font-size:13px}
.record small{display:block;margin-top:4px;overflow-wrap:anywhere}
.note{border-left:4px solid var(--blue);background:var(--pale);padding:12px;margin:12px 0}
.wide{width:100%;justify-content:start;text-align:left;margin:.3em 0}
#ccroot{max-width:730px;margin:auto;width:100%}
#pcwin{flex:1;display:flex;flex-direction:column}
#moving{position:relative;overflow:auto}

@media(max-width:680px){.bar strong{font-size:13px}
.bar select{width:100%;order:5}
.bar button{padding:.55em}
.tabbar small{display:none}
.tabbar button{font-size:12px}
.explore{grid-template-columns:1fr}
.side{display:flex;flex-wrap:wrap;gap:3px}
.side button{width:auto;font-size:12px}
.colsPC,.list .entry{grid-template-columns:1fr 26%;font-size:12px}
.colsPC :last-child,.list .entry span:last-child{display:none}
.task button{font-size:12px;padding:6px}
.bevel{border-radius:10px}
#physical{font-size:13px}
.pc{padding:6px}
.win{min-height:390px}
.line{flex-wrap:wrap}
.bar{gap:5px}
.bar .grow{display:none}
.panel{font-size:clamp(11px,2.1cqw,14px);min-height:83cqw}
.panel header button{height:auto}
.panel header .mini{display:none}
.panel .board{grid-template-columns:72% 28%}
.homegrid{padding:2cqw;grid-template-columns:1fr 1fr}
.panel .tile{min-height:23cqw}
.panel .choices{grid-template-columns:1fr 1fr}
.panel .option{gap:.4em}
.cols{grid-template-columns:1.4fr 1fr}
.panel button{padding:.55em .24em}
.panel .runbar button{padding:.65em}
.panel .preview .paper{font-size:2cqw}
.rail .blk{min-height:8cqw}
.panel .box label{grid-template-columns:34% 1fr;gap:4px}
.panel .box{gap:2cqw}
.panel .center p{max-width:96%}
.rail{gap:1cqw}
.rail .history{min-height:14cqw}
.panel footer{flex-wrap:wrap}
.viewer .paper{font-size:14px}
.panel header .ttl{flex:1.5}
.panel .stack{gap:1cqw}
.panel .address{min-height:23cqw}
}

:host([data-dark]) .task{background:#192837;color:#edf6ff}
:host([data-dark]) .task .active{background:#32485b}

:host([data-dark]) .panel{color-scheme:light}

#inner{display:flex;flex-direction:column;flex:1}

#moving .mailrow{overflow-wrap:anywhere}

#physical button{min-height:36px}

@media(max-width:500px){.bar strong{width:100%}
.bar{justify-content:space-between}
.panel .runbar{flex-wrap:wrap}
.panel .runbar button{font-size:12px}
.panel .option{overflow-wrap:anywhere}
.panel .address{width:100%}
.panel header .ttl{font-size:1em}
.homegrid{gap:4px}
.panel .board{grid-template-columns:73% 27%}
.panel .rail{font-size:10px}
.panel .rail button{overflow-wrap:anywhere}
.panel .rail button:nth-child(2) svg{display:none}
.panel footer button{padding:.75em .4em}
.panel .homegrid .tile svg{width:12cqw;height:12cqw}
.panel .homegrid .tile{min-height:25cqw}
.panel .choices{grid-template-columns:repeat(2,minmax(0,1fr))}
.panel .choices button{overflow-wrap:anywhere}
.panel .box label{grid-template-columns:1fr}
.panel .box input{max-width:100%}
.viewer .paper{font-size:13px}
.line select,.line input{width:100%}
.line{gap:4px}
.bar button{font-size:12px}
}

:host{display:block;min-width:0}
.wrap{overflow:auto}
.bevel{min-width:470px}
#physical{margin:8px 0}
.box,.target{overflow-wrap:anywhere}
button{cursor:pointer}
button:disabled{cursor:default}
.panel .box{overflow:auto}
.panel input{background:white;color:#111}
.panel .row{overflow-wrap:anywhere}
.panel{aspect-ratio:5/3;grid-template-columns:78% 22%;background:#222;font-family:Arial,sans-serif}
.face{grid-template-rows:6cqw minmax(0,1fr) 5cqw;min-height:0}
.panel .top,.panel footer,.panel .rail{background:#242424;color:#f8f8f8}
.panel .top{font-size:1.65cqw;padding:0 1.5cqw;border-bottom:1px solid #131313}.top svg{width:4cqw;height:4cqw}.hamb{border:1px solid #555;padding:.45cqw .65cqw;border-radius:.3cqw}
.panel footer{padding:0 .7cqw;gap:1cqw;border-top:1px solid #161616;font-size:1.5cqw}.panel footer button{background:#232323;border-color:#494949;min-height:3.85cqw}.clock{padding:0 1cqw;font-variant-numeric:tabular-nums}
.panel .home{gap:1.5cqw 2cqw;padding:2cqw 4cqw .7cqw;grid-template-rows:1fr 1fr 3cqw;background:#2c2c2c}
.panel .home .tile,.panel .home .tile:disabled{font-size:1.69cqw;padding:.55cqw;line-height:1.06;background:#242424;border:1px solid #393939;box-shadow:none;border-radius:.75cqw}
.panel .home .tile svg{width:10.7cqw;height:10.7cqw;transform:none;margin:0 auto 1cqw;opacity:1}.panel .tile:disabled{color:#c8c8c8}
.panel .rail{border-left:1px solid #4b4b4b;padding:0 .6cqw;gap:.45cqw;font-size:1.43cqw;min-height:0;overflow:hidden}
.panel .headkeys{display:grid;grid-template-columns:42% 58%;height:11cqw;flex-shrink:0}.panel .headkeys button{font-size:1.45cqw;padding:.25cqw;border-color:#414141}.headkeys button:first-child{grid-row:span 2;font-size:1.25cqw!important;overflow-wrap:normal;line-height:1.5}.panel .headkeys button:first-child::first-line{font-size:2cqw}
.panel .timeline{border-top:1px solid #505050;padding:.8cqw 0 0}.timeline span{float:right}.entries{overflow:auto;flex:1;background:#3c3c3c}.panel .rail .entries .entry{color:#202020;background:#c3c4c6;border-radius:0;padding:0;margin-bottom:.3cqw;font-size:1.37cqw}
.entry div{padding:.35cqw .5cqw;overflow:hidden;text-overflow:ellipsis}.entry div:first-child{background:#525252;color:white}.entry svg{width:2.6cqw;height:2.6cqw;vertical-align:middle;margin-right:.45cqw}
.panel .rail .digits{margin:0;gap:0;grid-template-rows:repeat(4,6.1cqw)}.panel .rail .digits button{min-height:0;font:2cqw Arial;border:1px solid #393939;padding:.4cqw;border-radius:0}.digits small{display:block;color:inherit;font-size:.95cqw;min-height:1cqw;letter-spacing:.1cqw}
.panel .rail .clear,.panel .rail .actionkeys{display:grid;grid-template-columns:33% 67%;height:5.1cqw}.panel .rail .clear button{padding:.25cqw;font-size:1.4cqw}.clear button:first-child{font-size:2cqw!important}.panel .rail .actionkeys{height:11.5cqw;grid-template-columns:65% 35%}
.panel .rail .start,.panel .rail .start:disabled{background:linear-gradient(135deg,#009e87,#008775);font-size:1.8cqw;border:1px solid #006655;color:white}.panel .rail .start:disabled{background:#275f59;color:#ccdeda}.panel .start i{display:block;font:3.3cqw Arial}.panel .rail .stop,.panel .rail .stop:disabled{font-size:1.45cqw;flex:none;min-height:5.5cqw;padding:.5cqw;color:white;background:#2a2a2a}.stop i{display:inline-block;background:#d54424;color:white;line-height:2cqw;font-style:normal;width:2cqw;margin:.6cqw}.actionkeys .stop i{display:block;margin:.9cqw auto}.stop:disabled i{opacity:.62}
.panel .keyfoot{margin-top:auto;text-align:right;padding:.55cqw;background:#212121}.panel .keyfoot button{background:#eee;color:#222;min-height:0;padding:0 .65cqw;font-size:1.25cqw;border-radius:0}

.panel{display:grid;min-height:0;height:60cqw;grid-template-rows:minmax(0,1fr)}
.panel .face{display:grid;min-width:0}
.panel .surface,.panel .box,.panel .stack,.panel .cols,.panel .tasks{min-height:0;min-width:0;overflow:auto}
.panel .surface{font-size:1.55cqw}
.panel .cols{grid-template-columns:minmax(0,1.9fr) minmax(0,1fr);padding:.9cqw;gap:.8cqw}
.panel .choices svg{width:5.8cqw;height:5.8cqw}
.panel .choices button,.panel .option{padding:.35cqw;font-size:1.5cqw}
.panel .dots{grid-column:1/-1}
.panel .rail .blk{height:auto;min-width:0}
.panel .clear,.panel .actionkeys,.panel .digits{display:grid;gap:.25cqw}
.panel .clear{grid-template-columns:30% 70%;height:4cqw}
.panel .clear button,.panel .keyfoot button{font-size:1.2cqw;padding:.25cqw}
.panel .rail .digits{grid-template-columns:repeat(3,1fr);height:23cqw}
.panel .rail .digits button{padding:.2cqw;display:block;font-size:2cqw}
.panel .digits small{display:block;font-size:.85cqw}
.panel .tasks .task{display:grid;grid-template-columns:minmax(0,1fr) auto;width:100%;margin:0;overflow-wrap:anywhere}
.panel .tasks .task span:last-child{text-align:right}
.panel .box label{display:grid;grid-template-columns:44% 56%;align-items:center;margin:.45cqw}
.panel .box input{min-width:0}
.panel .face footer button{font-size:1.3cqw}
.panel .top .ttl{white-space:nowrap}

.panel .favorites button{font-size:1.3cqw;padding:.24cqw}
.panel .cols .stack{gap:.42cqw}
.panel .cols .option{line-height:1.05}
.panel .rail .start{display:flex;flex-direction:column;justify-content:center}
.panel .start span{font-size:3cqw}

.panel .home .dots{align-self:center}
`;
