import { EQUIPMENT_BY_ID, STAGE_CONFIGS } from './catalog';
import type {
  AvatarSigil,
  ChipDef,
  ChipPool,
  EquipmentDef,
  HeroId,
  Quadrant,
} from './types';

export type Lang = 'zh' | 'en';

export interface StatTag {
  label: string;
  tone: 'buff' | 'curse' | 'gold' | 'arcane' | 'kinetic' | 'reactor' | 'bastion';
}

export function getInitialLang(): Lang {
  if (typeof window === 'undefined') return 'zh';
  try {
    const saved = window.localStorage.getItem('ac_lang');
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // ignore storage error
  }
  return 'zh';
}

export function saveLang(lang: Lang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('ac_lang', lang);
  } catch {
    // ignore
  }
}

export const QUADRANT_LABEL: Record<Lang, Record<Quadrant, string>> = {
  zh: {
    kinetic: '动能',
    arcane: '奥能',
    reactor: '反应',
    bastion: '堡垒',
  },
  en: {
    kinetic: 'Kinetic',
    arcane: 'Arcane',
    reactor: 'Reactor',
    bastion: 'Bastion',
  },
};

export const POOL_LABEL: Record<Lang, Record<ChipPool, string>> = {
  zh: {
    geometry: '弹道几何',
    cadence: '触发节律',
    topology: '回路拓扑',
    overclock: '过载代价',
  },
  en: {
    geometry: 'Geometry',
    cadence: 'Cadence',
    topology: 'Topology',
    overclock: 'Overclock',
  },
};

export const SIGIL_LABEL: Record<Lang, Record<AvatarSigil, string>> = {
  zh: {
    gear: '发条',
    prism: '星棱',
    crescent: '蚀月',
    bastion: '铁壁',
  },
  en: {
    gear: 'Clockwork',
    prism: 'Astral',
    crescent: 'Eclipse',
    bastion: 'Bastion',
  },
};

export const DIFFICULTIES_I18N: Record<
  Lang,
  { level: number; name: string; desc: string }[]
> = {
  zh: [
    { level: 1, name: '小丑', desc: '标准节奏 · 幕间全额回血' },
    { level: 2, name: '丑角', desc: '冷却跨关保留 · 敌人生命 +32%' },
    { level: 3, name: '愚者', desc: '精英混编强化 · 敌人生命 +64%' },
    { level: 4, name: '剧场主', desc: '首领二阶段狂暴 · 敌人生命 +96%' },
    { level: 5, name: '傀儡主宰', desc: '四人联机极限挑战 · 敌人生命 +128%' },
  ],
  en: [
    { level: 1, name: 'Jester', desc: 'Standard pacing · Full heals between acts' },
    { level: 2, name: 'Harlequin', desc: 'Cooldowns carry across stages · +32% foe HP' },
    { level: 3, name: 'Fool', desc: 'Aggressive elite mix · +64% foe HP' },
    { level: 4, name: 'Showman', desc: 'Boss Phase 2 frenzy · +96% foe HP' },
    { level: 5, name: 'Puppet Sovereign', desc: 'Max 4P co-op challenge · +128% foe HP' },
  ],
};

export const HERO_I18N: Record<
  HeroId,
  {
    zhTitle: string;
    zhRole: string;
    zhSkills: [
      { name: string; tag: string; desc: string },
      { name: string; tag: string; desc: string },
      { name: string; tag: string; desc: string },
      { name: string; tag: string; desc: string },
    ];
  }
> = {
  lyn: {
    zhTitle: '动能射手',
    zhRole: '高频远程输出 · 极速破甲',
    zhSkills: [
      { name: '弦月齐射', tag: '扇形穿透', desc: '射出3发高速穿透动能箭' },
      { name: '后撤绊雷', tag: '位移减速', desc: '后跳并投下40%减速电陷阱' },
      { name: '超频箭匣', tag: '攻速爆发', desc: '5秒内攻速+45%，暴击+20%' },
      { name: '轨道聚能炮', tag: '全屏破壳', desc: '贯穿光束重创并削减20%首领护壳' },
    ],
  },
  viola: {
    zhTitle: '星辰织法',
    zhRole: '范围星爆 · 团队圣域护盾',
    zhSkills: [
      { name: '星陨冲击', tag: '范围爆发', desc: '召唤星辰碎片轰击目标区域' },
      { name: '圣域光环', tag: '群体治疗', desc: '展开战术媒介持续治疗并套盾' },
      { name: '奇点脉冲', tag: '聚怪易伤', desc: '牵引周围敌人并施加20%魔抗削弱' },
      { name: '天体汇聚', tag: '五连星暴', desc: '连续轰落5波星暴并护盾全队' },
    ],
  },
  crow: {
    zhTitle: '反应刺客',
    zhRole: '极速影舞 · 冷却刷新引擎',
    zhSkills: [
      { name: '幻影镰刃', tag: '回旋穿刺', desc: '掷出回旋影镰往返斩击敌人' },
      { name: '暗影瞬步', tag: '突进斩杀', desc: '向指针瞬移并斩裂路径敌人' },
      { name: '谐振信标', tag: '冷却力场', desc: '部署信标提供20%减冷却与电弧' },
      { name: '蚀月风暴', tag: '环绕刃阵', desc: '召唤8把环绕影镰绞杀周围敌人' },
    ],
  },
  balk: {
    zhTitle: '堡垒重装',
    zhRole: '钢铁前排 · 折射盾墙破壳',
    zhSkills: [
      { name: '铁砧重砸', tag: '重击破壳', desc: '扇形锤击大幅削减首领护壳' },
      { name: '磁暴盾墙', tag: '挡弹分裂', desc: '阻挡敌弹并分裂强化友方弹道' },
      { name: '钢铁嘲讽', tag: '护盾反伤', desc: '嘲讽9米敌人获280护盾并反伤50%' },
      { name: '巨像天崩', tag: '跳砸眩晕', desc: '跃击熔岩震波眩晕并碎甲' },
    ],
  },
  ares: {
    zhTitle: '烈焰狂战',
    zhRole: '巨剑旋风清屏 · 嗜血破甲',
    zhSkills: [
      { name: '烈焰旋风斩', tag: '360°横扫', desc: '挥舞熔岩巨剑360°斩击并点燃周围敌人' },
      { name: '熔岩跃击', tag: '位移震波', desc: '跃向指针位置轰出熔岩震波重创敌群' },
      { name: '嗜血战吼', tag: '攻速吸血', desc: '5秒内攻速+50%、吸血+35%并获烈焰护盾' },
      { name: '炼狱处决波', tag: '五连巨浪', desc: '向前轰出5道熔岩巨剑震波粉碎首领护壳' },
    ],
  },
  seraph: {
    zhTitle: '霜光圣骑',
    zhRole: '重甲法战 · 圣盾治愈与寒冰惩戒',
    zhSkills: [
      { name: '辉光圣枪', tag: '穿透治愈', desc: '掷出霜光长矛贯穿敌人并治疗沿途队友' },
      { name: '冰霜圣盾', tag: '全队护盾', desc: '为全队附加240点寒冰护盾并减速周围敌人' },
      { name: '圣契锁链', tag: '聚怪易伤', desc: '圣光锁链牵引敌人聚集并削弱双抗' },
      { name: '天罚新星', tag: '双柱回血', desc: '降下双道霜火审判光柱并回复全队30%生命' },
    ],
  },
};

