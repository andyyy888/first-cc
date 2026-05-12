const http = require("http");
const { exec } = require("child_process");

const PORT = process.env.PORT || 18789;

// State constants
const S = { IDLE: "idle", WORK: "work", SHORT_BREAK: "short_break", LONG_BREAK: "long_break" };

const HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>🍅 番茄时钟</title>
<style>
*{margin:0;padding:0;box-sizing:border-box;user-select:none}
body{font-family:'Segoe UI',system-ui,sans-serif;background:linear-gradient(135deg,#1a1a2e 0,#16213e 50%,#0f3460 100%);min-height:100vh;display:flex;justify-content:center;align-items:center;color:#fff}
.container{background:rgba(34,34,68,.85);backdrop-filter:blur(20px);border-radius:24px;padding:40px;width:380px;box-shadow:0 20px 60px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.06)}
h1{text-align:center;font-size:24px;font-weight:700;margin-bottom:24px;letter-spacing:1px}
.phase{text-align:center;font-size:14px;color:#8888aa;margin-bottom:4px;min-height:24px}
.timer{text-align:center;font-size:80px;font-weight:700;font-variant-numeric:tabular-nums;margin:12px 0 4px;letter-spacing:2px;transition:.3s}
.sub-status{text-align:center;font-size:14px;color:#8888aa;margin-bottom:20px;min-height:24px}
.progress-wrap{background:rgba(255,255,255,.08);border-radius:8px;height:6px;margin:0 0 24px;overflow:hidden}
.progress-bar{height:100%;background:#e94560;border-radius:8px;width:0%}
.controls{display:flex;gap:10px;justify-content:center;margin-bottom:20px}
.btn{padding:10px 28px;border:none;border-radius:12px;font-size:14px;font-weight:600;cursor:pointer;transition:all .15s;color:#fff;background:rgba(255,255,255,.08)}
.btn:hover{transform:translateY(-1px);background:rgba(255,255,255,.14)}
.btn:active{transform:scale(.97)}
.btn-primary{background:#e94560}.btn-primary:hover{background:#d63851}
.btn-primary.running{background:#f0b429}.btn-primary.running:hover{background:#d9a221}
.btn-icon{min-width:72px}
.stats{text-align:center;font-size:13px;color:#8888aa;margin-bottom:16px}
.settings-link{display:block;text-align:center;color:#6666aa;font-size:12px;cursor:pointer;text-decoration:none;padding:4px}
.settings-link:hover{color:#8888cc}
.settings-panel{display:none;margin-top:16px;padding:20px;background:rgba(255,255,255,.04);border-radius:16px}
.settings-panel.open{display:block}
.setting-row{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
.setting-row label{font-size:13px;color:#aaaacc}
.setting-row input[type=number]{width:56px;padding:6px 8px;border:none;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;font-size:13px;text-align:center}
.setting-row input[type=number]:focus{outline:2px solid #e94560}
.setting-row input[type=checkbox]{width:18px;height:18px;accent-color:#e94560;cursor:pointer}
.settings-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}
.phase-break .timer{color:#4fc3f7}.phase-break .progress-bar{background:#4fc3f7}.phase-break .btn-primary{background:#4fc3f7}.phase-break .btn-primary:hover{background:#39b0e4}
@media(prefers-color-scheme:light){body{background:linear-gradient(135deg,#f0f2f5 0,#e8ecf1 50%,#dde3eb 100%)}.container{background:rgba(255,255,255,.85);border-color:rgba(0,0,0,.06);box-shadow:0 8px 32px rgba(0,0,0,.1)}h1,.timer{color:#1a1a2e}.phase,.sub-status,.stats{color:#888}.settings-link{color:#9999bb}.btn{background:rgba(0,0,0,.06);color:#333}.btn:hover{background:rgba(0,0,0,.1)}.btn-primary{color:#fff}.setting-row label{color:#666}.setting-row input[type=number]{background:rgba(0,0,0,.06);color:#333}}
</style>
</head>
<body>
<div class="container" id="app">
  <h1><span>🍅</span>番茄时钟</h1>
  <div class="phase" id="phase"></div>
  <div class="timer" id="timer">25:00</div>
  <div class="sub-status" id="subStatus"></div>
  <div class="progress-wrap"><div class="progress-bar" id="progressBar"></div></div>
  <div class="controls">
    <button class="btn btn-primary btn-icon" id="mainBtn" onclick="toggle()">▶ 开始</button>
    <button class="btn btn-icon" onclick="reset()">↻ 重置</button>
    <button class="btn" onclick="skip()">⏭ 跳过</button>
  </div>
  <div class="stats" id="stats">今日已完成: 0 个番茄</div>
  <a class="settings-link" onclick="toggleSettings()">⚙ 设置</a>
  <div class="settings-panel" id="settingsPanel">
    <div class="setting-row"><label>工作时长 (分)</label><input type="number" id="sWork" min="1" max="120" value="25"></div>
    <div class="setting-row"><label>短休息 (分)</label><input type="number" id="sShort" min="1" max="60" value="5"></div>
    <div class="setting-row"><label>长休息 (分)</label><input type="number" id="sLong" min="1" max="120" value="15"></div>
    <div class="setting-row"><label>几次休息后长休</label><input type="number" id="sInterval" min="1" max="20" value="4"></div>
    <div class="setting-row"><label>声音提醒</label><input type="checkbox" id="sSound" checked></div>
    <div class="setting-row"><label>通知提醒</label><input type="checkbox" id="sNotify" checked></div>
    <div class="settings-actions">
      <button class="btn btn-primary" onclick="saveSettings()">保存</button>
      <button class="btn" onclick="toggleSettings()">取消</button>
    </div>
  </div>
</div>
<script>
const S={IDLE:"idle",WORK:"work",SHORT_BREAK:"short_break",LONG_BREAK:"long_break"};
const DEFAULTS={workDuration:25,shortBreak:5,longBreak:15,longBreakInterval:4,soundEnabled:true,notifyEnabled:true};
const $=id=>document.getElementById(id);
const phaseLabels={[S.IDLE]:"准备开始",[S.WORK]:"🍅 工作时间",[S.SHORT_BREAK]:"☕ 短休息",[S.LONG_BREAK]:"☕ 长休息"};
const subStatuses={[S.IDLE]:"点击「开始」专注工作",[S.WORK]:"保持专注！",[S.SHORT_BREAK]:"短暂休息，准备下一轮",[S.LONG_BREAK]:"休息一下吧，你做得很好！"};

let settings={...DEFAULTS};
let state=S.IDLE,timeLeft=1500,completed=0;
let endTime=0,timerId=null;
let audioCtx=null;

function loadSettings(){
  try{const d=localStorage.getItem("pomodoro_settings");if(d)Object.assign(settings,JSON.parse(d))}catch(e){}
  applySettingsToUI()
}
function saveSettings(){
  Object.assign(settings,{
    workDuration:+$("sWork").value||25,shortBreak:+$("sShort").value||5,
    longBreak:+$("sLong").value||15,longBreakInterval:+$("sInterval").value||4,
    soundEnabled:$("sSound").checked,notifyEnabled:$("sNotify").checked,
  });
  localStorage.setItem("pomodoro_settings",JSON.stringify(settings));
  reset();toggleSettings()
}
function applySettingsToUI(){
  $("sWork").value=settings.workDuration;$("sShort").value=settings.shortBreak;
  $("sLong").value=settings.longBreak;$("sInterval").value=settings.longBreakInterval;
  $("sSound").checked=settings.soundEnabled;$("sNotify").checked=settings.notifyEnabled
}
function toggleSettings(){$("settingsPanel").classList.toggle("open");applySettingsToUI()}

function getDuration(s){
  if(s===S.WORK)return settings.workDuration*60;
  if(s===S.SHORT_BREAK)return settings.shortBreak*60;
  if(s===S.LONG_BREAK)return settings.longBreak*60;
  return settings.workDuration*60
}

function updateDisplay(){
  const remaining=Math.max(0,Math.round((endTime-Date.now())/1000));
  const total=getDuration(state);
  const m=Math.floor(remaining/60),s=remaining%60;
  $("timer").textContent=String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");
  $("progressBar").style.width=(total>0?((total-remaining)/total*100):0)+"%";
  return remaining
}

function setMainBtn(label,isRunning){
  $("mainBtn").textContent=label;
  $("mainBtn").classList.toggle("running",isRunning)
}

function setPhase(s){
  state=s;
  $("phase").textContent=phaseLabels[s]||"";
  $("subStatus").textContent=subStatuses[s]||"";
  $("app").className="container"+(s===S.WORK?"":" phase-break");
  $("stats").textContent=`今日已完成: ${completed} 个番茄`;
  endTime=Date.now()+getDuration(s)*1000;
  timeLeft=getDuration(s);
  updateDisplay()
}

function tick(){
  const remaining=updateDisplay();
  if(remaining<=0){stopTimer();onComplete()}
}

function startTimer(){timerId=setInterval(tick,200)}
function stopTimer(){clearInterval(timerId);timerId=null}

function start(){
  if(state===S.IDLE){setPhase(S.WORK)}
  endTime=Date.now()+getDuration(state)*1000;
  setMainBtn("⏸ 暂停",true);
  stopTimer();startTimer()
}
function pause(){
  timeLeft=Math.max(0,Math.round((endTime-Date.now())/1000));
  setMainBtn("▶ 继续",false);
  stopTimer()
}
function toggle(){timerId?pause():start()}

function onBeep(){
  if(!audioCtx||!settings.soundEnabled)return;
  try{
    if(audioCtx.state==="suspended")audioCtx.resume();
    for(let i=0;i<3;i++){
      const o=audioCtx.createOscillator(),g=audioCtx.createGain();
      o.connect(g);g.connect(audioCtx.destination);
      o.frequency.value=800;o.type="sine";
      g.gain.setValueAtTime(.3,audioCtx.currentTime+i*.5);
      g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+i*.5+.3);
      o.start(audioCtx.currentTime+i*.5);o.stop(audioCtx.currentTime+i*.5+.3)
    }
  }catch(e){}
}
function notify(msg){
  if(settings.notifyEnabled&&"Notification"in window&&Notification.permission==="granted"){
    new Notification("🍅 番茄时钟",{body:msg})
  }
}

function onComplete(){
  onBeep();
  if(state===S.WORK){
    completed++;
    $("stats").textContent=`今日已完成: ${completed} 个番茄`;
    if(completed%settings.longBreakInterval===0){
      state=S.LONG_BREAK;notify("长休息时间到！休息一下吧 ☕")
    }else{
      state=S.SHORT_BREAK;notify("休息时间到！放松一下 ☕")
    }
  }else{
    state=S.IDLE;notify("休息结束，开始新的番茄吧！")
  }
  setMainBtn("▶ 开始",false);
  setPhase(state);
  $("progressBar").style.width="0%"
}

function reset(){
  stopTimer();state=S.IDLE;
  setMainBtn("▶ 开始",false);
  setPhase(S.IDLE)
}
function skip(){
  if(state===S.IDLE)return;
  if(!confirm("确定要跳过当前阶段吗？"))return;
  stopTimer();onComplete()
}

document.addEventListener("keydown",e=>{
  if(e.target.tagName==="INPUT")return;
  if(e.code==="Space"){e.preventDefault();toggle()}
  if(e.code==="KeyR"&&!timerId)reset()
});
document.addEventListener("click",()=>{
  if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();
  if(audioCtx.state==="suspended")audioCtx.resume()
},{once:true});

// Defer notification permission to first interaction
function requestNotifyPerm(){if("Notification"in window&&Notification.permission==="default")Notification.requestPermission()}
document.addEventListener("click",requestNotifyPerm,{once:true});
document.addEventListener("keydown",requestNotifyPerm,{once:true});

loadSettings();setPhase(S.IDLE);
</script>
</body>
</html>`;

// ── HTTP Server ──
const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(HTML);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`❌ 端口 ${PORT} 已被占用，请关闭其他实例或设置 PORT 环境变量`);
  } else {
    console.error("❌ 服务器启动失败:", err.message);
  }
  process.exit(1);
});

server.listen(PORT, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${PORT}`;
  console.log(`🍅 番茄时钟已启动: ${url}`);
  if (process.argv.includes("--no-browser")) return;
  const p = process.platform;
  const cmd = p === "win32" ? `start "" "${url}"` : p === "darwin" ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, { timeout: 5000 }).unref();
});

process.on("SIGINT", () => { server.close(); process.exit(0); });
process.on("SIGTERM", () => { server.close(); process.exit(0); });
