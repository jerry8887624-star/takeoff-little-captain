export function createUI(root) {
  root.innerHTML = `
    <canvas id="view"></canvas>
    <div id="damage"></div>
    <div id="hud" hidden>
      <div class="top">
        <div class="cluster">
          <div class="kicker" id="hud-kicker">晴空航空</div>
          <div class="level" id="hud-level">晨間離場</div>
          <div class="meta" id="hud-meta">QK128 · 機位 B1 → 跑道 36</div>
          <div class="cp" id="hud-cp">檢查點 0/6</div>
        </div>
        <div class="timer-wrap">
          <div class="timer" id="hud-time">1:00.0</div>
          <div class="timer-label">剩餘時間</div>
        </div>
        <div class="cluster right">
          <div class="score" id="hud-score">0</div>
          <div class="timer-label">分數</div>
          <div class="strikes" id="hud-strikes" aria-label="受損"></div>
          <button type="button" class="ghost" id="btn-pause">暫停</button>
        </div>
      </div>
      <canvas id="map" width="256" height="256" aria-hidden="true"></canvas>
      <div class="readout speed">
        <b id="hud-speed">0</b>
        <span>公里／時</span>
      </div>
      <div class="readout throttle-read">
        <b id="hud-throttle">0</b>
        <span>油門 %</span>
      </div>
      <div class="hint" id="hud-hint">
        <i id="hud-guide" class="chev"></i>
        <span id="hud-hint-text">跟著黃線，依序通過檢查點</span>
      </div>
    </div>
    <div id="callout" hidden>
      <div id="callout-num">3</div>
      <div id="callout-text"></div>
    </div>
    <div id="touch">
      <div class="stick" id="stick">
        <div class="stick-knob" id="stick-knob"></div>
        <span>轉向</span>
      </div>
      <div class="right-controls">
        <div class="throttle" id="throttle-track">
          <div class="throttle-fill" id="throttle-fill"></div>
          <div class="throttle-knob" id="throttle-knob"></div>
        </div>
        <span class="touch-label">油門</span>
        <button type="button" class="brake" id="brake">煞車</button>
      </div>
    </div>
    <div id="overlay">
      <section class="card" data-screen="loading">
        <p class="kicker">晴空航空 · 地面組</p>
        <h1>起飛吧！小機長</h1>
        <p class="deck" id="load-label">正在整備機坪…</p>
        <div class="bar"><div class="bar-fill" id="load-fill"></div></div>
      </section>
      <section class="card" data-screen="error" hidden>
        <p class="kicker">無法起飛</p>
        <h1>模型沒載入</h1>
        <p class="deck" id="error-text">請重新整理頁面。</p>
      </section>
      <section class="card" data-screen="title" hidden>
        <p class="kicker">晴空航空 · 地面組</p>
        <h1>起飛吧！小機長</h1>
        <p class="deck">你是今天的小機長。從機位把飛機滑到跑道，對準中線，準時起飛。</p>
        <div class="actions">
          <button type="button" class="btn" id="btn-start">開始飛行</button>
          <button type="button" class="btn secondary" id="btn-help">怎麼玩</button>
          <button type="button" class="btn secondary" id="btn-mute">音效：開</button>
        </div>
        <p class="fine">場景模型：Polyfork 機場套件 · CC BY 4.0</p>
      </section>
      <section class="card" data-screen="help" hidden>
        <p class="kicker">操作說明</p>
        <h2>怎麼飛</h2>
        <ul class="help">
          <li>桌機：A / D 或 ← → 轉彎，W 或 ↑ 加油門，S 或 ↓ 收油門，空白鍵煞車。M 切換音效，Esc 暫停。</li>
          <li>手機：左側轉向盤，右側油門拉桿，紅色按鈕是煞車。油門會停在你放開的位置。</li>
          <li>跟著黃色檢查點走。離開鋪面只會變慢，不受損。燈、錐子這類小東西也不算撞擊。</li>
          <li>倒數結束就開始計時，不用等你推油門。進跑道後對準中線，油門推滿直到離地。</li>
          <li>只有飛機、車輛和建築會受損，一次撞擊後約 1.5 秒不會再扣。三次受損，或時間到，本關失敗。</li>
          <li>通過檢查點就先記在本關分數，撞機不扣分。成功起飛才把時間、準確度和無傷獎勵加進總分。失敗或重試，本關分數不保留。</li>
        </ul>
        <div class="actions">
          <button type="button" class="btn" id="btn-help-back">返回</button>
        </div>
      </section>
      <section class="card" data-screen="pause" hidden>
        <p class="kicker">暫停</p>
        <h2 id="pause-title">航班暫停</h2>
        <div class="actions">
          <button type="button" class="btn" id="btn-resume">繼續飛行</button>
          <button type="button" class="btn secondary" id="btn-pause-help">怎麼玩</button>
          <button type="button" class="btn secondary" id="btn-pause-retry">重試本關</button>
          <button type="button" class="btn secondary" id="btn-pause-title">回到標題</button>
        </div>
      </section>
      <section class="card" data-screen="clear" hidden>
        <p class="kicker" id="clear-kicker">準時起飛</p>
        <h2 id="clear-title">晨間離場</h2>
        <ul class="stats" id="clear-stats"></ul>
        <div class="actions">
          <button type="button" class="btn" id="btn-next">下一關</button>
        </div>
      </section>
      <section class="card" data-screen="win" hidden>
        <p class="kicker">晴空航空</p>
        <h1>三班都準時離場</h1>
        <p class="deck">今天的小機長，就是你。</p>
        <p class="big-score" id="win-score">0</p>
        <div class="actions">
          <button type="button" class="btn" id="btn-win-again">再飛一次</button>
          <button type="button" class="btn secondary" id="btn-win-title">回到標題</button>
        </div>
      </section>
      <section class="card" data-screen="fail" hidden>
        <p class="kicker">航班取消</p>
        <h2 id="fail-reason">時間到</h2>
        <ul class="stats" id="fail-stats"></ul>
        <div class="actions">
          <button type="button" class="btn" id="btn-retry">重試本關</button>
          <button type="button" class="btn secondary" id="btn-fail-title">回到標題</button>
        </div>
      </section>
    </div>
  `;

  const q = (id) => root.querySelector(id);
  const screens = [...root.querySelectorAll('[data-screen]')];
  const strikes = q('#hud-strikes');
  for (let i = 0; i < 3; i += 1) {
    const pip = document.createElement('i');
    strikes.appendChild(pip);
  }

  const canvas = q('#view');
  const map = q('#map');

  function show(name) {
    for (const screen of screens) screen.hidden = screen.dataset.screen !== name;
    q('#overlay').hidden = name == null;
  }

  function setMuteLabel(muted) {
    q('#btn-mute').textContent = muted ? '音效：關' : '音效：開';
  }

  return {
    canvas,
    map,
    mapCtx: map.getContext('2d'),
    stick: q('#stick'),
    stickKnob: q('#stick-knob'),
    track: q('#throttle-track'),
    throttleKnob: q('#throttle-knob'),
    throttleFill: q('#throttle-fill'),
    brake: q('#brake'),
    show,
    setMuteLabel,
    setProgress(ratio) {
      const pct = Math.round(ratio * 100);
      q('#load-fill').style.width = `${pct}%`;
      q('#load-label').textContent = `正在整備機坪… ${pct}%`;
    },
    setError(message) {
      q('#error-text').textContent = message;
      show('error');
    },
    setHudVisible(on) {
      q('#hud').hidden = !on;
    },
    setCallout(num, text) {
      const el = q('#callout');
      if (num == null) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      q('#callout-num').textContent = num;
      q('#callout-text').textContent = text || '';
    },
    setFlight(info) {
      q('#hud-level').textContent = info.level;
      q('#hud-meta').textContent = `${info.flight} · 機位 B1 → 跑道 36`;
      q('#hud-time').textContent = info.time;
      q('#hud-time').classList.toggle('danger', info.urgent);
      q('#hud-score').textContent = String(info.score);
      q('#hud-speed').textContent = String(info.speed);
      q('#hud-throttle').textContent = String(info.throttle);
      q('#throttle-fill').style.height = `${info.throttle}%`;
      q('#hud-cp').textContent = info.checkpoint;
      q('#hud-hint-text').textContent = info.hint;
      q('#hud-guide').style.transform = `rotate(${info.guide}rad)`;
      q('#hud-guide').style.opacity = info.guideHidden ? '0' : '1';
      [...strikes.children].forEach((pip, i) => pip.classList.toggle('used', i < info.strikes));
    },
    setDamage(on) {
      q('#damage').classList.toggle('on', on);
    },
    fillClear({ title, rows, last }) {
      q('#clear-title').textContent = title;
      q('#clear-stats').innerHTML = rows.map((r) => `<li><span>${r[0]}</span><b>${r[1]}</b></li>`).join('');
      q('#btn-next').textContent = last ? '查看總成績' : '下一關';
    },
    fillWin(score) {
      q('#win-score').textContent = `總分 ${score}`;
    },
    fillFail(reason, rows) {
      q('#fail-reason').textContent = reason;
      q('#fail-stats').innerHTML = rows.map((r) => `<li><span>${r[0]}</span><b>${r[1]}</b></li>`).join('');
    },
    on(id, fn) {
      q(id).addEventListener('click', fn);
    },
  };
}

export function formatTime(seconds) {
  const t = Math.max(0, seconds);
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const f = Math.floor((t % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${f}`;
}

export function wantsTouch() {
  const query = new URLSearchParams(location.search).has('touch');
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const narrow = window.innerWidth < 980 || window.innerHeight < 560;
  return query || coarse || narrow;
}