export const SOUVENIR_I18N: Record<
  string,
  { zhTags: StatTag[]; enTags: StatTag[]; zhShort: string }
> = {
  S_LYN_1: {
    zhTags: [
      { label: '齐射 +2 箭', tone: 'kinetic' },
      { label: '暴击 -2 护甲', tone: 'buff' },
    ],
    enTags: [
      { label: '+2 Volley Bolts', tone: 'kinetic' },
      { label: 'Crit -2 Armor', tone: 'buff' },
    ],
    zhShort: '弦月齐射多射2箭，暴击削弱护甲',
  },
  S_LYN_2: {
    zhTags: [
      { label: '攻速 +25%', tone: 'kinetic' },
      { label: '灼烧路径', tone: 'buff' },
    ],
    enTags: [
      { label: '+25% Atk Spd', tone: 'kinetic' },
      { label: 'Scorch Trail', tone: 'buff' },
    ],
    zhShort: '普攻留焦土灼烧，攻速大幅提升',
  },
  S_VIO_1: {
    zhTags: [
      { label: '法强 +25%', tone: 'arcane' },
      { label: '光环奶量 +60%', tone: 'buff' },
    ],
    enTags: [
      { label: '+25% Spell Amp', tone: 'arcane' },
      { label: 'Halo Heal +60%', tone: 'buff' },
    ],
    zhShort: '圣域光环高频治疗并对敌脉冲',
  },
  S_VIO_2: {
    zhTags: [
      { label: '星陨裂变 ×4', tone: 'arcane' },
      { label: '范围 +20%', tone: 'buff' },
    ],
    enTags: [
      { label: 'Meteor ×4 Shards', tone: 'arcane' },
      { label: '+20% AOE', tone: 'buff' },
    ],
    zhShort: '星陨落地爆裂为4枚星辰碎片',
  },
  S_CRO_1: {
    zhTags: [
      { label: 'Q 环绕刃舞', tone: 'reactor' },
      { label: 'Q 冷却 -25%', tone: 'buff' },
    ],
    enTags: [
      { label: 'Orbiting Scythe', tone: 'reactor' },
      { label: '-25% Q CD', tone: 'buff' },
    ],
    zhShort: '幻影镰刃改为周身高速环绕斩击',
  },
  S_CRO_2: {
    zhTags: [
      { label: '冷却缩减 +20%', tone: 'reactor' },
      { label: '击杀刷瞬步', tone: 'buff' },
    ],
    enTags: [
      { label: '+20% CDR', tone: 'reactor' },
      { label: 'Kill Resets Blink', tone: 'buff' },
    ],
    zhShort: '暗影瞬步击杀返还65%冷却',
  },
  S_BAL_1: {
    zhTags: [
      { label: '6向重锤震波', tone: 'bastion' },
      { label: '破壳 +30%', tone: 'buff' },
    ],
    enTags: [
      { label: '6× Hammer Nova', tone: 'bastion' },
      { label: '+30% Shell Break', tone: 'buff' },
    ],
    zhShort: '铁砧重砸爆射6道冲击重锤',
  },
  S_BAL_2: {
    zhTags: [
      { label: '盾墙分裂 +2 弹', tone: 'bastion' },
      { label: '生命 +250', tone: 'buff' },
    ],
    enTags: [
      { label: 'Wall Split +2', tone: 'bastion' },
      { label: '+250 HP', tone: 'buff' },
    ],
    zhShort: '穿过盾墙的友军弹道分裂+2发',
  },
  S_ARE_1: {
    zhTags: [
      { label: '攻击 +22', tone: 'kinetic' },
      { label: '焦土余烬', tone: 'bastion' },
    ],
    enTags: [
      { label: '+22 ATK', tone: 'kinetic' },
      { label: 'Scorch Trail', tone: 'bastion' },
    ],
    zhShort: '烈焰巨剑强化攻击，普攻与旋风点燃地面',
  },
  S_ARE_2: {
    zhTags: [
      { label: '吸血 +18%', tone: 'buff' },
      { label: '攻速 +20%', tone: 'kinetic' },
    ],
    enTags: [
      { label: '+18% Lifesteal', tone: 'buff' },
      { label: '+20% Atk Spd', tone: 'kinetic' },
    ],
    zhShort: '狂战嗜血转化高额生命回复与攻速',
  },
  S_SER_1: {
    zhTags: [
      { label: '护盾治疗 +35%', tone: 'arcane' },
      { label: '护盾 +200', tone: 'buff' },
    ],
    enTags: [
      { label: '+35% Shield/Heal', tone: 'arcane' },
      { label: '+200 Shield', tone: 'buff' },
    ],
    zhShort: '霜光圣盾大幅扩容并增幅全队治愈量',
  },
  S_SER_2: {
    zhTags: [
      { label: '法强 +24%', tone: 'arcane' },
      { label: '圣枪穿透 +2', tone: 'reactor' },
    ],
    enTags: [
      { label: '+24% Spell Amp', tone: 'arcane' },
      { label: '+2 Pierce', tone: 'reactor' },
    ],
    zhShort: '辉光圣枪穿透增强并附加高额法术增幅',
  },
  S_SHR_1: {
    zhTags: [
      { label: '开局 +350 金币', tone: 'gold' },
      { label: '商店全场 8.5 折', tone: 'buff' },
    ],
    enTags: [
      { label: '+350 Gold', tone: 'gold' },
      { label: '-15% Shop Cost', tone: 'buff' },
    ],
    zhShort: '立即获350金币且永久享8.5折',
  },
  S_SHR_2: {
    zhTags: [
      { label: '全能吸血 +15%', tone: 'arcane' },
      { label: '最大生命 +20%', tone: 'buff' },
    ],
    enTags: [
      { label: '+15% Omnivamp', tone: 'arcane' },
      { label: '+20% Max HP', tone: 'buff' },
    ],
    zhShort: '物理法术双吸血并提升生命上限',
  },
  S_SHR_3: {
    zhTags: [
      { label: '冷却缩减 +18%', tone: 'reactor' },
      { label: '暴击率 +20%', tone: 'gold' },
    ],
    enTags: [
      { label: '+18% CDR', tone: 'reactor' },
      { label: '+20% Crit', tone: 'gold' },
    ],
    zhShort: '均衡强化技能频率与暴击上限',
  },
  S_SHR_4: {
    zhTags: [
      { label: '额外复活 +1', tone: 'gold' },
      { label: '护甲 +10', tone: 'bastion' },
    ],
    enTags: [
      { label: '+1 Extra Life', tone: 'gold' },
      { label: '+10 Armor', tone: 'bastion' },
    ],
    zhShort: '开局多1条命并附带高额护甲',
  },
};

