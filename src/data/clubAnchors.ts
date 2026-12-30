/**
 * REQ-C3: real-world staff anchors for top-flight clubs.
 *
 * Public facts: chairmen/presidents, head coaches and sporting directors
 * in post during 2025/26, carried into the game's 2026/27 world (same
 * convention as the A5 squad anchoring). Fictional-name mode replaces
 * these at display time; stored names stay real.
 */

export interface AnchoredPerson {
  name: string;
  englishName: string;
  nationality: string;
  age?: number;
}

export interface ClubAnchor {
  chairman?: AnchoredPerson;
  manager?: AnchoredPerson;
  director?: AnchoredPerson;
  /** Real past managers (name + tenure) for the club history page. */
  pastManagers?: Array<{ name: string; englishName: string; tenure: string }>;
}

export const CLUB_ANCHORS: Record<string, ClubAnchor> = {
  // ---- Premier League ----
  arsenal: {
    chairman: { name: '斯坦·克伦克', englishName: 'Stan Kroenke', nationality: '美国' },
    manager: { name: '米克尔·阿尔特塔', englishName: 'Mikel Arteta', nationality: '西班牙', age: 44 },
    director: { name: '安德烈亚·贝尔塔', englishName: 'Andrea Berta', nationality: '意大利' },
    pastManagers: [
      { name: '阿尔塞纳·温格', englishName: 'Arsene Wenger', tenure: '1996–2018' },
      { name: '乔治·格拉汉姆', englishName: 'George Graham', tenure: '1986–1995' },
      { name: '赫伯特·查普曼', englishName: 'Herbert Chapman', tenure: '1925–1934' }
    ]
  },
  man_city: {
    chairman: { name: '哈勒敦·阿尔穆巴拉克', englishName: 'Khaldoon Al Mubarak', nationality: '阿联酋' },
    manager: { name: '佩普·瓜迪奥拉', englishName: 'Pep Guardiola', nationality: '西班牙', age: 55 },
    director: { name: '乌戈·维亚纳', englishName: 'Hugo Viana', nationality: '葡萄牙' },
    pastManagers: [
      { name: '罗伯托·曼奇尼', englishName: 'Roberto Mancini', tenure: '2009–2013' },
      { name: '曼努埃尔·佩莱格里尼', englishName: 'Manuel Pellegrini', tenure: '2013–2016' },
      { name: '乔·默瑟', englishName: 'Joe Mercer', tenure: '1965–1971' }
    ]
  },
  liverpool: {
    chairman: { name: '汤姆·沃纳', englishName: 'Tom Werner', nationality: '美国' },
    manager: { name: '阿尔内·斯洛特', englishName: 'Arne Slot', nationality: '荷兰', age: 47 },
    director: { name: '理查德·休斯', englishName: 'Richard Hughes', nationality: '英格兰' },
    pastManagers: [
      { name: '尤尔根·克洛普', englishName: 'Jurgen Klopp', tenure: '2015–2024' },
      { name: '鲍勃·佩斯利', englishName: 'Bob Paisley', tenure: '1974–1983' },
      { name: '比尔·香克利', englishName: 'Bill Shankly', tenure: '1959–1974' }
    ]
  },
  chelsea: {
    chairman: { name: '托德·伯利', englishName: 'Todd Boehly', nationality: '美国' },
    manager: { name: '恩佐·马雷斯卡', englishName: 'Enzo Maresca', nationality: '意大利', age: 46 },
    pastManagers: [
      { name: '何塞·穆里尼奥', englishName: 'Jose Mourinho', tenure: '2004–2007 / 2013–2015' },
      { name: '卡洛·安切洛蒂', englishName: 'Carlo Ancelotti', tenure: '2009–2011' },
      { name: '托马斯·图赫尔', englishName: 'Thomas Tuchel', tenure: '2021–2022' }
    ]
  },
  man_utd: {
    chairman: { name: '乔尔·格雷泽', englishName: 'Joel Glazer', nationality: '美国' },
    manager: { name: '鲁本·阿莫林', englishName: 'Ruben Amorim', nationality: '葡萄牙', age: 41 },
    director: { name: '杰森·威尔科克斯', englishName: 'Jason Wilcox', nationality: '英格兰' },
    pastManagers: [
      { name: '亚历克斯·弗格森', englishName: 'Alex Ferguson', tenure: '1986–2013' },
      { name: '马特·巴斯比', englishName: 'Matt Busby', tenure: '1945–1969' },
      { name: '何塞·穆里尼奥', englishName: 'Jose Mourinho', tenure: '2016–2018' }
    ]
  },
  tottenham: {
    chairman: { name: '彼得·查林顿', englishName: 'Peter Charrington', nationality: '英格兰' },
    manager: { name: '托马斯·弗兰克', englishName: 'Thomas Frank', nationality: '丹麦', age: 52 },
    pastManagers: [
      { name: '毛里西奥·波切蒂诺', englishName: 'Mauricio Pochettino', tenure: '2014–2019' },
      { name: '比尔·尼克尔森', englishName: 'Bill Nicholson', tenure: '1958–1974' }
    ]
  },
  newcastle: {
    chairman: { name: '亚西尔·鲁马扬', englishName: 'Yasir Al-Rumayyan', nationality: '沙特阿拉伯' },
    manager: { name: '埃迪·豪', englishName: 'Eddie Howe', nationality: '英格兰', age: 48 },
    director: { name: '罗斯·威尔逊', englishName: 'Ross Wilson', nationality: '苏格兰' }
  },
  aston_villa: {
    chairman: { name: '纳赛夫·萨维里斯', englishName: 'Nassef Sawiris', nationality: '埃及' },
    manager: { name: '乌奈·埃梅里', englishName: 'Unai Emery', nationality: '西班牙', age: 54 },
    director: { name: '罗伯托·奥拉贝', englishName: 'Roberto Olabe', nationality: '西班牙' }
  },
  brighton: {
    chairman: { name: '托尼·布鲁姆', englishName: 'Tony Bloom', nationality: '英格兰' },
    manager: { name: '法比安·许尔策勒', englishName: 'Fabian Hurzeler', nationality: '德国', age: 33 }
  },
  brentford: {
    chairman: { name: '马修·贝纳姆', englishName: 'Matthew Benham', nationality: '英格兰' },
    manager: { name: '基思·安德鲁斯', englishName: 'Keith Andrews', nationality: '爱尔兰', age: 45 },
    director: { name: '菲尔·贾尔斯', englishName: 'Phil Giles', nationality: '英格兰' }
  },
  everton: {
    chairman: { name: '马克·沃茨', englishName: 'Marc Watts', nationality: '美国' },
    manager: { name: '大卫·莫耶斯', englishName: 'David Moyes', nationality: '苏格兰', age: 62 }
  },
  nottingham_forest: {
    chairman: { name: '埃万盖洛斯·马里纳基斯', englishName: 'Evangelos Marinakis', nationality: '希腊' },
    manager: { name: '肖恩·戴奇', englishName: 'Sean Dyche', nationality: '英格兰', age: 54 },
    director: { name: '埃杜·加斯帕尔', englishName: 'Edu Gaspar', nationality: '巴西' }
  },
  fulham: {
    chairman: { name: '沙希德·汗', englishName: 'Shahid Khan', nationality: '美国' },
    manager: { name: '马尔科·席尔瓦', englishName: 'Marco Silva', nationality: '葡萄牙', age: 48 },
    director: { name: '托尼·汗', englishName: 'Tony Khan', nationality: '美国' }
  },
  crystal_palace: {
    chairman: { name: '史蒂夫·帕里什', englishName: 'Steve Parish', nationality: '英格兰' },
    manager: { name: '奥利弗·格拉斯纳', englishName: 'Oliver Glasner', nationality: '奥地利', age: 51 },
    director: { name: '马特·霍布斯', englishName: 'Matt Hobbs', nationality: '英格兰' }
  },
  bournemouth: {
    chairman: { name: '比尔·弗利', englishName: 'Bill Foley', nationality: '美国' },
    manager: { name: '安多尼·伊劳拉', englishName: 'Andoni Iraola', nationality: '西班牙', age: 43 },
    director: { name: '西蒙·弗朗西斯', englishName: 'Simon Francis', nationality: '英格兰' }
  },
  leeds: {
    chairman: { name: '帕拉格·马拉特', englishName: 'Paraag Marathe', nationality: '美国' },
    manager: { name: '丹尼尔·法尔克', englishName: 'Daniel Farke', nationality: '德国', age: 49 }
  },
  sunderland: {
    chairman: { name: '基里尔·路易-德雷福斯', englishName: 'Kyril Louis-Dreyfus', nationality: '法国' },
    manager: { name: '雷吉斯·勒布里斯', englishName: 'Regis Le Bris', nationality: '法国', age: 50 },
    director: { name: '克里斯蒂安·斯皮克曼', englishName: 'Kristjaan Speakman', nationality: '英格兰' }
  },
  // ---- La Liga ----
  real_madrid: {
    chairman: { name: '弗洛伦蒂诺·佩雷斯', englishName: 'Florentino Perez', nationality: '西班牙' },
    manager: { name: '哈维·阿隆索', englishName: 'Xabi Alonso', nationality: '西班牙', age: 44 },
    pastManagers: [
      { name: '卡洛·安切洛蒂', englishName: 'Carlo Ancelotti', tenure: '2013–2015 / 2021–2025' },
      { name: '齐内丁·齐达内', englishName: 'Zinedine Zidane', tenure: '2016–2018 / 2019–2021' },
      { name: '何塞·穆里尼奥', englishName: 'Jose Mourinho', tenure: '2010–2013' }
    ]
  },
  barcelona: {
    chairman: { name: '琼·拉波尔塔', englishName: 'Joan Laporta', nationality: '西班牙' },
    manager: { name: '汉斯-迪特·弗利克', englishName: 'Hansi Flick', nationality: '德国', age: 61 },
    director: { name: '德科', englishName: 'Deco', nationality: '葡萄牙' },
    pastManagers: [
      { name: '佩普·瓜迪奥拉', englishName: 'Pep Guardiola', tenure: '2008–2012' },
      { name: '约翰·克鲁伊夫', englishName: 'Johan Cruyff', tenure: '1988–1996' },
      { name: '路易斯·恩里克', englishName: 'Luis Enrique', tenure: '2014–2017' }
    ]
  },
  atletico: {
    chairman: { name: '恩里克·塞雷佐', englishName: 'Enrique Cerezo', nationality: '西班牙' },
    manager: { name: '迭戈·西蒙尼', englishName: 'Diego Simeone', nationality: '阿根廷', age: 56 },
    director: { name: '卡洛斯·布塞罗', englishName: 'Carlos Bucero', nationality: '西班牙' },
    pastManagers: [
      { name: '路易斯·阿拉贡内斯', englishName: 'Luis Aragones', tenure: '1974–1980 / 2001–2003' }
    ]
  },
  athletic_bilbao: {
    chairman: { name: '琼·乌里亚特', englishName: 'Jon Uriarte', nationality: '西班牙' },
    manager: { name: '埃内斯托·巴尔韦德', englishName: 'Ernesto Valverde', nationality: '西班牙', age: 62 }
  },
  real_sociedad: {
    chairman: { name: '霍金·阿佩里拜', englishName: 'Jokin Aperribay', nationality: '西班牙' },
    manager: { name: '塞尔吉奥·弗朗西斯科', englishName: 'Sergio Francisco', nationality: '西班牙', age: 46 },
    director: { name: '埃里克·布雷托斯', englishName: 'Erik Bretos', nationality: '西班牙' }
  },
  villarreal: {
    chairman: { name: '费尔南多·罗伊格', englishName: 'Fernando Roig', nationality: '西班牙' },
    manager: { name: '马塞利诺', englishName: 'Marcelino', nationality: '西班牙', age: 60 }
  },
  real_betis: {
    chairman: { name: '安赫尔·阿罗', englishName: 'Angel Haro', nationality: '西班牙' },
    manager: { name: '曼努埃尔·佩莱格里尼', englishName: 'Manuel Pellegrini', nationality: '智利', age: 72 }
  },
  sevilla: {
    chairman: { name: '何塞·马里亚·德尔尼多', englishName: 'Jose Maria del Nido Carrasco', nationality: '西班牙' },
    manager: { name: '马蒂亚斯·阿尔梅达', englishName: 'Matias Almeyda', nationality: '阿根廷', age: 52 }
  },
  valencia: {
    chairman: { name: '彼得·林', englishName: 'Peter Lim', nationality: '新加坡' },
    manager: { name: '卡洛斯·科尔贝兰', englishName: 'Carlos Corberan', nationality: '西班牙', age: 43 }
  },
  girona: {
    chairman: { name: '德尔菲·赫利', englishName: 'Delfi Geli', nationality: '西班牙' },
    manager: { name: '米切尔', englishName: 'Michel', nationality: '西班牙', age: 50 },
    director: { name: '基克·卡塞尔', englishName: 'Quique Carcel', nationality: '西班牙' }
  },
  // ---- Serie A ----
  inter: {
    chairman: { name: '朱塞佩·马洛塔', englishName: 'Giuseppe Marotta', nationality: '意大利' },
    manager: { name: '克里斯蒂安·齐沃', englishName: 'Cristian Chivu', nationality: '罗马尼亚', age: 45 },
    director: { name: '皮耶罗·奥西利奥', englishName: 'Piero Ausilio', nationality: '意大利' },
    pastManagers: [
      { name: '何塞·穆里尼奥', englishName: 'Jose Mourinho', tenure: '2008–2010' },
      { name: '西蒙尼·因扎吉', englishName: 'Simone Inzaghi', tenure: '2021–2025' },
      { name: '埃莱尼奥·埃雷拉', englishName: 'Helenio Herrera', tenure: '1960–1968' }
    ]
  },
  ac_milan: {
    chairman: { name: '保罗·斯卡罗尼', englishName: 'Paolo Scaroni', nationality: '意大利' },
    manager: { name: '马西米利亚诺·阿莱格里', englishName: 'Massimiliano Allegri', nationality: '意大利', age: 58 },
    director: { name: '伊格利·塔雷', englishName: 'Igli Tare', nationality: '阿尔巴尼亚' },
    pastManagers: [
      { name: '阿里戈·萨基', englishName: 'Arrigo Sacchi', tenure: '1987–1991' },
      { name: '法比奥·卡佩罗', englishName: 'Fabio Capello', tenure: '1991–1996' },
      { name: '卡洛·安切洛蒂', englishName: 'Carlo Ancelotti', tenure: '2001–2009' }
    ]
  },
  juventus: {
    chairman: { name: '詹卢卡·费雷罗', englishName: 'Gianluca Ferrero', nationality: '意大利' },
    manager: { name: '卢恰诺·斯帕莱蒂', englishName: 'Luciano Spalletti', nationality: '意大利', age: 67 },
    director: { name: '达米安·科莫利', englishName: 'Damien Comolli', nationality: '法国' },
    pastManagers: [
      { name: '马尔切洛·里皮', englishName: 'Marcello Lippi', tenure: '1994–1999 / 2001–2004' },
      { name: '马西米利亚诺·阿莱格里', englishName: 'Massimiliano Allegri', tenure: '2014–2019 / 2021–2024' },
      { name: '乔瓦尼·特拉帕托尼', englishName: 'Giovanni Trapattoni', tenure: '1976–1986' }
    ]
  },
  napoli: {
    chairman: { name: '奥雷利奥·德劳伦蒂斯', englishName: 'Aurelio De Laurentiis', nationality: '意大利' },
    manager: { name: '安东尼奥·孔蒂', englishName: 'Antonio Conte', nationality: '意大利', age: 56 },
    director: { name: '乔瓦尼·曼纳', englishName: 'Giovanni Manna', nationality: '意大利' }
  },
  roma: {
    chairman: { name: '丹·弗里德金', englishName: 'Dan Friedkin', nationality: '美国' },
    manager: { name: '詹皮耶罗·加斯佩里尼', englishName: 'Gian Piero Gasperini', nationality: '意大利', age: 68 },
    director: { name: '弗雷德里克·马萨拉', englishName: 'Frederic Massara', nationality: '意大利' }
  },
  lazio: {
    chairman: { name: '克劳迪奥·洛蒂托', englishName: 'Claudio Lotito', nationality: '意大利' },
    manager: { name: '毛里齐奥·萨里', englishName: 'Maurizio Sarri', nationality: '意大利', age: 67 }
  },
  atalanta: {
    chairman: { name: '安东尼奥·佩尔卡西', englishName: 'Antonio Percassi', nationality: '意大利' },
    manager: { name: '拉斐尔·帕拉迪诺', englishName: 'Raffaele Palladino', nationality: '意大利', age: 41 }
  },
  bologna: {
    chairman: { name: '乔伊·萨普托', englishName: 'Joey Saputo', nationality: '加拿大' },
    manager: { name: '温琴佐·伊塔利亚诺', englishName: 'Vincenzo Italiano', nationality: '意大利', age: 48 },
    director: { name: '乔瓦尼·萨尔托里', englishName: 'Giovanni Sartori', nationality: '意大利' }
  },
  fiorentina: {
    chairman: { name: '罗科·科米索', englishName: 'Rocco Commisso', nationality: '美国' },
    manager: { name: '保罗·瓦诺利', englishName: 'Paolo Vanoli', nationality: '意大利', age: 53 }
  },
  como: {
    chairman: { name: '米尔万·苏瓦尔索', englishName: 'Mirwan Suwarso', nationality: '印度尼西亚' },
    manager: { name: '塞斯克·法布雷加斯', englishName: 'Cesc Fabregas', nationality: '西班牙', age: 39 }
  },
  // ---- Bundesliga ----
  bayern: {
    chairman: { name: '赫伯特·海纳', englishName: 'Herbert Hainer', nationality: '德国' },
    manager: { name: '文森特·孔帕尼', englishName: 'Vincent Kompany', nationality: '比利时', age: 40 },
    director: { name: '克里斯托夫·弗罗因德', englishName: 'Christoph Freund', nationality: '奥地利' },
    pastManagers: [
      { name: '佩普·瓜迪奥拉', englishName: 'Pep Guardiola', tenure: '2013–2016' },
      { name: '尤普·海因克斯', englishName: 'Jupp Heynckes', tenure: '1987–1991 / 2011–2013' },
      { name: '汉斯-迪特·弗利克', englishName: 'Hansi Flick', tenure: '2019–2021' }
    ]
  },
  dortmund: {
    chairman: { name: '莱因霍尔德·卢诺', englishName: 'Reinhold Lunow', nationality: '德国' },
    manager: { name: '尼科·科瓦奇', englishName: 'Niko Kovac', nationality: '克罗地亚', age: 54 },
    director: { name: '塞巴斯蒂安·凯尔', englishName: 'Sebastian Kehl', nationality: '德国' },
    pastManagers: [
      { name: '尤尔根·克洛普', englishName: 'Jurgen Klopp', tenure: '2008–2015' },
      { name: '奥特马·希茨菲尔德', englishName: 'Ottmar Hitzfeld', tenure: '1991–1997' }
    ]
  },
  leverkusen: {
    chairman: { name: '费尔南多·卡罗', englishName: 'Fernando Carro', nationality: '西班牙' },
    manager: { name: '卡斯佩尔·尤尔曼', englishName: 'Kasper Hjulmand', nationality: '丹麦', age: 53 },
    director: { name: '西蒙·罗尔费斯', englishName: 'Simon Rolfes', nationality: '德国' }
  },
  rb_leipzig: {
    chairman: { name: '奥利弗·明茨拉夫', englishName: 'Oliver Mintzlaff', nationality: '德国' },
    manager: { name: '奥勒·维尔纳', englishName: 'Ole Werner', nationality: '德国', age: 37 },
    director: { name: '马塞尔·舍费尔', englishName: 'Marcel Schafer', nationality: '德国' }
  },
  stuttgart: {
    chairman: { name: '迪特马尔·阿尔盖尔', englishName: 'Dietmar Allgaier', nationality: '德国' },
    manager: { name: '塞巴斯蒂安·赫内斯', englishName: 'Sebastian Hoeness', nationality: '德国', age: 43 },
    director: { name: '法比安·沃尔格穆特', englishName: 'Fabian Wohlgemuth', nationality: '德国' }
  },
  frankfurt: {
    chairman: { name: '马蒂亚斯·贝克', englishName: 'Mathias Beck', nationality: '德国' },
    manager: { name: '迪诺·托普穆勒', englishName: 'Dino Toppmoller', nationality: '德国', age: 45 },
    director: { name: '马库斯·克勒舍', englishName: 'Markus Krosche', nationality: '德国' }
  },
  gladbach: {
    chairman: { name: '赖纳·邦霍夫', englishName: 'Rainer Bonhof', nationality: '德国' },
    manager: { name: '欧根·波兰斯基', englishName: 'Eugen Polanski', nationality: '德国', age: 39 },
    pastManagers: [
      { name: '亨内斯·魏斯韦勒', englishName: 'Hennes Weisweiler', tenure: '1964–1975' }
    ]
  },
  // ---- Ligue 1 ----
  psg: {
    chairman: { name: '纳赛尔·阿尔赫莱菲', englishName: 'Nasser Al-Khelaifi', nationality: '卡塔尔' },
    manager: { name: '路易斯·恩里克', englishName: 'Luis Enrique', nationality: '西班牙', age: 55 },
    director: { name: '路易斯·坎波斯', englishName: 'Luis Campos', nationality: '葡萄牙' },
    pastManagers: [
      { name: '洛朗·布兰', englishName: 'Laurent Blanc', tenure: '2013–2016' },
      { name: '托马斯·图赫尔', englishName: 'Thomas Tuchel', tenure: '2018–2020' }
    ]
  },
  marseille: {
    chairman: { name: '巴勃罗·朗戈里亚', englishName: 'Pablo Longoria', nationality: '西班牙' },
    manager: { name: '罗伯托·德泽尔比', englishName: 'Roberto De Zerbi', nationality: '意大利', age: 46 },
    director: { name: '梅赫迪·贝纳蒂亚', englishName: 'Medhi Benatia', nationality: '摩洛哥' }
  },
  monaco: {
    chairman: { name: '德米特里·雷博诺夫列夫', englishName: 'Dmitry Rybolovlev', nationality: '俄罗斯' },
    manager: { name: '塞巴斯蒂安·波科尼奥利', englishName: 'Sebastien Pocognoli', nationality: '比利时', age: 38 },
    director: { name: '蒂亚戈·斯库罗', englishName: 'Thiago Scuro', nationality: '巴西' }
  },
  lille: {
    chairman: { name: '奥利维耶·莱唐', englishName: 'Olivier Letang', nationality: '法国' },
    manager: { name: '布鲁诺·热内西奥', englishName: 'Bruno Genesio', nationality: '法国', age: 59 }
  },
  lyon: {
    chairman: { name: '米歇尔·康', englishName: 'Michele Kang', nationality: '美国' },
    manager: { name: '保罗·丰塞卡', englishName: 'Paulo Fonseca', nationality: '葡萄牙', age: 52 },
    director: { name: '马蒂厄·路易-让', englishName: 'Matthieu Louis-Jean', nationality: '法国' }
  },
  nice: {
    chairman: { name: '让-皮埃尔·里维埃', englishName: 'Jean-Pierre Rivere', nationality: '法国' },
    manager: { name: '弗兰克·海瑟', englishName: 'Franck Haise', nationality: '法国', age: 54 }
  },
  lens: {
    chairman: { name: '约瑟夫·乌古尔良', englishName: 'Joseph Oughourlian', nationality: '法国' },
    manager: { name: '皮埃尔·萨热', englishName: 'Pierre Sage', nationality: '法国', age: 46 }
  },
  rennes: {
    chairman: { name: '阿尔诺·普伊勒', englishName: 'Arnaud Pouille', nationality: '法国' },
    manager: { name: '哈比卜·贝耶', englishName: 'Habib Beye', nationality: '塞内加尔', age: 48 }
  },
  // ---- Eredivisie ----
  ajax: {
    chairman: { name: '梅农·盖伦', englishName: 'Menno Geelen', nationality: '荷兰' },
    manager: { name: '弗雷德·格里姆', englishName: 'Fred Grim', nationality: '荷兰', age: 60 },
    director: { name: '阿莱克斯·克罗斯', englishName: 'Alex Kroes', nationality: '荷兰' },
    pastManagers: [
      { name: '里努斯·米歇尔斯', englishName: 'Rinus Michels', tenure: '1965–1971 / 1975–1976' },
      { name: '路易斯·范加尔', englishName: 'Louis van Gaal', tenure: '1991–1997' },
      { name: '埃里克·滕哈格', englishName: 'Erik ten Hag', tenure: '2017–2022' }
    ]
  },
  psv: {
    chairman: { name: '马塞尔·布兰兹', englishName: 'Marcel Brands', nationality: '荷兰' },
    manager: { name: '彼得·博斯', englishName: 'Peter Bosz', nationality: '荷兰', age: 62 },
    director: { name: '埃内斯特·斯图尔特', englishName: 'Earnest Stewart', nationality: '美国' },
    pastManagers: [
      { name: '胡斯·希丁克', englishName: 'Guus Hiddink', tenure: '1987–1990 / 2002–2006' }
    ]
  },
  feyenoord: {
    chairman: { name: '丹尼斯·特克勒塞', englishName: 'Dennis te Kloese', nationality: '荷兰' },
    manager: { name: '罗宾·范佩西', englishName: 'Robin van Persie', nationality: '荷兰', age: 42 }
  },
  az_alkmaar: {
    chairman: { name: '勒内·内伦', englishName: 'Rene Neelissen', nationality: '荷兰' },
    manager: { name: '马滕·马腾斯', englishName: 'Maarten Martens', nationality: '比利时', age: 41 },
    director: { name: '马克斯·惠伯茨', englishName: 'Max Huiberts', nationality: '荷兰' }
  },
  utrecht: {
    chairman: { name: '弗兰斯·范塞乌梅伦', englishName: 'Frans van Seumeren', nationality: '荷兰' },
    manager: { name: '罗恩·扬斯', englishName: 'Ron Jans', nationality: '荷兰', age: 67 },
    director: { name: '约尔迪·祖伊达姆', englishName: 'Jordy Zuidam', nationality: '荷兰' }
  },
  twente: {
    manager: { name: '约翰·范登布罗姆', englishName: 'John van den Brom', nationality: '荷兰', age: 59 },
    director: { name: '扬·斯特鲁尔', englishName: 'Jan Streuer', nationality: '荷兰' }
  },
  // ---- Primeira Liga ----
  benfica: {
    chairman: { name: '鲁伊·科斯塔', englishName: 'Rui Costa', nationality: '葡萄牙' },
    manager: { name: '何塞·穆里尼奥', englishName: 'Jose Mourinho', nationality: '葡萄牙', age: 63 },
    pastManagers: [
      { name: '贝拉·古特曼', englishName: 'Bela Guttmann', tenure: '1959–1962' },
      { name: '若热·热苏斯', englishName: 'Jorge Jesus', tenure: '2009–2015 / 2020–2021' }
    ]
  },
  sporting_cp: {
    chairman: { name: '弗雷德里科·瓦兰达斯', englishName: 'Frederico Varandas', nationality: '葡萄牙' },
    manager: { name: '鲁伊·博尔热斯', englishName: 'Rui Borges', nationality: '葡萄牙', age: 44 },
    director: { name: '贝尔纳多·帕尔梅罗', englishName: 'Bernardo Palmeiro', nationality: '葡萄牙' }
  },
  porto: {
    chairman: { name: '安德烈·维拉斯-博阿斯', englishName: 'Andre Villas-Boas', nationality: '葡萄牙' },
    manager: { name: '弗朗切斯科·法里奥利', englishName: 'Francesco Farioli', nationality: '意大利', age: 36 },
    director: { name: '安多尼·苏比萨雷塔', englishName: 'Andoni Zubizarreta', nationality: '西班牙' },
    pastManagers: [
      { name: '何塞·穆里尼奥', englishName: 'Jose Mourinho', tenure: '2002–2004' },
      { name: '塞尔吉奥·孔塞桑', englishName: 'Sergio Conceicao', tenure: '2017–2024' }
    ]
  },
  braga: {
    chairman: { name: '安东尼奥·萨尔瓦多', englishName: 'Antonio Salvador', nationality: '葡萄牙' },
    manager: { name: '卡洛斯·维森斯', englishName: 'Carlos Vicens', nationality: '西班牙', age: 43 }
  }
};
