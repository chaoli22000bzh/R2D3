export const style = `*{box-sizing:border-box;min-width:0}:host{margin:0;height:auto;display:flex;flex-direction:column;--bg:#f4f6fa;--card:#fff;--line:#d6dfe8;--fg:#192533;--dim:#536273;--blue:#065fae;--pale:#e2effd;--ok:#087052;--err:#ad3131;--shadow:#001a4355;color:var(--fg);background:var(--bg);font:14px "Segoe UI",Arial,sans-serif}
:host([data-dark]){color-scheme:dark;--bg:#1a222e;--card:#252f3d;--line:#435264;--fg:#f0f4fc;--dim:#c0ccda;--blue:#8dcaff;--pale:#234566;--ok:#82e2bb;--err:#ffa9a9}
button,select,input{font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:5px;padding:7px 12px;max-width:100%}button,select{cursor:pointer}button:enabled:hover{background:var(--pale);color:var(--blue)}button:disabled,input:disabled{opacity:.64;cursor:default}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--blue);outline-offset:1px}.primary,.primary:enabled:hover{background:#0868b5;color:white;border-color:#0960aa}.primary:enabled:hover{filter:brightness(.92)}.plain{border:0;background:transparent}.grow{flex:1}.flex,header,footer,.review,.task,.remote{display:flex;align-items:center;gap:8px}.wrap,footer{flex-wrap:wrap}
h1{font-size:24px;font-weight:600;letter-spacing:-.4px;margin:0 0 17px}h2{font-size:16px;margin:18px 0 10px}p{line-height:1.55}.sub,small{font-size:13px;color:var(--dim);line-height:1.45}small{display:block}.good{color:var(--ok)}.bad{color:var(--err)}.pane{max-width:920px;margin:auto;padding:16px 3% 30px}.item{display:flex;text-align:left;align-items:center;gap:16px;width:100%;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:16px;min-height:65px;margin:4px 0}.item svg{flex:none}.line{display:grid;grid-template-columns:39% 1fr;align-items:center;gap:8px;margin:10px 0}.item b{font-weight:500}.identity{margin:28px 0;gap:22px}.tab{border-bottom:3px solid var(--blue);display:inline-block;padding:10px 0;font-size:13px}.path{font-size:clamp(18px,2vw,26px);color:var(--dim);font-weight:500}.path b{color:var(--fg)}.path button{padding:0}.classic{font-size:13px;max-width:670px;margin:auto;padding:14px}.tabs{gap:1px}.tabs button{border-radius:4px 4px 0 0}.tabs .sel{border-bottom:1px solid var(--card);box-shadow:inset 0 2px var(--blue)}.sheet{background:var(--card);border:1px solid var(--line);padding:15px;min-height:168px}.classic footer{justify-content:end;margin-top:12px;position:sticky;bottom:0;background:var(--bg);padding:6px 0}.classic footer button{min-width:80px}
dialog{background:var(--bg);border:1px solid var(--line);border-radius:11px;color:var(--fg);width:min(94vw,600px);padding:0;max-height:92dvh;box-shadow:0 12px 52px #0005}dialog::backdrop{background:#0b152963}dialog>article{padding:18px;overflow-wrap:anywhere}dialog footer{position:sticky;bottom:0;background:var(--card);padding:10px;justify-content:end}dialog h1{font-size:19px}.note{border-left:3px solid var(--blue);background:var(--card);padding:11px 14px;margin:12px 0;line-height:1.5}.record{border-bottom:1px solid var(--line);padding:9px 0;font-size:13px}.record small{font-size:12px}
.device{width:58px;flex:none}.notice{margin:12px 0}.link{color:var(--blue);text-align:left;background:none;border:0;padding:5px 0}.pane{max-width:900px}.pane p{font-size:15px}.item .grow{overflow-wrap:anywhere}.tabs{gap:20px;margin-top:12px}.tabs button{background:none;border:none;padding:10px 0;border-radius:0;font-size:13px}.tabs .active{border-bottom:3px solid var(--blue)}.stepper{height:3px;background:var(--blue);animation:search 1.1s ease-in-out infinite;width:35%;border-radius:8px}@keyframes search{0%{transform:translateX(0)}100%{transform:translateX(180%)}}

.mast{background:linear-gradient(#2c5589,#092357 24%,#053680 80%,#0154a5);color:white;flex:none;box-shadow:inset 0 1px 5px #7cb2ee;position:relative}
.brand{font:bold 20px Arial;letter-spacing:-.7px;text-shadow:0 2px 3px #001c35;transform:scaleX(1.19);transform-origin:left;margin:6px 45px 8px 43px}
.mast select{padding:2px 12px 2px 3px;color:#141414;background:#fafafa;font:12px Arial;width:169px;border-radius:0;color-scheme:light}
.mast button{border:1px solid #639dd8;background:#06317566;color:white;padding:1px 5px;font:11px Arial;border-radius:3px}
.mast .close{position:absolute;right:4px;top:6px;font-size:15px;line-height:16px;padding:0 2px}
.ribbon{display:flex;align-items:center;height:35px;padding:0 12px;margin-top:3px}
.ribbon span{width:59px;text-align:center;border-right:1px solid #6c99c5;color:#d9ebff}.ribbon span:first-child{background:linear-gradient(#37a4e7,#98dafe);border-radius:4px 4px 0 0;border:1px solid #99dcff;height:35px;display:grid;place-items:center;color:white}
.ribbon svg{filter:drop-shadow(1px 2px 1px #143969)}.ribbon button{margin-left:auto;width:120px}.ribbon button:last-child{margin-left:6px;width:18px}
.ccbody{display:grid;grid-template-columns:154px 1fr;grid-template-rows:35px 1fr;flex:1;background:linear-gradient(#b1dbf2,#e3f2f8 14%,#fff 92%);border-radius:0 0 15px 15px;margin:0 3px;box-shadow:0 3px 6px #0007;z-index:1}
.ccbody h2{color:#05203c;font:bold 17px Arial;grid-column:1/-1;margin:0;display:flex;align-items:center;gap:6px;background:linear-gradient(#a9d8fa,#eefaff,#d3eaf7)}
.ccbody h2:before{content:'';width:28px;height:7px;border-radius:0 5px 5px 0;background:linear-gradient(#cd773b,#ffb26a,#b45115)}
.ccbody aside{padding:18px 10px}.ccbody aside b{display:block;font:14px Arial;border-bottom:1px solid #cedce4;padding-left:4px}.ccbody section{padding:6px 16px 26px 0}.ccbody p{font-size:11px;line-height:1.24;margin:0 0 20px}
.tiles{display:flex;justify-content:space-evenly;gap:4px}.tiles button{background:none;color:inherit;font:bold 12px Arial;border:0;padding:2px 4px;opacity:1}.tiles button:hover{background:#a2daff55;color:inherit}.tiles button:focus-visible{outline:2px dotted #58a}
.tiles i{display:grid;place-items:center;background:linear-gradient(#3182aa,#91d7e9 30%,#57acc6 51%,#2884b5 76%,#50a1c8);width:74px;height:80px;color:white;font:44px Georgia;margin:auto auto 9px;border:2px ridge #c8effc;box-shadow:inset 0 0 6px #c5f7ff,3px 4px 7px #135a825e;text-shadow:2px 2px 3px #184661}
.tiles svg{filter:drop-shadow(2px 2px 2px #28517b);stroke-width:1.1}.tiles button:enabled:hover i{filter:brightness(1.15)}
.foot{background:linear-gradient(#718079,#969f98,#6a7678);color:white;height:44px;margin-top:-17px;padding:18px 20px 0 26px;display:flex;align-items:center;justify-content:space-between;font-size:11px}.foot b{font:bold 23px Arial;letter-spacing:-2px}
:host([data-dark]) .ccbody{color:#edf6ff;background:linear-gradient(#2e4a5c,#192630)}:host([data-dark]) .ccbody h2{background:linear-gradient(#355978,#213c57);color:#eaf6ff}:host([data-dark]) .foot{background:#30424c}
#modal.ccform{background:#efefef;color:#111;font:12px "Segoe UI",Arial;width:min(97vw,574px);border-radius:7px}:host([data-dark]) #modal.ccform{background:#292c30;color:#eee}
.ccform article{padding:0 14px 5px}.ccform h1{font:12px "Segoe UI",Arial;margin:0 -14px 4px;background:var(--bg);padding:7px}.ccform h1 button{float:right;background:none;border:0;font:15px Arial;padding:0}
.ccform input,.ccform select,.ccform button{height:22px;border-radius:2px;padding:1px 4px;border:1px solid #bbb;font-size:12px}
.ccform select,.ccform input[type=text]{width:100%;margin-top:3px}.ccform input[type=checkbox],.ccform input[type=radio]{height:14px;width:14px;margin:0 3px 0 0;vertical-align:middle;accent-color:#0869b2}
.ccform label{display:block;margin-bottom:8px}.ccform .flex label{margin:0}.ccform input[type=range]{padding:0;margin:0;accent-color:#0078d7;width:100%}.ccform .fields{display:grid;grid-template-columns:59% 1fr;gap:12px;padding:0 4px}.ccform hr{border:0;border-bottom:1px solid #aaa;margin:6px 0}.ccform button{border-radius:4px}.ccform footer{background:none;justify-content:space-between;padding:5px 12px 9px;gap:6px}.ccform footer button{flex:1;padding:1px;height:24px}.ccform footer button:nth-child(2){flex:1.85}.ccform footer button:nth-child(3){height:30px;flex:1.1}
.ccform output{display:block;min-width:30px;background:var(--card);padding:3px;text-align:center}
.tones{width:150px;height:13px;border:1px solid #bbb;background:linear-gradient(90deg,black,white);margin-top:3px}.tones.stripes{background:repeating-linear-gradient(90deg,#222 0 4px,#eee 4px 7px)}
.pagebox{background:#41464c;text-align:center;padding:10px;overflow:auto}.pagebox svg{height:min(57vh,610px);max-width:100%;background:white;display:block;margin:auto}.pagebox svg.zoom{height:auto;max-width:none;width:145%}
.machine{display:grid;grid-template-columns:1fr 1fr;gap:14px}.machine .item{display:block}.machine .pagebox{height:160px}.machine svg{height:140px}.machine button{margin-top:9px}
progress{width:100%}.ccform button:disabled{opacity:.68}
@container (max-width:680px){.brand{margin-left:15px}.ccbody{grid-template-columns:122px 1fr}.tiles i{width:65px;height:70px}}
@container (max-width:540px){.brand{font-size:17px;margin:9px 40px 4px 12px}.mast>.flex{flex-wrap:wrap;gap:4px}.mast>.flex label{margin:1px 8px}.mast select{width:162px}.ribbon{padding:0 5px}.ribbon span{width:13%}.ribbon button{width:auto}.ccbody{display:block}.ccbody h2{height:31px}.ccbody aside{display:none}.ccbody section{padding:12px}.ccbody p{margin-bottom:10px}.tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px}.tiles i{width:62px;height:63px;margin-bottom:5px}.tiles svg{width:45px}.ccform .fields,.machine{grid-template-columns:1fr;gap:2px}.ccform footer button{min-width:70px}.ccform footer button:nth-child(2){min-width:130px}.ccform footer{justify-content:start}.ccform .identityOpt{margin-top:8px!important}.line{grid-template-columns:1fr}.task button{padding:6px}.item{padding:9px;gap:8px}.remote{height:26px}}

/* Les couleurs du dialogue et des contrôles natifs sont définies ensemble. */
:host([data-dark]) #modal{color-scheme:dark;--bg:#202832;--fg:#f4f7fc;--card:#303b48;--line:#8c9aad;--pale:#374e66;--blue:#b7dcff;background-color:#202832;color:#f4f7fc}
:host([data-dark]) #modal.ccform{background:#292c30;color:#f4f7fc;border-color:#94a3b4}
:host([data-dark]) #modal h1,:host([data-dark]) #modal h1 button{background:#192331;color:#f4f7fc}
:host([data-dark]) #modal :is(input[type=text],input:not([type]),select,select option,output){
 color-scheme:dark;background:#1a222d;color:#f4f7fc;border-color:#98a6b6;opacity:1
}
:host([data-dark]) #modal button:not(.primary){background-color:#354252;color:#f5f8fc;border-color:#92a4b8}
:host([data-dark]) #modal button.primary{background:#0966ab;color:#fff}
:host([data-dark]) #modal button:enabled:hover{background:#435d79;color:#fff}
:host([data-dark]) #modal button:disabled{background:#303641;color:#c3ccd7;opacity:1}
:host([data-dark]) #modal button[aria-label=Parcourir] svg{stroke:#ffdc75}
:host([data-dark]) #modal :is(input[type=checkbox],input[type=radio],input[type=range]){color-scheme:dark;accent-color:#66bfff}
:host([data-dark]) #modal :focus-visible{outline:2px solid #8fcfff;outline-offset:1px}
:host([data-dark]) #modal select option:checked{background:#075ca5;color:white}
:host([data-dark]) #modal input[type=text]:read-only{color:#f4f7fc;background-color:#1a222d}

:host{container-type:inline-size;display:block}
main{width:100%;margin:auto;min-height:345px;background:#0b2852;color:#111;font:12px Arial,sans-serif;display:flex;flex-direction:column;overflow:auto}
main select{max-width:45cqw}
main .foot{flex-shrink:0}
main .foot button{background:transparent;color:white;border:0;text-decoration:underline}
dialog{margin:auto}
@container(max-width:550px){.brand{font-size:15px;margin:6px 12px}.mast label{display:flex;flex-wrap:wrap}}
`;