export function getSouvenirTags(id: string, lang: Lang): StatTag[] {
  const entry = SOUVENIR_I18N[id];
  if (!entry) return [];
  return lang === 'zh' ? entry.zhTags : entry.enTags;
}

export function getEquipmentStatTags(def: EquipmentDef, lang: Lang): StatTag[] {
  const s = def.stats;
  const tags: StatTag[] = [];
  const push = (zh: string, en: string, tone: StatTag['tone'] = 'buff') => {
    tags.push({ label: lang === 'zh' ? zh : en, tone });
  };

  if (s.attackDamage) push(`攻击 +${s.attackDamage}`, `ATK +${s.attackDamage}`, 'kinetic');
  if (s.attackSpeed) push(`攻速 +${s.attackSpeed}%`, `SPD +${s.attackSpeed}%`, 'kinetic');
  if (s.critChance) push(`暴击 +${s.critChance}%`, `CRIT +${s.critChance}%`, 'gold');
  if (s.critDamage) push(`爆伤 +${s.critDamage}%`, `CDMG +${s.critDamage}%`, 'gold');
  if (s.toughnessMult) push(`破壳 +${s.toughnessMult}%`, `BRK +${s.toughnessMult}%`, 'kinetic');
  if (s.armorPen) push(`穿甲 +${s.armorPen}%`, `PEN +${s.armorPen}%`, 'kinetic');
  if (s.lifeSteal) push(`吸血 +${s.lifeSteal}%`, `VAMP +${s.lifeSteal}%`, 'buff');
  if (s.spellAmp) push(`法强 +${s.spellAmp}%`, `AMP +${s.spellAmp}%`, 'arcane');
  if (s.aoeBonus) push(`范围 +${s.aoeBonus}%`, `AOE +${s.aoeBonus}%`, 'arcane');
  if (s.magicPen) push(`法穿 +${s.magicPen}%`, `MPEN +${s.magicPen}%`, 'arcane');
  if (s.spellLifesteal) push(`法吸 +${s.spellLifesteal}%`, `SVAMP +${s.spellLifesteal}%`, 'arcane');
  if (s.maxMana) push(`法力 +${s.maxMana}`, `MP +${s.maxMana}`, 'arcane');
  if (s.manaRegen) push(`回蓝 +${s.manaRegen}`, `MP/s +${s.manaRegen}`, 'arcane');
  if (s.cdr) push(`冷却 -${s.cdr}%`, `CDR +${s.cdr}%`, 'reactor');
  if (s.moveSpeed) push(`移速 +${s.moveSpeed}`, `MS +${s.moveSpeed}`, 'reactor');
  if (s.healShieldAmp) push(`护盾治疗 +${s.healShieldAmp}%`, `HEAL +${s.healShieldAmp}%`, 'reactor');
  if (s.maxHp) push(`生命 +${s.maxHp}`, `HP +${s.maxHp}`, 'bastion');
  if (s.armor) push(`护甲 +${s.armor}`, `ARM +${s.armor}`, 'bastion');
  if (s.magicResist) push(`魔抗 +${s.magicResist}%`, `MR +${s.magicResist}%`, 'bastion');
  if (s.hpRegen) push(`回血 +${s.hpRegen}`, `HP/s +${s.hpRegen}`, 'buff');
  if (s.thorns) push(`反伤 +${s.thorns}`, `THORN +${s.thorns}`, 'bastion');

  return tags.slice(0, 3);
}

