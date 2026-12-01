// Bilingual strings. English is the source (from the portfolio); Chinese follows the
// interview script where it exists, otherwise it is a draft translation to review.
window.I18N = {
  en: {},
  zh: {
    'nav.p1': '梅园', 'nav.p2': 'Retreat', 'nav.p3': '绿色纽带', 'nav.p4': '研究',
    'hero.eyebrow': '城市设计作品集',
    'hero.sub': '作品选集 2020–2025',
    'hero.meta': '佐治亚理工学院',
    'prologue.lead': '城市设计不只是塑造物理空间——更是营造能够连接人、回应需求、适应未来挑战的环境。',
    'prologue.body': '从南京废弃铁路的更新，到赫尔辛基可持续滨水区的设计，我的作品跨越不同的城市语境。我努力把研究与务实、以社区为本的策略结合起来，让城市对所有人都充满活力、包容且富有韧性。',
    'ui.loading': '模型加载中',
    'ui.soon': '即将上线',
    'foot.credits': '配景模型来自 Polyfork，CC BY 4.0 授权：',
    'foot.trees': '树木由以下工具生成：',
    'foot.osm': '“Retreat”周边城市配景来自',
    'p1.title': '梅园遗产再生',
    'p1.sub': '梅园新村历史文化街区城市更新设计 · 中国南京 · 2022',
    'p1.c1h': '层叠历史的街区',
    'p1.c1': '场地位于梅园新村历史文化街区南部，规划面积 2.7 公顷，周边有总统府、梅园新村民国建筑群和毗卢寺等丰富的历史文化资源，游客流量很大。',
    'p1.c2h': '屋顶守护历史，桁架引导人流',
    'p1.c2': '连续的曲面屋顶系统保护了原有历史建筑，并创造出连续的半室外公共空间；结构性的桁架主轴强化空间方向性，引导人流逐步进入核心区域。',
    'p1.c3h': '一条轴线串联功能',
    'p1.c3': '以中央轴线为主要结构，将文化、商业与复合功能有机串联；高架连廊连接 SOHO 综合体、艺术中心与美术馆等关键节点。',
    'p1.c4h': '激活 · 复兴 · 融合',
    'p1.s1h': '激活', 'p1.s1': '借助特殊区位，引入新城的商业要素，与老城的文化氛围相结合。',
    'p1.s2h': '复兴', 'p1.s2': '拆除围墙，更新保存完好的厂房建筑，赋予其新的文化功能。',
    'p1.s3h': '融合', 'p1.s3': '新旧功能区结合，在不同区域组织流线，疏解人流、增加交流的可能。',
    'p1.c5h': '总平面',
    'p1.c5': '一系列可步行的公共空间与流线节点，由屋顶与桁架体系串联成连续的空间体验。',
    'tag.museum': '艺术中心 · 美术馆', 'tag.gallery': '画廊 · 工作坊', 'tag.hotel': '会议酒店',
    'tag.soho': 'SOHO 综合体', 'tag.heritage': '商业 · 餐饮（历史建筑）', 'tag.truss': '连廊桁架', 'tag.canopy': '曲面屋顶',
    // site & people (场地与人群)
    'u.eyebrow': '场地与人群', 'u.title': '为谁而设计',
    'u.r': '本地居民', 'u.r1': '以中老年人和家庭为主，看重便利、社区服务和环境品质。', 'u.r2': '需求：更多绿化与公共设施 · 日常购物方便、交通便捷',
    'u.t': '游客', 'u.t1': '以历史文化爱好者为主，被场地的历史遗产和独特体验吸引。', 'u.t2': '需求：展示历史建筑与文化信息 · 展览、导览、互动活动等文化体验空间',
    'u.o': '上班族', 'u.o1': '就职于场地内的商业或文化产业，关注高效的工作空间和便利的配套。', 'u.o2': '需求：舒适的共享办公 · 餐饮、休闲等生活服务 · 便捷通勤',
    'u.a': '艺术家与手工艺人', 'u.a1': '看重灵活的创作空间、独特的社区氛围和展示作品的平台。', 'u.a2': '需求：有灵感的工作室 · 展览与交流平台 · 跨领域合作',
    'u.p.heritage': '保护建筑', 'u.p.public': '公共开放空间', 'u.p.retail': '商业', 'u.p.dining': '餐饮',
    'u.p.exhibition': '展览空间', 'u.p.studio': '艺术家工作室', 'u.p.office': '办公', 'u.p.hotel': '酒店',
    // portfolio drawings after the 3D story
    'dw.axon': '轴测图：更新后的街区与穿过它的三条城市轴线',
    'dw.plan': '轴测平面：屋顶、桁架与其下的公共空间',
    'dw.elev': '立面透视：城市天际线中的曲面屋顶',
    // district analysis (现状分析)
    'd.eyebrow': '现状分析', 'd.title': '梅园新村街区', 'd.site': '场地 · 2.7 公顷',
    'd.roads': '道路系统', 'd.public': '公共空间', 'd.iconic': '标志性建筑', 'd.intervention': '建筑干预策略',
    'd.function': '建筑功能', 'd.landscape': '景观资源',
    'd.k.motor': '机动车道', 'd.k.mixed': '人车混行', 'd.k.walk': '步行',
    'd.k.squares': '广场', 'd.k.belt': '沿河景观带', 'd.k.iconic': '标志性 / 历史建筑',
    'd.k.remove': '拆除', 'd.k.keep': '保留原状', 'd.k.replace': '功能置换', 'd.k.facade': '立面改造与功能置换',
    'd.k.retail': '零售', 'd.k.leisure': '休闲', 'd.k.office': '办公', 'd.k.culture': '文化', 'd.k.homestay': '文化与民宿', 'd.k.hotel': '办公与酒店',
    'd.k.river': '河流', 'd.k.plane': '法桐', 'd.k.camphor': '沿河香樟',
    // generation logic (生成逻辑)
    'g.eyebrow': '生成逻辑', 'g.title': '从轴线到屋顶',
    'g.s1h': '轴线', 'g.s1': '三条城市轴线在场地交汇：南北轴、斜轴与东西轴。',
    'g.s2h': '桁架', 'g.s2': '钢桁架从交汇点沿轴线生长，标示出主要路径。',
    'g.s3h': '屋顶', 'g.s3': '拱形屋顶在历史建筑上方逐跨升起，连成一个完整的遮蔽屋面。',
    // program zoning (功能分区)
    'z.eyebrow': '功能分区', 'z.title': '六种功能，一条轴线',
    'z.heritage': '零售与餐饮 — 历史建筑', 'z.museum': '文化 — 艺术中心与美术馆', 'z.gallery': '创意 — 画廊与工作坊',
    'z.hotel': '酒店 — 会议酒店', 'z.soho': '办公 — SOHO 综合体', 'z.public': '公共 — 屋顶与连廊桁架',
    // circulation (流线分析)
    'f.eyebrow': '流线分析', 'f.title': '人们如何穿行场地',
    'f.car': '机动车：外围道路 · 酒店落客区 · 车库入口', 'f.axis': '沿桁架的步行主轴', 'f.visit': '来自周边历史景点的游客流线', 'f.link': '高架连廊：SOHO · 艺术中心 · 美术馆',
    // 02 Retreat
    'p2.title': '“Retreat”',
    'p2.sub': '为上升的海面让出空间的滨水区 · 赫尔辛基南港 · 芬兰 · 2024',
    'p2.c1h': '一条逐级走向水面的路线',
    'p2.c1': '一条连续的滨水路线沿低矮的挡水墙，从 Kaivopuisto 公园通往集市广场。路线向海一侧，岸线以台地、湿地和公园逐级下降，允许被水淹没。',
    'rt.loc.e': '区位', 'rt.loc.h': '赫尔辛基南港',
    'rt.loc.p': '场地沿南港岸线展开，从集市广场到 Kaivopuisto 公园和 Katajanokka 半岛尖端，是赫尔辛基面向波罗的海的历史门户。',
    'rt.is.e': '现状分析', 'rt.is.h': '承压的滨水区',
    'rt.is.p': '临水的街道被汽车占据，低矮的码头在风暴中被淹，绿地零散分布。随着海平面上升，更多岸线将没入水中。',
    'rt.is.walk': '步行', 'rt.is.flood': '洪水', 'rt.is.green': '绿地',
    'rt.is.sea': '现状与未来情景下的海平面',
    'rt.s0': '2024 年常态海平面', 'rt.s1': '2024 年最高海平面', 'rt.s2': '2050 年海平面', 'rt.s3': '2100 年海平面',
    'rt.st.e': '策略', 'rt.st.h': '三个阶段的防护',
    'rt.st.1h': '封闭式防护', 'rt.st.1': '堤坝和挡水墙，城市照常运转。',
    'rt.st.2h': '向海与开放式防护', 'rt.st.2': '岛屿与向海圩田、风暴潮屏障，为水留出空间。',
    'rt.st.3h': '顺应水流', 'rt.st.3': '随水位上升抬高或漂浮的建筑，逐步把土地还给大海。',
    'rt.tk.e': '工具箱', 'rt.tk.h': '工具箱',
    'rt.tk.p': '无障碍、绿地和滨水三类模块（天桥、公交站、自行车点、平台、座椅、花园、坡地、滑板、商店、媒体、遮蔽座席），与六种岸线护岸类型组合，布置在岸线上。',
    'rt.dw.plan': '总平面：滨水路线、逐级下降的岸线与其后的公园', 'rt.dw.axon': '轴测图：从南面看南港', 'rt.dw.render': '工具箱模块',
    'rt.ex.e': '分层', 'rt.ex.h': '滨水区由哪些层组成',
    'rt.ex.route': '滨水路线', 'rt.ex.road': '道路网', 'rt.ex.green': '公园、湿地与台地', 'rt.ex.base': '建筑与地面',
    'rt.sl.e': '海平面情景', 'rt.sl.h': '设计后不同地形的海平面',
    'rt.t0': '2024<br>常态', 'rt.t1': '2024<br>最高', 'rt.t2': '2050', 'rt.t3': '2100',
    'rt.sl.p': '拖动滑条抬高海面。台地和湿地逐级被水淹没，其后的街道保持干燥。',
    'rt.n.wetland': '湿地公园', 'rt.n.park': '绿色公园', 'rt.n.market': '集市广场',
  },
};
window.TAGS_EN = {
  'tag.museum': 'Art Center · Museum', 'tag.gallery': 'Gallery · Workshop', 'tag.hotel': 'Conference Hotel',
  'tag.soho': 'SOHO Complex', 'tag.heritage': 'Commercial · Restaurant (heritage)', 'tag.truss': 'Link · Truss', 'tag.canopy': 'Curved Roof',
  'rt.n.wetland': 'Wetland Park', 'rt.n.park': 'Green Park', 'rt.n.market': 'Market Square',
};

(function () {
  const nodes = document.querySelectorAll('[data-i18n]');
  nodes.forEach(n => { window.I18N.en[n.dataset.i18n] = n.innerHTML; });
  Object.assign(window.I18N.en, window.TAGS_EN);
  let lang = 'en'; // every visit opens in English; the toggle switches for this visit
  window.t = key => (window.I18N[lang] && window.I18N[lang][key]) || window.I18N.en[key] || key;
  function apply() {
    document.documentElement.lang = lang;
    nodes.forEach(n => { n.innerHTML = window.t(n.dataset.i18n); });
    const b = document.getElementById('langToggle');
    if (b) b.textContent = lang === 'en' ? '中文' : 'EN';
    document.querySelectorAll('[data-i18n-aria]').forEach(n => {
      const prev = n.dataset.i18nAria === 'prev';
      n.setAttribute('aria-label', lang === 'zh' ? (prev ? '上一个场景' : '下一个场景') : (prev ? 'Previous scene' : 'Next scene'));
    });
    document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
  }
  document.getElementById('langToggle')?.addEventListener('click', () => {
    lang = lang === 'en' ? 'zh' : 'en';
    apply();
  });
  apply();
})();
