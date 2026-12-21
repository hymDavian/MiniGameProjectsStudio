// 仅战术、意图与阶段内容；波次时间、人数、基础属性仍只读原campaign配置。
const lane = (squad = 'keep', route = '') => ({ squad, route });
export const CHAPTER_TACTICS = [
 {id:1,opening:'商路整备',hint:'先带兵侦察前哨，英雄清兵，拆建筑交给部队；崖台只能走南坡，过泥沼会变慢。',waves:[
  {name:'试探商路',brief:'迟到援军沿商路向王城推进，别把守备全部抽空。',lanes:[lane()]},
  {name:'商路增援',brief:'第二批援军抵达，机动部队仍只执行你的点位命令。',lanes:[lane()]}]},
 {id:2,opening:'矿城分兵',hint:'部队占矿后才触发反扑；过河走浅滩，矿点和王城都要留兵。',waves:[
  {name:'抢矿反扑',brief:'抢矿队从矿区外围压上，另有一路袭击王城。',lanes:[lane()]},
  {name:'矿城夹击',brief:'最后一批反扑同时牵制两处；失守重置守矿计时。',lanes:[lane()]}]},
 {id:3,opening:'夜间侦察',hint:'浓雾视距不变。先让英雄带兵探路；林间泥沼与落石都要记清，未发现的敌点不能直接进攻。',waves:[
  {name:'林后试探',brief:'敌军先沿北侧林缘行军；树冠仍会阻断双方视线。',lanes:[lane('keep','north')]},
  {name:'夜间绕袭',brief:'后续来袭改走南线，守备不要跟英雄远离王城。',lanes:[lane('keep','south')]}]},
 {id:4,opening:'王城布防',hint:'守住190秒并击退三波；南北两路都会渡浅滩压上，拆寨不能提前结束。',waves:[
  {name:'北线试探',brief:'第一波由北线逼近王城，机动队可回援。',lanes:[lane('keep','north')]},
  {name:'南线突袭',brief:'第二波绕向南侧，别只守一条进城路线。',lanes:[lane('keep','south')]},
  {name:'两翼合围',brief:'末波南北分进；王城和救援集结点各有职责。',lanes:[lane('keep','north'),lane('keep','south')]}]},
 {id:5,opening:'断桥准备',hint:'木桥600耐久，70秒后敌军才开始拆桥；断桥后走南侧浅滩，急流谁都过不去。',waves:[
  {name:'桥头来袭',brief:'援军向桥头推进；桥一旦断裂，同批存活敌人也会改走浅滩。',lanes:[lane('keep','bridge')]},
  {name:'浅滩追击',brief:'后续援军依桥况选路；急流依旧任何兵种都不能通过。',lanes:[lane('keep','bridge')]}]},
 {id:6,opening:'双线开拓',hint:'北矿与南林场分开经营；过河可走中段浅滩或北面木桥，桥会被炸断。拆前哨后进攻主寨仍须你另行发令。',waves:[
  {name:'商路牵制',brief:'首波正面牵制王城。',lanes:[lane('keep','center')]},
  {name:'北矿反击',brief:'一路争夺已占矿点，另一路继续向王城施压。',lanes:[lane('keep','center'),lane('flank-mine','north')]},
  {name:'补给线夹击',brief:'来袭分指北矿、南林场与王城；未占或已失守的分点不会成为假目标。',lanes:[lane('flank-mine','north'),lane('flank-lumber','south'),lane('keep','center')]}]},
 {id:7,opening:'坡口争夺',hint:'主寨完整位于高地；部队走南坡，英雄仍可用原冲刺越崖；坡下浅滩在河正中。',waves:[
  {name:'下坡试探',brief:'首波从主寨南坡下行。抢高地不等于王城安全。',lanes:[lane('keep','high')]},
  {name:'坡口反扑',brief:'敌军分兵攻击已占关隘与王城，保护坡口接应部队。',lanes:[lane('flank-pass','high'),lane('keep','high')]},
  {name:'高地反攻',brief:'最后援军仍要穿过坡口；可以依高打低，但别低地硬顶。',lanes:[lane('flank-pass','high'),lane('keep','high')]}]},
 {id:8,opening:'铁壁破阵',hint:'敌兵沿原重甲倍率加强；北桥、南浅滩、西崖台与林场外矿构成几条线。',waves:[
  {name:'重甲探路',brief:'首波从南侧浅滩接近。',lanes:[lane('keep','center')]},
  {name:'截断伐木',brief:'敌军分队转向已占林场，另一队正面压城。',lanes:[lane('flank-lumber','south'),lane('keep','center')]},
  {name:'矿林合围',brief:'矿点与林场同时受压，按你的分点额度补足守备。',lanes:[lane('flank-mine','north'),lane('flank-lumber','south'),lane('keep','center')]},
  {name:'铁壁强攻',brief:'末波以王城为主攻方向，并保留林场牵制队。',lanes:[lane('keep','center'),lane('keep','center'),lane('flank-lumber','south')]}]},
 {id:9,opening:'王庭会战',hint:'前哨、主寨分开指挥；南坡与西坡两道斜坡可上高地，击败第四波真实敌将并摧毁主寨才算胜利。',waves:[
  {name:'王庭前锋',brief:'前锋沿南坡向王城推进。',lanes:[lane('keep','center')]},
  {name:'侧翼争夺',brief:'分队攻击已占矿点与关隘，逼你兼顾推进和回防。',lanes:[lane('flank-mine','north'),lane('flank-pass','high'),lane('keep','center')]},
  {name:'三线压境',brief:'矿点、林场与王城分别受压；失守后敌军会转向王城。',lanes:[lane('flank-mine','north'),lane('flank-lumber','south'),lane('keep','center')]},
  {name:'敌将出阵',brief:'末波敌将带队下坡。先拆主寨也不能跳过敌将。',lanes:[lane('keep','center'),lane('flank-pass','high'),lane('keep','center')]}]}
];
export function chapterTactic(id) { return CHAPTER_TACTICS.find(item => item.id === id) || CHAPTER_TACTICS[0]; }
export function waveTactic(id, index) { const rule=chapterTactic(id); return rule.waves[index] || rule.waves[rule.waves.length-1]; }