// Ultra-concise minimal-text roguelike badges for all 80 chips
const CHIP_ZH_SHORT: Record<string, { buff: string; curse?: string }> = {
  A01: { buff: '扇形分裂 +1~5 弹' },
  A02: { buff: '链式弹射 +1~7 次' },
  A03: { buff: '弹道转为周身环绕' },
  A04: { buff: '收束高伤激光射线' },
  A05: { buff: '弹道折返二次打击' },
  A06: { buff: '技能与弹体 +20~95%' },
  A07: { buff: '命中分裂子母弹(Lv2)' },
  A08: { buff: '命中留焦土灼烧' },
  A09: { buff: '弹道自动追踪制导' },
  A10: { buff: '穿透敌人 +2~无限' },
  A11: { buff: '范围攻击中心聚怪' },
  A12: { buff: '近战挥出远程剑气' },
  A13: { buff: '普攻化为天基陨石' },
  A14: { buff: '强力击退撞墙碎伤' },
  A15: { buff: '背后同步镜像发射' },
  A16: { buff: '爆炸残留脉冲力场' },
  A17: { buff: '弹速+40~200%转增伤' },
  A18: { buff: '弹体间连结高压电弧' },
  A19: { buff: '范围-30% 单体+30~140%' },
  A20: { buff: '穿友军媒介额外分裂' },
  A21: { buff: '暴击自动免费放Q' },
  A22: { buff: '闪避触发反击爆波' },
  A23: { buff: '受击自动释放震波' },
  A24: { buff: '技能充能 +1~3 次' },
  A25: { buff: '普攻命中减R冷却' },
  A26: { buff: '施放R刷QWE冷却' },
  A27: { buff: '全息脱手自由移动' },
  A28: { buff: '击杀返还冷却与蓝量' },
  A29: { buff: 'QWE交替连奏增伤' },
  A30: { buff: '移动叠层强化下发' },
  A31: { buff: '站桩叠攻速与减伤' },
  A32: { buff: '20~75%概率双发技能' },
  A33: { buff: '半血狂化攻速+吸血' },
  A34: { buff: '破盾触发高额爆波' },
  A35: { buff: '友军媒介提供全队CDR' },
  A36: { buff: '开场5秒爆发+40~200%' },
  A37: { buff: '第4次必暴且双倍破壳' },
  A38: { buff: '1.5秒后原地残响再放' },
  A39: { buff: '斩杀残血 · 首领+45%' },
  A40: { buff: '放R为队友回血回蓝' },
  A41: { buff: '本装备基础属性 ×1.25~2.4' },
  A42: { buff: '左右邻位芯片效果倍增' },
  A43: { buff: '上下同列芯片跨格增幅' },
  A44: { buff: '本装备全部芯片超频' },
  A45: { buff: '工具：复制一枚镶嵌芯片' },
  A46: { buff: '工具：Lv4芯片突破神话Lv5' },
  A47: { buff: '工具：装备永久扩孔 +1' },
  A48: { buff: '工具：导管接口顺时针转90°' },
  A49: { buff: '工具：随机重铸芯片且 +1级' },
  A50: { buff: '工具：熔炼T1留50%腾空格' },
  A51: { buff: '装备主动威力 +30~150%' },
  A52: { buff: '装备主动充能 +1~3' },
  A53: { buff: '跨导管共享邻格芯片' },
  A54: { buff: '装备主动光环辐射全队' },
  A55: { buff: '商店打折 · 提高本系爆率' },
  A56: { buff: '单槽独尊：单芯片 ×2.6' },
  A57: { buff: '攻击暴击转化为法强' },
  A58: { buff: '溢出攻速转巨额攻击' },
  A59: { buff: '每点护甲转额外基础伤' },
  A60: { buff: '溢出治疗转化为护盾' },
  A61: { buff: '冷却-30% · 全吸+25%', curse: '蓝量归零 · 耗6%血放技能' },
  A62: { buff: '300%巨额极速护盾', curse: '最大生命永久锁定 1' },
  A63: { buff: '其余4格芯片全 +2 级', curse: '锁死右侧第3/6号格' },
  A64: { buff: '技能伤害 ×2.4 · 范围+40%', curse: '技能改为随机锁定敌人' },
  A65: { buff: '双人增伤+45% · 共享吸血', curse: '与最近队友分摊50%伤害' },
  A66: { buff: '每秒无限叠加 +7% 增伤', curse: '战斗每秒自损 3% 生命' },
  A67: { buff: '每100金币 +4%伤 +1甲', curse: '禁用刷新 · 商品涨价25%' },
  A68: { buff: '免控 · 减伤40% · 血+60%', curse: '禁用闪避 · 移速锁定5.2' },
  A69: { buff: '攻速 ×1.8 · 移速+40%', curse: '单发伤害-35% · 血-25%' },
  A70: { buff: 'R冷却仅3秒 · 伤害+120%', curse: '放R后短暂易伤+30%' },
  A71: { buff: '孤狼增伤+75% · 吸血+20%', curse: '靠近队友6米内伤害-50%' },
  A72: { buff: '5米内贴脸伤害 ×2.2', curse: '5米外远距离伤害 -80%' },
  A73: { buff: 'Q冷却-65% · Q伤害 ×2.5', curse: '永久禁用 W 与 E 技能' },
  A74: { buff: '每次受疗爆600%暗影新星', curse: '无护盾时直接治疗反伤' },
  A75: { buff: '无伤暴击+50% · 爆伤+150%', curse: '真血受损本关失效' },
  A76: { buff: '媒介1.5秒爆轰高额AOE', curse: '战术媒介仅存 1.5 秒' },
  A77: { buff: '全属性+50% · 首领伤+65%', curse: '个人复活次数锁定为 0' },
  A78: { buff: '1%暴击转+2.5%稳伤双倍破壳', curse: '暴击率永久锁定 0%' },
  A79: { buff: '放技能原地落雷眩晕重创', curse: '停留原地被雷劈15%血' },
  A80: { buff: '其余5件装备芯片 ×1.6', curse: '每关随机失效 1 件装备' },
};

