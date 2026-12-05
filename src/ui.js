const ICON = './icons/';

export function createUI(root) {
  root.innerHTML = `
    <canvas id="view"></canvas>
    <div id="damage"></div>
    <div id="hud" hidden>
      <div class="hud-top">
        <div class="hud-left">
          <button type="button" class="icon-btn" id="btn-pause" aria-label="暫停"><img class="icon" src="${ICON}pause.svg" alt=""></button>
          <div class="flight-cluster">
            <div class="flight-chip">
              <b id="hud-level">晨間離場</b>
              <span id="hud-meta">QK128 · 機位 B1 → 跑道 36</span>
              <div class="strikes" id="hud-strikes" aria-label="受損"></div>
            </div>
            <div class="cp-chip" id="hud-cp"><img src="${ICON}success-gate.svg" alt=""><span id="hud-cp-text">檢查點 0／6</span></div>
          </div>
        </div>
        <div id="hud-hint" class="clearance is-go" role="status">
          <img id="hud-guide-icon" src="${ICON}clearance-go.svg" alt="">
          <span id="hud-hint-text">跟著箭頭</span>
        </div>
        <div class="hud-right">
          <div class="timer-pill" aria-label="飛行時間"><small>時間</small><span id="hud-time">0:00.0</span></div>
          <div class="score-pill" aria-label="分數"><small>分數</small><span id="hud-score">0</span></div>
          <button type="button" class="icon-btn" id="hud-sound" aria-label="音效"><img class="icon" id="hud-sound-icon" src="${ICON}sound-on.svg" alt=""></button>
        </div>
      </div>
      <div class="hud-bottom">
        <div class="minimap">
          <canvas id="map" width="256" height="256" aria-hidden="true"></canvas>
          <span class="minimap-label">小地圖</span>
        </div>
        <div class="instruments">
          <div class="meter speed"><img src="${ICON}speed.svg" alt=""><div><span class="val" id="hud-speed">0</span><span class="unit">公里／時 速度</span></div></div>
          <div class="meter alt"><img src="${ICON}altitude.svg" alt=""><div><span class="val" id="hud-alt">0</span><span class="unit">公尺 高度</span></div></div>
          <div class="meter throttle-read"><img src="${ICON}throttle.svg" alt=""><div><span class="val" id="hud-throttle">0</span><span class="unit">％ 油門</span></div></div>
        </div>
      </div>
      <div id="hud-pointer" hidden>
        <svg viewBox="0 0 72 72" width="76" height="76" aria-hidden="true">
          <path d="M36 6 L54 40 H44 V64 H28 V40 H18 Z" fill="#cbc852" stroke="#9b855d" stroke-width="4" stroke-linejoin="round"/>
        </svg>
      </div>
      <div class="rotate-badge" id="hud-rotate" hidden>起飛！</div>
    </div>
    <div id="callout" hidden>
      <div id="callout-num">3</div>
      <div id="callout-text"></div>
    </div>
    <div id="toast" hidden>好棒！</div>
    <div id="touch">
      <div class="stick" id="stick">
        <div class="stick-knob" id="stick-knob"></div>
        <span>轉向</span>
      </div>
      <div class="right-controls">
        <span class="touch-label">油門</span>
        <div class="throttle" id="throttle-track">
          <div class="throttle-fill" id="throttle-fill"></div>
          <div class="throttle-knob" id="throttle-knob"></div>
        </div>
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
      <section class="card title-card" data-screen="title" hidden>
        <img class="banner" src="./art/title-banner.jpg" alt="" width="640" height="360">
        <p class="kicker">晴空航空 · 地面組</p>
        <h1>起飛吧！小機長</h1>
        <p class="deck"><span class="nb">你是小機長。</span><span class="nb">先慢慢滑，</span><span class="nb">再起飛，</span><span class="nb">然後飛過雲圈。</span></p>
        <div class="actions">
          <button type="button" class="cta" id="btn-start"><img class="icon" src="${ICON}play.svg" alt="">開始飛行</button>
          <button type="button" class="ghost-btn" id="btn-levels">選一關</button>
          <button type="button" class="ghost-btn" id="btn-hangar">飛機顏色</button>
          <button type="button" class="ghost-btn" id="btn-help">怎麼玩</button>
          <button type="button" class="ghost-btn" id="btn-mute"><img class="icon sm" id="mute-icon" src="${ICON}sound-on.svg" alt=""><span id="mute-text">音效：開</span></button>
        </div>
        <p class="fine" id="title-career">已收集 0 顆星</p>
        <p class="fine">場景模型：Polyfork 機場套件 · CC BY 4.0</p>
      </section>
      <section class="card" data-screen="help" hidden>
        <p class="kicker">操作說明</p>
        <h2>怎麼飛</h2>
        <ul class="help">
          <li>左邊轉彎，右邊加油。鬆開以後，會慢慢走直。</li>
          <li>鍵盤：A／D 或 ← → 轉彎，W 或 ↑ 加油，S 或 ↓ 收油，空白鍵停車。</li>
          <li>手機：左邊圓盤轉彎，右邊拉桿是油門，紅色按鈕停車。</li>
          <li>跟著大箭頭走。撿星星和氣球。飛起來以後，穿過金色圈圈。</li>
          <li>碰到東西只會輕輕彈開。沒有可怕的失敗。星星會記在這台裝置裡。</li>
          <li>飛完前面的關，就會打開後面的飛行關。星星夠了可以換飛機顏色和貼紙。</li>
        </ul>
        <div class="actions">
          <button type="button" class="cta" id="btn-help-back">返回</button>
        </div>
      </section>
      <section class="card" data-screen="levels" hidden>
        <p class="kicker">選一關</p>
        <h2>今天飛哪一班</h2>
        <div id="level-list"></div>
        <div class="actions">
          <button type="button" class="cta" id="btn-levels-back">返回</button>
        </div>
      </section>
      <section class="card" data-screen="hangar" hidden>
        <p class="kicker">我的飛機</p>
        <h2>顏色和貼紙</h2>
        <p class="deck" id="hangar-note">收集星星就能解鎖。</p>
        <div id="livery-list" class="swatches"></div>
        <p class="kicker hangar-label">貼紙</p>
        <div id="sticker-list" class="chips"></div>
        <div class="actions">
          <button type="button" class="cta" id="btn-hangar-back">好</button>
        </div>
      </section>
      <section class="card" data-screen="pause" hidden>
        <p class="kicker">暫停</p>
        <h2 id="pause-title">航班暫停</h2>
        <div class="actions col">
          <button type="button" class="cta" id="btn-resume"><img class="icon" src="${ICON}play.svg" alt="">繼續飛行</button>
          <button type="button" class="ghost-btn" id="btn-pause-help">怎麼玩</button>
          <button type="button" class="ghost-btn" id="btn-pause-retry"><img class="icon sm" src="${ICON}retry.svg" alt="">重試本關</button>
          <button type="button" class="ghost-btn" id="btn-pause-title">回到標題</button>
        </div>
      </section>
      <section class="card result" data-screen="clear" hidden>
        <p class="kicker" id="clear-kicker">飛完了</p>
        <h2 id="clear-title">晨間離場</h2>
        <div class="stars" id="clear-stars" aria-label="星等"></div>
        <p class="deck" id="clear-extra" hidden></p>
        <ul class="stats" id="clear-stats"></ul>
        <div class="actions">
          <button type="button" class="cta" id="btn-next">下一關</button>
        </div>
      </section>
      <section class="card result" data-screen="win" hidden>
        <p class="kicker">晴空航空</p>
        <h1 id="win-title">三班都準時離場</h1>
        <p class="deck" id="win-deck">今天的小機長，就是你。</p>
        <div class="stars big" id="win-stars" aria-label="星等"></div>
        <p class="big-score" id="win-score">0</p>
        <div class="actions">
          <button type="button" class="cta" id="btn-win-again"><img class="icon" src="${ICON}retry.svg" alt="">再飛一次</button>
          <button type="button" class="ghost-btn" id="btn-win-title">回到標題</button>
        </div>
      </section>
      <section class="card result fail" data-screen="fail" hidden>
        <p class="kicker">沒關係</p>
        <h2 id="fail-reason">再來一次就好</h2>
        <ul class="stats" id="fail-stats"></ul>
        <div class="actions">
          <button type="button" class="cta" id="btn-retry"><img class="icon" src="${ICON}retry.svg" alt="">重試本關</button>
          <button type="button" class="ghost-btn" id="btn-fail-title">回到標題</button>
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
  let lastClear = null;
  let toastTimer = 0;
  let onLevelPick = () => {};
  let onLiveryPick = () => {};
  let onStickerPick = () => {};

  q('#level-list').addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-level]');
    if (!btn || btn.disabled) return;
    onLevelPick(Number(btn.dataset.level));
  });
  q('#livery-list').addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-livery]');
    if (!btn || btn.disabled) return;
    onLiveryPick(btn.dataset.livery);
  });
  q('#sticker-list').addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-sticker]');
    if (!btn || btn.disabled) return;
    onStickerPick(btn.dataset.sticker);
  });

  function show(name) {
    for (const screen of screens) screen.hidden = screen.dataset.screen !== name;
    q('#overlay').hidden = name == null;
  }

  function setMuteLabel(muted) {
    q('#mute-text').textContent = muted ? '音效：關' : '音效：開';
    q('#mute-icon').src = `${ICON}${muted ? 'sound-off' : 'sound-on'}.svg`;
    q('#hud-sound-icon').src = `${ICON}${muted ? 'sound-off' : 'sound-on'}.svg`;
  }

  const starsHtml = (n, total = 3) => Array.from({ length: total }, (_, i) => (
    `<img src="${ICON}${i < n ? 'star' : 'star-empty'}.svg" alt="${i < n ? '實心星' : '空心星'}">`
  )).join('');

  const rowsHtml = (rows) => rows.map((r) => `<li><span>${r[0]}</span><b>${r[1]}</b></li>`).join('');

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
      q('#hud-meta').textContent = info.meta || info.flight || '';
      q('#hud-time').textContent = info.time;
      q('#hud-time').parentElement.classList.toggle('danger', !!info.urgent);
      q('#hud-score').textContent = String(info.score);
      q('#hud-speed').textContent = String(info.speed);
      q('#hud-alt').textContent = String(info.alt);
      q('#hud-throttle').textContent = String(info.throttle);
      q('#throttle-fill').style.height = `${info.throttle}%`;
      q('#hud-cp-text').textContent = info.checkpoint;
      q('#hud-hint-text').textContent = info.hint;
      const hint = q('#hud-hint');
      hint.classList.toggle('is-hold', !!info.hold);
      hint.classList.toggle('is-go', !info.hold);
      const icon = info.hold ? 'clearance-hold' : 'clearance-go';
      const icoEl = q('#hud-guide-icon');
      if (icoEl.dataset.icon !== icon) {
        icoEl.dataset.icon = icon;
        icoEl.src = `${ICON}${icon}.svg`;
      }
      q('#hud-rotate').hidden = !info.rotate;
      q('#hud-hint').hidden = !!info.hideHint;
      const pointer = q('#hud-pointer');
      const hidePointer = !!info.guideHidden || !Number.isFinite(info.guide);
      pointer.hidden = hidePointer;
      if (!hidePointer) pointer.style.transform = `rotate(${-info.guide}rad)`;
      const starMode = Number.isFinite(info.stars);
      strikes.classList.toggle('as-stars', starMode);
      strikes.setAttribute('aria-label', starMode ? '本關星星' : '愛心');
      const filled = starMode ? info.stars : Math.max(0, 3 - Math.min(3, info.bumps || 0));
      [...strikes.children].forEach((pip, i) => {
        pip.classList.toggle('used', i < filled);
        const src = starMode
          ? `${ICON}${i < filled ? 'star' : 'star-empty'}.svg`
          : `${ICON}${i < filled ? 'heart' : 'heart-empty'}.svg`;
        pip.style.backgroundImage = `url("${src}")`;
      });
    },
    setDamage(on) {
      q('#damage').classList.toggle('on', on);
    },
    fillClear({ title, rows, last, stars, cheer, extra }) {
      lastClear = stars;
      q('#clear-kicker').textContent = cheer || '飛完了';
      q('#clear-title').textContent = title;
      q('#clear-stars').innerHTML = starsHtml(stars);
      q('#clear-stats').innerHTML = rowsHtml(rows);
      const extraEl = q('#clear-extra');
      extraEl.hidden = !extra;
      extraEl.textContent = extra || '';
      q('#btn-next').textContent = last ? '查看總成績' : '下一關';
    },
    fillWin({ score, stars, maxStars }) {
      let title = '全部飛完了';
      let deck = '你是今天的小機長。可以再飛一次，換顏色、拿更多星星。';
      if (stars >= maxStars) {
        title = '每顆星都拿到了';
        deck = '太厲害了！小機長，這是滿分。';
      } else if (stars >= Math.ceil(maxStars * 0.6)) {
        title = '飛得真漂亮';
        deck = '好多星星。再玩一關，可以拿更多。';
      }
      q('#win-title').textContent = title;
      q('#win-deck').textContent = deck;
      q('#win-score').textContent = `分數 ${score}`;
      q('#win-stars').innerHTML = `${starsHtml(Math.min(3, Math.round((stars / Math.max(1, maxStars)) * 3)))}<small>${stars}／${maxStars} 顆星</small>`;
    },
    setCareer(text) {
      q('#title-career').textContent = text;
    },
    setToast(text) {
      const el = q('#toast');
      el.hidden = false;
      el.textContent = text;
      el.classList.remove('pop');
      void el.offsetWidth;
      el.classList.add('pop');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { el.hidden = true; }, 780);
    },
    fillLevels(items) {
      q('#level-list').innerHTML = items.map((item) => `
        <button type="button" class="level-btn" data-level="${item.index}" ${item.unlocked ? '' : 'disabled'}>
          <span class="lv-name">${item.index + 1}. ${item.name}</span>
          ${item.unlocked
            ? `<span class="mini-stars">${starsHtml(item.stars)}</span>`
            : '<small>還沒解鎖</small>'}
        </button>
      `).join('');
    },
    fillHangar({ liveries, stickers, livery, sticker, stars }) {
      q('#hangar-note').textContent = `現在有 ${stars} 顆星。再收集就能換新的。`;
      q('#livery-list').innerHTML = liveries.map((item) => `
        <div class="swatch-wrap">
          <button type="button" class="swatch ${item.id === livery ? 'is-on' : ''}" data-livery="${item.id}" style="background:${item.tint}" ${item.unlocked ? '' : 'disabled'} aria-label="${item.name}"></button>
          <span>${item.name}</span>
          ${item.unlocked ? '' : `<small>${item.need} 顆星</small>`}
        </div>
      `).join('');
      q('#sticker-list').innerHTML = stickers.map((item) => `
        <button type="button" class="chip-pick ${item.id === sticker ? 'is-on' : ''}" data-sticker="${item.id}" ${item.unlocked ? '' : 'disabled'}>
          ${item.name}${item.unlocked ? '' : ` · ${item.need}`}
        </button>
      `).join('');
    },
    bindPicks(handlers) {
      onLevelPick = handlers.level || onLevelPick;
      onLiveryPick = handlers.livery || onLiveryPick;
      onStickerPick = handlers.sticker || onStickerPick;
    },
    fillFail(reason, rows) {
      q('#fail-reason').textContent = reason;
      q('#fail-stats').innerHTML = rowsHtml(rows);
    },
    on(id, fn) {
      q(id).addEventListener('click', fn);
    },
    get lastStars() {
      return lastClear;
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
