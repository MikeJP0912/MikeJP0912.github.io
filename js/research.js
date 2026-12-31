// Interactive controls for Research page:
// 1. Round-1 identification 4-view tab switcher
// 2. 7-indicator dual-coupling screening explorer (bilingual dynamic verdict)
// 3. Final multi-scale result map layer switcher
// 4. Click-to-zoom high-res diagram lightbox

(function () {
  // ---------- Generic Tab Switcher Helper ----------
  function bindTabs(tabAttr, panelAttr) {
    const tBtns = document.querySelectorAll(`[${tabAttr}]`);
    const pEls = document.querySelectorAll(`[${panelAttr}]`);
    const tProp = tabAttr.replace(/^data-/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const pProp = panelAttr.replace(/^data-/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    tBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset[tProp];
        tBtns.forEach(b => {
          const on = b === btn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        pEls.forEach(p => p.classList.toggle('active', p.dataset[pProp] === val));
      });
    });
  }

  // Research 01: Digital Twin 4-view tabs & Collaborative Subsystem 3-view tabs
  bindTabs('data-cn-dt', 'data-cn-dt-panel');
  bindTabs('data-cn-sub', 'data-cn-sub-panel');
  // Research 02: Atlanta Park Accessibility walk & transit tabs
  bindTabs('data-pk-walk', 'data-pk-walk-panel');
  bindTabs('data-pk-tr', 'data-pk-tr-panel');
  // Research 03: Nepal Resilience Phase 1 & Phase 2 tabs
  bindTabs('data-np-p1', 'data-np-p1-panel');
  bindTabs('data-np-exp', 'data-np-exp-panel');
  bindTabs('data-np-rq4', 'data-np-rq4-panel');
  bindTabs('data-np-rq5', 'data-np-rq5-panel');
  // Research 04: Round-1 Identification 4-view tabs
  bindTabs('data-sh-tab', 'data-sh-panel');
  // Research 05: Drone delivery station drawings
  bindTabs('data-dd-st', 'data-dd-st-panel');

  // ---------- Research 01: Concourse F Floor-by-Floor EUI Calculator Explorer ----------
  // Exact data from Final Report Tables 5, 7, 8, 9, and 10
  const CN_FLOORS = {
    all: {
      area: '920,220', energy: '73,342,696', eui: '79.6', totalE: 73342696,
      rows: [
        { k: 'cn.z.rem',   area: '567,626', eui: '93.9',  energy: '53,313,261', v: 53313261 },
        { k: 'cn.z.rest',  area: '19,632',  eui: '258.3', energy: '5,071,326',  v: 5071326  },
        { k: 'cn.z.store', area: '49,962',  eui: '73.9',  energy: '3,692,411',  v: 3692411  },
        { k: 'cn.z.misc',  area: '34,756',  eui: '93.9',  energy: '3,262,718',  v: 3262718  },
        { k: 'cn.z.lng',   area: '29,958',  eui: '92.9',  energy: '2,782,330',  v: 2782330  },
        { k: 'cn.z.wc',    area: '27,452',  eui: '93.9',  energy: '2,578,043',  v: 2578043  },
        { k: 'cn.z.walk',  area: '26,283',  eui: '93.9',  energy: '2,467,994',  v: 2467994  },
        { k: 'cn.z.gate',  area: '1,875',   eui: '93.9',  energy: '175,613',    v: 175613   },
        { k: 'cn.z.inac',  area: '162,676', eui: '0.0',   energy: '0',          v: 0        },
      ],
    },
    dep: {
      area: '416,309', energy: '35,548,764', eui: '85.4', totalE: 35548764,
      rows: [
        { k: 'cn.z.rem',   area: '275,978', eui: '93.9',  energy: '25,930,404', v: 25930404 },
        { k: 'cn.z.store', area: '43,989',  eui: '73.9',  energy: '3,250,907',  v: 3250907  },
        { k: 'cn.z.walk',  area: '26,283',  eui: '93.9',  energy: '2,467,994',  v: 2467994  },
        { k: 'cn.z.rest',  area: '4,862',   eui: '258.3', energy: '1,256,235',  v: 1256235  },
        { k: 'cn.z.wc',    area: '13,320',  eui: '93.9',  energy: '1,251,948',  v: 1251948  },
        { k: 'cn.z.misc',  area: '12,947',  eui: '93.9',  energy: '1,215,663',  v: 1215663  },
        { k: 'cn.z.gate',  area: '1,875',   eui: '93.9',  energy: '175,613',    v: 175613   },
        { k: 'cn.z.inac',  area: '37,055',  eui: '0.0',   energy: '0',          v: 0        },
      ],
    },
    arr: {
      area: '392,800', energy: '26,893,034', eui: '68.5', totalE: 26893034,
      rows: [
        { k: 'cn.z.rem',   area: '250,177', eui: '93.9',  energy: '23,488,650', v: 23488650 },
        { k: 'cn.z.misc',  area: '21,809',  eui: '93.9',  energy: '2,047,055',  v: 2047055  },
        { k: 'cn.z.wc',    area: '11,193',  eui: '93.9',  energy: '1,051,053',  v: 1051053  },
        { k: 'cn.z.store', area: '4,158',   eui: '73.9',  energy: '307,276',    v: 307276   },
        { k: 'cn.z.inac',  area: '105,463', eui: '0.0',   energy: '0',          v: 0        },
      ],
    },
    mez: {
      area: '111,110', energy: '10,900,898', eui: '98.1', totalE: 10900898,
      rows: [
        { k: 'cn.z.rem',   area: '41,471',  eui: '93.9',  energy: '3,894,207',  v: 3894207  },
        { k: 'cn.z.rest',  area: '14,770',  eui: '258.3', energy: '3,815,091',  v: 3815091  },
        { k: 'cn.z.lng',   area: '29,958',  eui: '92.9',  energy: '2,782,330',  v: 2782330  },
        { k: 'cn.z.wc',    area: '2,939',   eui: '93.9',  energy: '275,042',    v: 275042   },
        { k: 'cn.z.store', area: '1,815',   eui: '73.9',  energy: '134,228',    v: 134228   },
        { k: 'cn.z.inac',  area: '20,158',  eui: '0.0',   energy: '0',          v: 0        },
      ],
    },
  };

  const floorBtns = document.querySelectorAll('[data-cn-floor]');
  const floorRowsEl = document.getElementById('cnFloorRows');
  const sumAreaEl = document.getElementById('cnSumArea');
  const sumEnergyEl = document.getElementById('cnSumEnergy');
  const sumEuiEl = document.getElementById('cnSumEui');
  let currentFloor = 'all';

  function renderFloor(fkey) {
    currentFloor = fkey;
    const d = CN_FLOORS[fkey];
    if (!d || !floorRowsEl) return;
    if (sumAreaEl) sumAreaEl.textContent = d.area;
    if (sumEnergyEl) sumEnergyEl.textContent = d.energy;
    if (sumEuiEl) sumEuiEl.textContent = d.eui;
    floorRowsEl.innerHTML = d.rows.map(r => {
      const pct = d.totalE > 0 ? (r.v / d.totalE * 100) : 0;
      const pctStr = pct >= 0.1 ? pct.toFixed(1) + '%' : '0%';
      const label = window.t ? window.t(r.k) : r.k;
      const hot = parseFloat(r.eui) >= 200 ? ' class="is-hot"' : '';
      return `<tr${hot}>
        <td>${label}</td>
        <td>${r.area}</td>
        <td><b>${r.eui}</b></td>
        <td>${r.energy}</td>
        <td><div class="cn-share-cell"><i style="width:${Math.min(100, pct).toFixed(1)}%"></i><span>${pctStr}</span></div></td>
      </tr>`;
    }).join('');
  }

  floorBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      floorBtns.forEach(b => b.classList.toggle('active', b === btn));
      renderFloor(btn.dataset.cnFloor);
    });
  });
  renderFloor('all');

  // ---------- 2. 7-Indicator Screening Explorer ----------
  const IND_META = {
    life_poi:    { pass: true,  descKey: 'sh.ind.d.life'  },
    shop_poi:    { pass: true,  descKey: 'sh.ind.d.shop'  },
    house_price: { pass: true,  descKey: 'sh.ind.d.price' },
    road_dens:   { pass: false, descKey: 'sh.ind.d.road'  },
    inter_dens:  { pass: false, descKey: 'sh.ind.d.inter' },
    bldg_age:    { pass: false, descKey: 'sh.ind.d.age'   },
    built_area:  { pass: false, descKey: 'sh.ind.d.area'  },
  };

  const indBtns = document.querySelectorAll('[data-ind]');
  const gridImg = document.getElementById('shIndGridImg');
  const kdeImg = document.getElementById('shIndKdeImg');
  const pillEl = document.getElementById('shIndPill');
  const descEl = document.getElementById('shIndDesc');
  let currentInd = 'life_poi';

  function renderIndicator(slug) {
    currentInd = slug;
    const meta = IND_META[slug];
    if (!meta) return;
    if (gridImg) gridImg.src = `assets/research/shrinkage/ind_${slug}_grid.webp`;
    if (kdeImg) kdeImg.src = `assets/research/shrinkage/ind_${slug}_kde.webp`;
    if (pillEl) {
      const pKey = meta.pass ? 'sh.ind.passLong' : 'sh.ind.failLong';
      pillEl.dataset.i18n = pKey;
      pillEl.className = 'sh-verdict-pill ' + (meta.pass ? 'pass' : 'fail');
      if (window.t) pillEl.innerHTML = window.t(pKey);
    }
    if (descEl) {
      descEl.dataset.i18n = meta.descKey;
      if (window.t) descEl.innerHTML = window.t(meta.descKey);
    }
  }

  indBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      indBtns.forEach(b => b.classList.toggle('active', b === btn));
      renderIndicator(btn.dataset.ind);
    });
  });

  // ---------- 3. Final Map Layer Switcher ----------
  const FINAL_MAPS = {
    kde:  { src: 'assets/research/shrinkage/final_kde.webp',     capKey: 'sh.fm.cap.kde'  },
    grid: { src: 'assets/research/shrinkage/final_grid.webp',    capKey: 'sh.fm.cap.grid' },
    base: { src: 'assets/research/shrinkage/final_basemap.webp', capKey: 'sh.fm.cap.base' },
  };
  const mapBtns = document.querySelectorAll('[data-final-map]');
  const finalImg = document.getElementById('shFinalMapImg');
  const finalCap = document.getElementById('shFinalMapCap');
  let currentFinal = 'kde';

  function renderFinalMap(key) {
    currentFinal = key;
    const m = FINAL_MAPS[key];
    if (!m) return;
    if (finalImg) finalImg.src = m.src;
    if (finalCap) {
      finalCap.dataset.i18n = m.capKey;
      if (window.t) finalCap.innerHTML = window.t(m.capKey);
    }
  }

  mapBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      mapBtns.forEach(b => b.classList.toggle('active', b === btn));
      renderFinalMap(btn.dataset.finalMap);
    });
  });

  // Keep dynamic indicator/map/table captions synced when language toggles
  document.addEventListener('langchange', () => {
    renderFloor(currentFloor);
    renderIndicator(currentInd);
    renderFinalMap(currentFinal);
  });

  // Preload remaining indicator & hidden tab maps on idle (only for elements present on the current page)
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 600));
  idle(() => {
    if (gridImg) {
      Object.keys(IND_META).forEach(slug => {
        new Image().src = `assets/research/shrinkage/ind_${slug}_grid.webp`;
        new Image().src = `assets/research/shrinkage/ind_${slug}_kde.webp`;
      });
    }
    if (finalImg) {
      Object.values(FINAL_MAPS).forEach(m => { new Image().src = m.src; });
    }
    document.querySelectorAll('.sh-panel:not(.active) img[src]').forEach(img => {
      new Image().src = img.getAttribute('src');
    });
  });

  // ---------- 4. High-res Diagram Lightbox ----------
  const lb = document.getElementById('shLightbox');
  const lbImg = document.getElementById('shLbImg');
  const lbClose = document.getElementById('shLbClose');

  function closeLb() {
    if (!lb) return;
    lb.hidden = true;
    document.body.style.overflow = '';
  }

  document.querySelectorAll('[data-zoom]').forEach(img => {
    img.addEventListener('click', () => {
      if (!lb || !lbImg) return;
      lbImg.src = img.src;
      lbImg.alt = img.alt || '';
      lb.hidden = false;
      document.body.style.overflow = 'hidden';
    });
  });

  lb?.addEventListener('click', e => { if (e.target === lb) closeLb(); });
  lbClose?.addEventListener('click', closeLb);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && lb && !lb.hidden) closeLb(); });
})();