export function getChipTags(def: ChipDef, lang: Lang): StatTag[] {
  const zh = CHIP_ZH_SHORT[def.id];
  if (def.isOverclock) {
    if (lang === 'zh' && zh) {
      return [
        { label: `↑ ${zh.buff}`, tone: 'buff' },
        { label: `↓ ${zh.curse ?? ''}`, tone: 'curse' },
      ];
    }
    return [
      { label: `↑ ${def.kissSummary ?? def.summary}`, tone: 'buff' },
      { label: `↓ ${def.curseSummary ?? ''}`, tone: 'curse' },
    ];
  }
  if (def.isTool) {
    return [
      {
        label: lang === 'zh' && zh ? zh.buff : def.summary.replace(/^Craft Tool:\s*/i, ''),
        tone: 'reactor',
      },
    ];
  }
  const tone: StatTag['tone'] =
    def.pool === 'geometry'
      ? 'arcane'
      : def.pool === 'cadence'
        ? 'reactor'
        : 'gold';
  return [
    {
      label: lang === 'zh' && zh ? zh.buff : def.summary,
      tone,
    },
  ];
}

export function getStageDisplayName(act: number, stage: number, fallbackTitle: string, lang: Lang): string {
  const cfg = STAGE_CONFIGS.find((s) => s.act === act && s.stage === stage);
  if (!cfg) return `${act}-${stage} ${fallbackTitle}`;
  return lang === 'zh' ? cfg.cnTitle : `${cfg.act}-${cfg.stage} · ${cfg.title}`;
}

export function getBossDisplayName(name: string, lang: Lang): string {
  if (lang === 'en') return name;
  if (name.includes('Iron Maw')) return '铁颚巨像';
  if (name.includes('Lich')) return '深渊巫妖';
  if (name.includes('Koriokch')) return '傀儡之王·科里奥克奇';
  return name;
}

export function getResonanceDisplayName(id: string, fallbackName: string, fallbackDesc: string, lang: Lang): { name: string; desc: string } {
  if (lang === 'en') return { name: fallbackName, desc: fallbackDesc };
  const map: Record<string, { name: string; desc: string }> = {
    kinetic_arcane: { name: '魔能弹幕共鸣', desc: '普攻暴击附加法强溅射' },
    kinetic_reactor: { name: '高频过载回路', desc: '攻速与技能冷却双向加速' },
    kinetic_bastion: { name: '重装碎甲共鸣', desc: '护甲转化为破壳与穿甲' },
    arcane_reactor: { name: '永动星潮回路', desc: '施法极速回蓝并减全队冷却' },
    arcane_bastion: { name: '圣盾奥能矩阵', desc: '法强转化为高频能量护盾' },
    reactor_bastion: { name: '铁壁脉冲引擎', desc: '格挡受击大幅刷减技能冷却' },
  };
  return map[id] ?? { name: fallbackName, desc: fallbackDesc };
}

export function getRecipeNames(def: EquipmentDef, lang: Lang): string | null {
  if (!def.recipe) return null;
  const a = EQUIPMENT_BY_ID[def.recipe[0]];
  const b = EQUIPMENT_BY_ID[def.recipe[1]];
  if (!a || !b) return null;
  const na = lang === 'zh' ? a.cnName.replace(/^★\s*/, '') : a.name;
  const nb = lang === 'zh' ? b.cnName.replace(/^★\s*/, '') : b.name;
  return `${na} + ${nb}`;
}

export const UI_TEXT = {
  zh: {
    gameTitle: '以太回路',
    gameSub: 'AETHER CIRCUIT',
    topTag1: '局域网 4 人联机肉鸽',
    topTag2: 'Wi-Fi 实时同步',
    roomsActive: (n: number) => `${n} 个活跃房间`,
    connecting: '连接局域网中...',
    titlePitch: '三幕发条魔盒 · 4人局域网共斗。在 2×3 以太回路盘自由插拔 40 件合成装备与 80 枚增幅芯片。',
    enterArena: '开始游戏',
    lanLobby: '局域网大厅',
    wifiHost: '本机 Wi-Fi 地址',
    controlsHint: 'WASD 移动 · 鼠标瞄准射击 · Q / E / F / R 英雄技能 · 1 / 2 / 3 装备主动技 · 空格 闪避 · B 工坊 · P 暂停',
    chooseHeroBuild: '选择职业与流派构筑',
    starterBuildLabel: '开局流派',
    activeGearBadge: '主动技',
    passiveGearBadge: '被动',
    activeSlotEmpty: '无主动装',
    // Door Prize
    doorPrizeEyebrow: '开局圣物 · 三选一',
    doorPrizeTitle: '选择你的构筑基石',
    doorPrizeWaiting: '圣物已锁定，等待队友完成选择...',
    sharedRelic: '通用圣物',
    heroKeystone: '英雄专属',
    pickRelic: '抉择此圣物',
    // Forge & Shop
    forgeCleared: (stars: string) => `关卡突破 ${stars} · 战备工坊`,
    forgeTitle: '以太回路 · 战备工坊',
    nextStagePrefix: '下一关：',
    bossBadge: '首领战',
    goldLabel: '金币',
    readyCount: (r: number, t: number) => `已就绪 (${r}/${t})`,
    nextStageBtn: '进入下一关',
    closeBoard: '返回战斗 (B)',
    statDps: '秒伤',
    statAtk: '攻击',
    statCrit: '暴击',
    statCdr: '冷却',
    statArmor: '护甲',
    statEhp: '有效生命',
    hintDefault: '点击两格互换装备对齐导管 · 点击圆孔自由拔插芯片 · 悬停预览 +/- 属性变化',
    hintSwap: '点击另一格互换装备位置，悬停可预览导管与元素变化',
    hintSocket: '点击任意装备孔位即可零成本镶嵌芯片',
    hintTool: (name: string) => `请在 2×3 回路盘点击目标以使用【${name}】`,
    cancelSel: '取消选中',
    emptySlot: (n: number) => `空槽位 ${n}`,
    moveHere: (n: number) => `移至槽位 ${n}`,
    lockedSlot: '断舍离锁死',
    conduitsTitle: '导管共鸣',
    conduitsEmpty: '将 T2/T3 装备的金边接口对齐相邻格，激活跨系共鸣',
    elementalTitle: '元素回路共鸣',
    elementalEmpty: '相邻同系装备或芯片自动触发雷/冰/毒/火共鸣与双元素反应',
    elemVolt: '雷弧',
    elemFrost: '霜寒',
    elemVenom: '剧毒',
    elemPyro: '炽焰',
    elemReactionBadge: '反应',
    benchTitle: '芯片库 & 工具',
    benchEmpty: '点击已镶嵌芯片可免费拆下，或从右侧商店购买工具',
    shopTitle: '战备黑市',
    shopSub: (bans: number) => `8件货架 · 免费锁定 · 剩余禁用 ${bans} · 80%售出返还`,
    buyLife: (cost: number) => `+1 命 ${cost}G`,
    reroll: (cost: number) => `刷新 ${cost}G`,
    freeReroll: (n: number) => `免费刷新 (${n})`,
    filterAll: (n: number) => `全部 (${n})`,
    filterGear: (n: number) => `装备 (${n})`,
    filterChips: (n: number) => `芯片 (${n})`,
    guideBtn: '回路与价格表',
    guideTitle: '以太回路机制 & 构筑价格平衡表',
    guideTabCircuit: '回路与主动技说明',
    guideTabEconomy: '构筑价格平衡表',
    previewTitle: '实时属性与效果变化预览',
    previewNoStatDelta: '无直接面板增减（功能 / 机制变化）',
    shopEmpty: '货架已清空，点击刷新补货',
    buyBtn: (cost: number) => `${cost}G`,
    pin: '锁',
    pinned: '已锁',
    ban: '禁',
    pullTag: (m: number) => `×${m} 配方拉取`,
    autoCombine: '一键合成',
    upgradeMerge: '升星融合',
    toolBadge: '工坊工具',
    overclockBadge: '过载代价',
    hoverTipDefault: '悬停任意商品、芯片、槽位或出售按钮，实时预览 +/- 属性与共鸣变化',
    sellFor: (g: number) => `出售 +${g}G`,
    // HUD
    foesLeft: (n: number) => `残敌 ${n}`,
    overtime: '超时狂暴',
    armorLabel: '护甲',
    shellLabel: '护壳',
    shellBroken: '破壳易伤!',
    spotlightWarn: '请站在金色聚光灯内，躲避暗影重压！',
    dashLabel: '闪避',
    bloodLabel: '血铸',
    manaLabel: '法力',
    curseLabel: (n: number) => `诅咒 ${n}`,
    comboHitsLabel: '连击',
    comboStyleMelee: '近战连击',
    comboStyleRanged: '远程连击',
    comboStyleHybrid: '近远连携',
    comboAtkSpdBuff: (pct: number) => `+${pct}% 攻速`,
    comboNextHint: (need: number) => `再连 ${need} 击 +15% 攻速`,
    comboNoHitHint: '无伤维持',
    // Lobby
    leaveRoom: '离开房间',
    backTitle: '返回标题',
    lanRoom: (code: string) => `联机房间 ${code}`,
    lanLobbyTitle: '本地 Wi-Fi 联机大厅',
    copiedUrl: '已复制链接',
    callsign: '玩家代号',
    hostMatch: '创建局域网房间',
    players14: '1–4 人共斗',
    sessionName: '房间名称',
    diffTier: '难度阶梯',
    broadcastWifi: (port: number) => `局域网 Wi-Fi 广播 (UDP :${port})`,
    createBroadcast: '创建并广播联机房',
    createPrivate: '创建私密联机房',
    joinByCode: '输入房间号加入',
    joinBtn: '加入',
    discoveredTitle: '已发现的局域网房间',
    listeningUdp: (d: number, s: number) => `UDP 发现 :${d} · 低延迟同步 :${s}`,
    scanningWifi: '扫描中...',
    scanWifi: '扫描 Wi-Fi',
    noRooms: '当前局域网暂无广播房间，可在左侧创建或点击“扫描 Wi-Fi”。',
    udpWifiTag: 'UDP 局域网',
    localHostTag: '本机房间',
    fullBtn: '已满',
    selectAvatar: '选择英雄与徽记',
    sigilLabel: '徽记',
    broadcastingOn: (port: number) => `正在局域网广播 (UDP :${port})`,
    broadcastingOff: 'Wi-Fi 广播已暂停',
    bcastOnBtn: '广播中',
    bcastOffBtn: '已关广播',
    copyBtn: '复制',
    copiedBtn: '已复制',
    squadLabel: (c: number) => `联机小队 (${c}/4)`,
    readyProgress: (r: number, t: number) => `就绪 ${r}/${t}`,
    openSlot: (i: number) => `空位 ${i} · 等待同 Wi-Fi 队友加入`,
    youTag: '(你)',
    hostTag: '房主',
    hostReady: '房主就绪',
    readyYes: '已准备',
    readyNo: '未准备',
    matchDiff: (isHost: boolean) => `关卡难度${isHost ? '（房主可调）' : ''}`,
    chooseAvatar: '选择出战英雄',
    netFooter: '客户端预测 · 延迟补偿 · 30Hz 权威同步',
    readyUpBtn: '准备就绪',
    unreadyBtn: '已就绪 ✓（点击取消）',
    launchBtn: '全员出发',
    waitingReady: (r: number, t: number) => `等待队友准备 (${r}/${t})`,
    // Status modals
    pausedTitle: '战斗已暂停',
    victoryTitle: '傀儡主宰已击破',
    defeatTitle: '小队全员阵亡',
    victorySub: '你粉碎了科里奥克奇，征服了发条魔盒！',
    reachedSub: (s: string) => `止步于 ${s}`,
    stageStat: '进度',
    killsStat: '击杀',
    dmgStat: '总伤害',
    maxComboStat: '最高连击',
    resumeBtn: '继续战斗',
    playAgainBtn: '再来一局',
    tryAgainBtn: '重新挑战',
    restartBtn: '重开本局',
    returnTitleBtn: '返回主界面',
  },
  en: {
    gameTitle: 'AETHER CIRCUIT',
    gameSub: '以太回路',
    topTag1: '4P LAN Co-op Roguelite',
    topTag2: 'Real-Time Wi-Fi Sync',
    roomsActive: (n: number) => `${n} Active Room${n === 1 ? '' : 's'}`,
    connecting: 'Connecting...',
    titlePitch: 'Four-player local co-op roguelite across three clockwork acts. Wire 40 combinable items and 80 augment chips on a 2×3 circuit board.',
    enterArena: 'Enter Arena',
    lanLobby: 'LAN Lobby',
    wifiHost: 'Local Wi-Fi Host',
    controlsHint: 'WASD Move · Mouse Aim & Attack · Q / E / F / R Skills · 1 / 2 / 3 Active Gear · Space Dash · B Forge · P Pause',
    chooseHeroBuild: 'Choose Class & Starter Build',
    starterBuildLabel: 'Skill Build',
    activeGearBadge: 'ACTIVE',
    passiveGearBadge: 'PASSIVE',
    activeSlotEmpty: 'No Active',
    doorPrizeEyebrow: 'Opening Relic · Choose 1 of 3',
    doorPrizeTitle: 'Choose Your Build Keystone',
    doorPrizeWaiting: 'Relic locked in. Waiting for teammates...',
    sharedRelic: 'Shared Relic',
    heroKeystone: 'Hero Keystone',
    pickRelic: 'Claim Relic',
    forgeCleared: (stars: string) => `Cleared ${stars} · Circuit Forge`,
    forgeTitle: 'Aether Circuit · Forge & Shop',
    nextStagePrefix: 'Next: ',
    bossBadge: 'BOSS',
    goldLabel: 'Gold',
    readyCount: (r: number, t: number) => `Ready (${r}/${t})`,
    nextStageBtn: 'Next Stage',
    closeBoard: 'Back (B)',
    statDps: 'DPS',
    statAtk: 'ATK',
    statCrit: 'CRIT',
    statCdr: 'CDR',
    statArmor: 'ARM',
    statEhp: 'EHP',
    hintDefault: 'Click two slots to swap · Click sockets to pop chips · Hover anything for live +/- stat & effect diff',
    hintSwap: 'Click another slot to swap & preview conduit / elemental changes',
    hintSocket: 'Click any equipment socket to install chip freely',
    hintTool: (name: string) => `Click a target on the 2×3 board to apply ${name}`,
    cancelSel: 'Cancel',
    emptySlot: (n: number) => `Slot ${n}`,
    moveHere: (n: number) => `Move to ${n}`,
    lockedSlot: 'Locked (A63)',
    conduitsTitle: 'Conduit Links',
    conduitsEmpty: 'Align T2/T3 brass ports on adjacent slots to activate resonances',
    elementalTitle: 'Elemental Resonance',
    elementalEmpty: 'Place matching adjacent items or chips to spark Volt/Frost/Venom/Pyro synergies',
    elemVolt: 'Volt',
    elemFrost: 'Frost',
    elemVenom: 'Venom',
    elemPyro: 'Pyro',
    elemReactionBadge: 'Reaction',
    benchTitle: 'Chip Bench & Tools',
    benchEmpty: 'Click any socketed chip to unequip, or buy tools in the shop',
    shopTitle: 'Black Market Shop',
    shopSub: (bans: number) => `8 Offers · Free Pin · ${bans} Bans · 80% Refund`,
    buyLife: (cost: number) => `+1 Life ${cost}G`,
    reroll: (cost: number) => `Roll ${cost}G`,
    freeReroll: (n: number) => `FREE ROLL (${n})`,
    filterAll: (n: number) => `All (${n})`,
    filterGear: (n: number) => `Gear (${n})`,
    filterChips: (n: number) => `Chips (${n})`,
    guideBtn: 'Circuit & Price Guide',
    guideTitle: 'Circuit Mechanics & Build Economy Balance Sheet',
    guideTabCircuit: 'Circuit & Actives Guide',
    guideTabEconomy: 'Build & Price Balance Sheet',
    previewTitle: 'Live Stat (+/-) & Effect Preview',
    previewNoStatDelta: 'Utility / Mechanic change (no raw stat delta)',
    shopEmpty: 'Sold out! Click Roll to restock.',
    buyBtn: (cost: number) => `${cost}G`,
    pin: 'Pin',
    pinned: 'Pinned',
    ban: 'Ban',
    pullTag: (m: number) => `×${m} Pull`,
    autoCombine: 'Auto-Craft',
    upgradeMerge: 'Rank Up',
    toolBadge: 'Tool',
    overclockBadge: 'Overclock',
    hoverTipDefault: 'Hover any shop offer, chip, slot, or sell icon to preview live +/- stat & synergy changes',
    sellFor: (g: number) => `Sell +${g}G`,
    foesLeft: (n: number) => `Foes ${n}`,
    overtime: 'OVERTIME',
    armorLabel: 'ARM',
    shellLabel: 'SHELL',
    shellBroken: 'BROKEN!',
    spotlightWarn: 'Stay inside the golden spotlight to avoid shadow damage!',
    dashLabel: 'Dash',
    bloodLabel: 'BLOOD',
    manaLabel: 'MANA',
    curseLabel: (n: number) => `Curse ${n}`,
    comboHitsLabel: 'COMBO',
    comboStyleMelee: 'MELEE',
    comboStyleRanged: 'RANGED',
    comboStyleHybrid: 'HYBRID',
    comboAtkSpdBuff: (pct: number) => `+${pct}% ATK SPD`,
    comboNextHint: (need: number) => `${need} more for +15% SPD`,
    comboNoHitHint: 'No-Hit Buff',
    leaveRoom: 'Leave Room',
    backTitle: 'Title',
    lanRoom: (code: string) => `LAN Room ${code}`,
    lanLobbyTitle: 'Local Wi-Fi Lobby',
    copiedUrl: 'Copied URL',
    callsign: 'Player Callsign',
    hostMatch: 'Host LAN Match',
    players14: '1–4 Players',
    sessionName: 'Session Name',
    diffTier: 'Difficulty Tier',
    broadcastWifi: (port: number) => `Broadcast on Local Wi-Fi (UDP :${port})`,
    createBroadcast: 'Create & Broadcast LAN Room',
    createPrivate: 'Create Private LAN Room',
    joinByCode: 'Join by Room Code',
    joinBtn: 'Join',
    discoveredTitle: 'Discovered Local Wi-Fi Sessions',
    listeningUdp: (d: number, s: number) => `UDP Discovery :${d} · Sync :${s}`,
    scanningWifi: 'Scanning...',
    scanWifi: 'Scan Wi-Fi',
    noRooms: 'No active rooms broadcast on Wi-Fi yet. Host a match or click Scan Wi-Fi.',
    udpWifiTag: 'UDP Wi-Fi',
    localHostTag: 'Local Host',
    fullBtn: 'Full',
    selectAvatar: 'Select Avatar & Sigil',
    sigilLabel: 'Sigil',
    broadcastingOn: (port: number) => `Broadcasting on Wi-Fi (UDP :${port})`,
    broadcastingOff: 'Wi-Fi Broadcast Paused',
    bcastOnBtn: 'Broadcast ON',
    bcastOffBtn: 'Broadcast OFF',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    squadLabel: (c: number) => `Squad (${c}/4)`,
    readyProgress: (r: number, t: number) => `Ready ${r}/${t}`,
    openSlot: (i: number) => `Open Slot ${i} — Waiting for Wi-Fi teammate`,
    youTag: '(You)',
    hostTag: 'Host',
    hostReady: 'Host Ready',
    readyYes: 'Ready',
    readyNo: 'Not Ready',
    matchDiff: (isHost: boolean) => `Match Difficulty${isHost ? ' (Host)' : ''}`,
    chooseAvatar: 'Choose Your Avatar',
    netFooter: 'Client Prediction · Lag Compensation · 30Hz Sync',
    readyUpBtn: 'Ready Up',
    unreadyBtn: 'Ready ✓ (Unready)',
    launchBtn: 'Launch Expedition',
    waitingReady: (r: number, t: number) => `Waiting (${r}/${t})`,
    pausedTitle: 'Expedition Paused',
    victoryTitle: 'Sovereign Defeated',
    defeatTitle: 'Squad Fallen',
    victorySub: 'You shattered Koriokch and conquered the Clockwork Midway.',
    reachedSub: (s: string) => `Reached ${s}`,
    stageStat: 'Stage',
    killsStat: 'Kills',
    dmgStat: 'Damage',
    maxComboStat: 'Max Combo',
    resumeBtn: 'Resume',
    playAgainBtn: 'Play Again',
    tryAgainBtn: 'Try Again',
    restartBtn: 'Restart Run',
    returnTitleBtn: 'Return to Title',
  },
} as const;
