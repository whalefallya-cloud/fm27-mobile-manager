import type { RealPlayerSeed } from './types';
import type { DetailedRole, Position } from '../../types/game';

/**
 * REQ-A5 真实阵容锚定 — Premier League squad supplement.
 *
 * The curated seeds in england.ts only carried full squads for the biggest
 * clubs; mid/lower Premier League clubs had 0–11 named real players and the
 * rest of the first team was invented at new-game time. This supplement adds
 * the remaining real senior squads (2025/26 squads carried into the game's
 * 2026/27 world, respecting departures already encoded in england.ts, e.g.
 * Guimarães→Arsenal, Guéhi/Semenyo→Man City, Tonali→Tottenham) so every
 * Premier League club starts with ≥22 anchored real players and generated
 * players only fill youth / lower-league depth.
 *
 * Tuple: [中文名, englishName, pos, primaryRole, age(2026), 国籍, CA, 号码, foot?]
 * CA/age are curated estimates on the same scale as england.ts; anchoring
 * (worldGenerator) makes them identical on every new game.
 */
type Row = [string, string, Position, DetailedRole, number, string, number, number, ('L' | 'R')?];

const rows = (list: Row[]): RealPlayerSeed[] =>
  list.map(([name, englishName, pos, primaryRole, age, nat, ca, num, foot]) => ({
    name, englishName, pos, primaryRole, age, nat, ca, num, foot
  }));

export const PREMIER_LEAGUE_SUPPLEMENT: Record<string, RealPlayerSeed[]> = {
  newcastle: rows([
    ['基兰·特里皮尔', 'Kieran Trippier', 'DEF', 'RB', 36, '英格兰', 148, 15],
    ['埃米尔·克拉夫特', 'Emil Krafth', 'DEF', 'RB', 32, '瑞典', 140, 17],
    ['贾马尔·拉塞尔斯', 'Jamaal Lascelles', 'DEF', 'CB', 32, '英格兰', 140, 6],
    ['雅各布·墨菲', 'Jacob Murphy', 'FWD', 'RW', 31, '英格兰', 146, 23],
    ['威廉·奥苏拉', 'William Osula', 'FWD', 'ST', 23, '丹麦', 140, 19]
  ]),
  tottenham: rows([
    ['帕普·马塔尔·萨尔', 'Pape Matar Sarr', 'MID', 'CM', 24, '塞内加尔', 150, 29],
    ['本·戴维斯', 'Ben Davies', 'DEF', 'LB', 33, '威尔士', 140, 33, 'L'],
    ['理查利森', 'Richarlison', 'FWD', 'ST', 29, '巴西', 150, 9]
  ]),
  aston_villa: rows([
    ['泰隆·明斯', 'Tyrone Mings', 'DEF', 'CB', 33, '英格兰', 146, 5],
    ['罗斯·巴克利', 'Ross Barkley', 'MID', 'CM', 32, '英格兰', 142, 6],
    ['莱昂·贝利', 'Leon Bailey', 'FWD', 'RW', 29, '牙买加', 148, 31, 'L'],
    ['埃文·盖桑', 'Evann Guessand', 'FWD', 'ST', 25, '科特迪瓦', 146, 20]
  ]),
  brighton: rows([
    ['杰森·斯蒂尔', 'Jason Steele', 'GK', 'GK', 36, '英格兰', 136, 23],
    ['约埃尔·费尔特曼', 'Joël Veltman', 'DEF', 'RB', 34, '荷兰', 142, 34],
    ['亚当·韦伯斯特', 'Adam Webster', 'DEF', 'CB', 31, '英格兰', 140, 15],
    ['伊戈尔·胡里奥', 'Igor Julio', 'DEF', 'CB', 28, '巴西', 142, 3, 'L'],
    ['马克西姆·德屈佩', 'Maxim De Cuyper', 'DEF', 'LB', 25, '比利时', 148, 29, 'L'],
    ['亚辛·阿亚里', 'Yasin Ayari', 'MID', 'CM', 23, '瑞典', 146, 26],
    ['迭戈·戈麦斯', 'Diego Gómez', 'MID', 'CM', 23, '巴拉圭', 144, 25],
    ['詹姆斯·米尔纳', 'James Milner', 'MID', 'CM', 40, '英格兰', 138, 20],
    ['汤姆·沃森', 'Tom Watson', 'FWD', 'LW', 20, '英格兰', 136, 16],
    ['斯特凡诺斯·齐马斯', 'Stefanos Tzimas', 'FWD', 'ST', 20, '希腊', 140, 19],
    ['索利·马奇', 'Solly March', 'FWD', 'RW', 32, '英格兰', 140, 7, 'L']
  ]),
  brentford: rows([
    ['哈孔·瓦尔迪马松', 'Hákon Valdimarsson', 'GK', 'GK', 25, '冰岛', 138, 12],
    ['克里斯托弗·阿耶尔', 'Kristoffer Ajer', 'DEF', 'CB', 28, '挪威', 146, 20],
    ['伊桑·平诺克', 'Ethan Pinnock', 'DEF', 'CB', 33, '牙买加', 144, 5, 'L'],
    ['迈克尔·卡约德', 'Michael Kayode', 'DEF', 'RB', 22, '意大利', 144, 33],
    ['阿伦·希基', 'Aaron Hickey', 'DEF', 'RB', 24, '苏格兰', 142, 2],
    ['里科·亨利', 'Rico Henry', 'DEF', 'LB', 29, '英格兰', 144, 3, 'L'],
    ['基恩·刘易斯-波特', 'Keane Lewis-Potter', 'DEF', 'LB', 25, '英格兰', 144, 23],
    ['叶戈尔·亚尔莫柳克', 'Yehor Yarmoliuk', 'MID', 'CM', 22, '乌克兰', 144, 18],
    ['马蒂亚斯·延森', 'Mathias Jensen', 'MID', 'CM', 30, '丹麦', 144, 8],
    ['安东尼·米兰博', 'Antoni Milambo', 'MID', 'CM', 21, '荷兰', 140, 10],
    ['法比奥·卡瓦略', 'Fábio Carvalho', 'MID', 'CAM', 24, '葡萄牙', 144, 14],
    ['丹戈·瓦塔拉', 'Dango Ouattara', 'FWD', 'RW', 24, '布基纳法索', 146, 19],
    ['罗梅尔·多诺万', 'Romelle Donovan', 'FWD', 'RW', 20, '英格兰', 134, 17],
    ['尤努斯·埃姆雷·科纳克', 'Yunus Emre Konak', 'MID', 'DM', 20, '土耳其', 134, 16],
    ['古斯塔沃·努内斯', 'Gustavo Nunes', 'FWD', 'LW', 21, '巴西', 136, 21]
  ]),
  leeds: rows([
    ['卢卡斯·佩里', 'Lucas Perri', 'GK', 'GK', 28, '巴西', 144, 1],
    ['亚历克斯·凯恩斯', 'Alex Cairns', 'GK', 'GK', 33, '英格兰', 128, 21],
    ['杰登·博格尔', 'Jayden Bogle', 'DEF', 'RB', 26, '英格兰', 142, 2],
    ['乔·罗登', 'Joe Rodon', 'DEF', 'CB', 29, '威尔士', 144, 6],
    ['帕斯卡尔·斯特鲁伊克', 'Pascal Struijk', 'DEF', 'CB', 27, '荷兰', 144, 5, 'L'],
    ['雅卡·比约尔', 'Jaka Bijol', 'DEF', 'CB', 27, '斯洛文尼亚', 146, 18],
    ['塞巴斯蒂安·博尔瑙', 'Sebastiaan Bornauw', 'DEF', 'CB', 27, '比利时', 140, 23],
    ['加布里埃尔·古德蒙松', 'Gabriel Gudmundsson', 'DEF', 'LB', 27, '瑞典', 142, 3, 'L'],
    ['萨姆·拜拉姆', 'Sam Byram', 'DEF', 'RB', 33, '英格兰', 134, 25],
    ['伊桑·安帕杜', 'Ethan Ampadu', 'MID', 'DM', 26, '威尔士', 146, 4],
    ['肖恩·朗斯塔夫', 'Sean Longstaff', 'MID', 'CM', 29, '英格兰', 144, 8],
    ['伊利亚·格鲁耶夫', 'Ilia Gruev', 'MID', 'DM', 26, '保加利亚', 140, 44, 'L'],
    ['安东·施塔赫', 'Anton Stach', 'MID', 'CM', 27, '德国', 146, 20],
    ['布伦登·阿伦森', 'Brenden Aaronson', 'MID', 'CAM', 26, '美国', 144, 11],
    ['丹尼尔·詹姆斯', 'Daniel James', 'FWD', 'RW', 29, '威尔士', 144, 7],
    ['诺亚·奥卡福尔', 'Noah Okafor', 'FWD', 'LW', 26, '瑞士', 146, 19],
    ['拉尔吉·拉马扎尼', 'Largie Ramazani', 'FWD', 'LW', 25, '比利时', 140, 17],
    ['约尔·皮罗', 'Joël Piroe', 'FWD', 'ST', 27, '荷兰', 142, 10],
    ['卢卡斯·恩梅查', 'Lukas Nmecha', 'FWD', 'ST', 27, '德国', 140, 14],
    ['哈里·格雷', 'Harry Gray', 'FWD', 'ST', 18, '英格兰', 132, 45]
  ]),
  bournemouth: rows([
    ['威尔·丹尼斯', 'Will Dennis', 'GK', 'GK', 26, '英格兰', 132, 40],
    ['胡利安·阿劳霍', 'Julián Araujo', 'DEF', 'RB', 25, '墨西哥', 140, 2],
    ['亚当·史密斯', 'Adam Smith', 'DEF', 'RB', 35, '英格兰', 138, 15],
    ['詹姆斯·希尔', 'James Hill', 'DEF', 'CB', 24, '英格兰', 138, 23],
    ['巴福德·迪亚基特', 'Bafodé Diakité', 'DEF', 'CB', 25, '法国', 146, 18],
    ['韦利科·米洛萨夫列维奇', 'Veljko Milosavljević', 'DEF', 'CB', 19, '塞尔维亚', 134, 44],
    ['阿德里安·特吕费尔', 'Adrien Truffert', 'DEF', 'LB', 25, '法国', 146, 3, 'L'],
    ['欧文·贝文', 'Owen Bevan', 'DEF', 'CB', 23, '威尔士', 130, 33],
    ['泰勒·亚当斯', 'Tyler Adams', 'MID', 'DM', 27, '美国', 146, 12],
    ['刘易斯·库克', 'Lewis Cook', 'MID', 'CM', 29, '英格兰', 144, 10],
    ['瑞安·克里斯蒂', 'Ryan Christie', 'MID', 'CAM', 31, '苏格兰', 144, 17, 'L'],
    ['马库斯·塔弗尼尔', 'Marcus Tavernier', 'MID', 'CAM', 27, '英格兰', 146, 16, 'L'],
    ['大卫·布鲁克斯', 'David Brooks', 'MID', 'RW', 29, '威尔士', 142, 7, 'L'],
    ['本·甘农-多克', 'Ben Gannon Doak', 'FWD', 'RW', 21, '苏格兰', 142, 11],
    ['阿明·阿德利', 'Amine Adli', 'FWD', 'LW', 26, '摩洛哥', 146, 21],
    ['埃内斯·于纳尔', 'Enes Ünal', 'FWD', 'ST', 29, '土耳其', 140, 26],
    ['埃利·儒尼奥尔·克鲁皮', 'Eli Junior Kroupi', 'FWD', 'ST', 20, '法国', 142, 22]
  ]),
  hull: rows([
    ['伊沃尔·潘杜尔', 'Ivor Pandur', 'GK', 'GK', 26, '克罗地亚', 138, 1],
    ['迪伦·菲利普斯', 'Dillon Phillips', 'GK', 'GK', 31, '英格兰', 130, 12],
    ['刘易·科伊尔', 'Lewie Coyle', 'DEF', 'RB', 31, '英格兰', 136, 2],
    ['查理·休斯', 'Charlie Hughes', 'DEF', 'CB', 23, '英格兰', 140, 4],
    ['约翰·埃根', 'John Egan', 'DEF', 'CB', 34, '爱尔兰', 136, 15],
    ['塞米·阿贾伊', 'Semi Ajayi', 'DEF', 'CB', 33, '尼日利亚', 136, 6],
    ['瑞安·贾尔斯', 'Ryan Giles', 'DEF', 'LB', 26, '英格兰', 138, 3, 'L'],
    ['科迪·德拉梅', 'Cody Drameh', 'DEF', 'RB', 25, '英格兰', 134, 18],
    ['雷根·斯莱特', 'Regan Slater', 'MID', 'CM', 27, '英格兰', 136, 27],
    ['马特·克鲁克斯', 'Matt Crooks', 'MID', 'CM', 32, '英格兰', 136, 24],
    ['阿米尔·哈吉艾哈迈托维奇', 'Amir Hadžiahmetović', 'MID', 'DM', 29, '波黑', 138, 20],
    ['达尔科·贾比', 'Darko Gyabi', 'MID', 'CM', 22, '英格兰', 134, 23],
    ['卡塞·帕尔默', 'Kasey Palmer', 'MID', 'CAM', 30, '牙买加', 136, 45],
    ['乔·格尔哈特', 'Joe Gelhardt', 'MID', 'CAM', 24, '英格兰', 138, 10, 'L'],
    ['利亚姆·米拉尔', 'Liam Millar', 'MID', 'LW', 27, '加拿大', 138, 7],
    ['埃尼斯·德斯坦', 'Enis Destan', 'FWD', 'ST', 24, '土耳其', 134, 39, 'L'],
    ['凯尔·约瑟夫', 'Kyle Joseph', 'FWD', 'ST', 25, '苏格兰', 134, 22],
    ['穆罕默德·贝卢米', 'Mohamed Belloumi', 'FWD', 'RW', 24, '阿尔及利亚', 138, 11, 'L'],
    ['阿布·卡马拉', 'Abu Kamara', 'FWD', 'LW', 23, '英格兰', 134, 17],
    ['大卫·阿金托拉', 'David Akintola', 'FWD', 'RW', 30, '尼日利亚', 134, 19],
    ['乔尔·恩达拉', 'Joel Ndala', 'FWD', 'LW', 20, '英格兰', 132, 14]
  ]),
  everton: rows([
    ['马克·特拉弗斯', 'Mark Travers', 'GK', 'GK', 27, '爱尔兰', 138, 12],
    ['内森·帕特森', 'Nathan Patterson', 'DEF', 'RB', 25, '苏格兰', 138, 2],
    ['杰克·奥布赖恩', "Jake O'Brien", 'DEF', 'CB', 25, '爱尔兰', 144, 15],
    ['詹姆斯·塔科夫斯基', 'James Tarkowski', 'DEF', 'CB', 34, '英格兰', 148, 6],
    ['迈克尔·基恩', 'Michael Keane', 'DEF', 'CB', 33, '英格兰', 140, 5],
    ['维塔利·米科连科', 'Vitalii Mykolenko', 'DEF', 'LB', 27, '乌克兰', 142, 19, 'L'],
    ['亚当·阿兹努', 'Adam Aznou', 'DEF', 'LB', 20, '摩洛哥', 134, 39, 'L'],
    ['谢默斯·科尔曼', 'Seamus Coleman', 'DEF', 'RB', 38, '爱尔兰', 134, 23],
    ['伊德里萨·盖耶', 'Idrissa Gueye', 'MID', 'DM', 37, '塞内加尔', 144, 27],
    ['詹姆斯·加纳', 'James Garner', 'MID', 'CM', 25, '英格兰', 146, 37],
    ['蒂姆·伊罗格布南', 'Tim Iroegbunam', 'MID', 'CM', 23, '英格兰', 140, 42],
    ['梅林·罗尔', 'Merlin Röhl', 'MID', 'CM', 24, '德国', 140, 34],
    ['哈里森·阿姆斯特朗', 'Harrison Armstrong', 'MID', 'CM', 19, '英格兰', 134, 45],
    ['德怀特·麦克尼尔', 'Dwight McNeil', 'FWD', 'LW', 27, '英格兰', 142, 7, 'L'],
    ['卡洛斯·阿尔卡拉斯', 'Charly Alcaraz', 'FWD', 'CAM', 24, '阿根廷', 144, 24],
    ['贝托', 'Beto', 'FWD', 'ST', 28, '几内亚比绍', 140, 14]
  ]),
  nottingham_forest: rows([
    ['约翰·维克托', 'John Victor', 'GK', 'GK', 30, '巴西', 140, 13],
    ['安格斯·冈恩', 'Angus Gunn', 'GK', 'GK', 30, '苏格兰', 136, 18],
    ['内科·威廉姆斯', 'Neco Williams', 'DEF', 'RB', 25, '威尔士', 146, 3],
    ['奥拉·艾纳', 'Ola Aina', 'DEF', 'RB', 30, '尼日利亚', 148, 34],
    ['尼古拉·米伦科维奇', 'Nikola Milenković', 'DEF', 'CB', 29, '塞尔维亚', 150, 31],
    ['莫拉托', 'Morato', 'DEF', 'CB', 25, '巴西', 142, 4, 'L'],
    ['雅伊尔·库尼亚', 'Jair Cunha', 'DEF', 'CB', 21, '巴西', 136, 32],
    ['亚历山大·津琴科', 'Oleksandr Zinchenko', 'DEF', 'LB', 30, '乌克兰', 146, 35, 'L'],
    ['易卜拉欣·桑加雷', 'Ibrahim Sangaré', 'MID', 'DM', 29, '科特迪瓦', 148, 6],
    ['尼古拉斯·多明格斯', 'Nicolás Domínguez', 'MID', 'CM', 28, '阿根廷', 146, 16],
    ['瑞安·耶茨', 'Ryan Yates', 'MID', 'CM', 29, '英格兰', 142, 22],
    ['道格拉斯·路易斯', 'Douglas Luiz', 'MID', 'CM', 28, '巴西', 148, 12],
    ['卡勒姆·哈德森-奥多伊', 'Callum Hudson-Odoi', 'FWD', 'LW', 26, '英格兰', 148, 14],
    ['丹·恩多耶', 'Dan Ndoye', 'FWD', 'RW', 26, '瑞士', 148, 19],
    ['迪拉内·巴夸', 'Dilane Bakwa', 'FWD', 'RW', 24, '法国', 144, 7, 'L'],
    ['伊戈尔·热苏斯', 'Igor Jesus', 'FWD', 'ST', 25, '巴西', 146, 24],
    ['阿尔诺·卡利穆恩多', 'Arnaud Kalimuendo', 'FWD', 'ST', 24, '法国', 146, 15],
    ['克里斯·伍德', 'Chris Wood', 'FWD', 'ST', 35, '新西兰', 146, 11, 'L']
  ]),
  coventry: rows([
    ['奥利弗·多文', 'Oliver Dovin', 'GK', 'GK', 24, '瑞典', 136, 1],
    ['本·威尔逊', 'Ben Wilson', 'GK', 'GK', 34, '英格兰', 128, 13],
    ['米兰·范埃韦克', 'Milan van Ewijk', 'DEF', 'RB', 26, '荷兰', 140, 27],
    ['博比·托马斯', 'Bobby Thomas', 'DEF', 'CB', 26, '英格兰', 140, 15],
    ['利亚姆·基钦', 'Liam Kitching', 'DEF', 'CB', 27, '英格兰', 138, 5, 'L'],
    ['卢克·伍尔芬登', 'Luke Woolfenden', 'DEF', 'CB', 27, '英格兰', 136, 26],
    ['杰克·比德韦尔', 'Jake Bidwell', 'DEF', 'LB', 33, '英格兰', 134, 21, 'L'],
    ['杰·达席尔瓦', 'Jay Dasilva', 'DEF', 'LB', 28, '威尔士', 136, 3, 'L'],
    ['米格尔·安赫尔·布劳', 'Miguel Ángel Brau', 'DEF', 'LB', 25, '西班牙', 132, 33, 'L'],
    ['马特·格里姆斯', 'Matt Grimes', 'MID', 'DM', 31, '英格兰', 142, 6, 'L'],
    ['本·谢夫', 'Ben Sheaf', 'MID', 'CM', 28, '英格兰', 140, 14],
    ['维克托·托普', 'Victor Torp', 'MID', 'CM', 27, '丹麦', 140, 29],
    ['杰克·鲁多尼', 'Jack Rudoni', 'MID', 'CAM', 25, '英格兰', 142, 10],
    ['约什·埃克尔斯', 'Josh Eccles', 'MID', 'CM', 26, '英格兰', 136, 28],
    ['杰米·艾伦', 'Jamie Allen', 'MID', 'CM', 31, '英格兰', 134, 8],
    ['龙·坂本', 'Tatsuhiro Sakamoto', 'FWD', 'RW', 30, '日本', 138, 7, 'L'],
    ['埃弗伦·梅森-克拉克', 'Ephron Mason-Clark', 'FWD', 'LW', 27, '英格兰', 138, 17],
    ['埃利斯·西姆斯', 'Ellis Simms', 'FWD', 'ST', 25, '英格兰', 138, 9],
    ['布兰登·托马斯-阿桑特', 'Brandon Thomas-Asante', 'FWD', 'ST', 28, '加纳', 138, 23],
    ['诺曼·巴塞特', 'Norman Bassette', 'FWD', 'ST', 22, '比利时', 134, 20],
    ['拉斐尔·博尔热斯·罗德里格斯', 'Raphael Borges Rodrigues', 'FWD', 'LW', 23, '澳大利亚', 132, 18]
  ]),
  fulham: rows([
    ['本杰明·勒孔特', 'Benjamin Lecomte', 'GK', 'GK', 35, '法国', 136, 23],
    ['肯尼·泰特', 'Kenny Tete', 'DEF', 'RB', 31, '荷兰', 144, 2],
    ['蒂莫西·卡斯塔涅', 'Timothy Castagne', 'DEF', 'RB', 31, '比利时', 144, 21],
    ['约阿希姆·安德森', 'Joachim Andersen', 'DEF', 'CB', 30, '丹麦', 150, 5],
    ['卡尔文·巴锡', 'Calvin Bassey', 'DEF', 'CB', 27, '尼日利亚', 150, 3, 'L'],
    ['伊萨·迪奥普', 'Issa Diop', 'DEF', 'CB', 29, '法国', 142, 31],
    ['豪尔赫·昆卡', 'Jorge Cuenca', 'DEF', 'CB', 27, '西班牙', 140, 15, 'L'],
    ['瑞安·塞塞尼翁', 'Ryan Sessegnon', 'DEF', 'LB', 26, '英格兰', 142, 30, 'L'],
    ['桑德尔·贝格', 'Sander Berge', 'MID', 'DM', 28, '挪威', 148, 16],
    ['萨沙·卢基奇', 'Saša Lukić', 'MID', 'CM', 30, '塞尔维亚', 144, 20],
    ['哈里森·里德', 'Harrison Reed', 'MID', 'CM', 31, '英格兰', 140, 6],
    ['汤姆·凯尔尼', 'Tom Cairney', 'MID', 'CM', 36, '苏格兰', 138, 10, 'L'],
    ['埃米尔·史密斯·罗', 'Emile Smith Rowe', 'MID', 'CAM', 26, '英格兰', 146, 32],
    ['亚历克斯·伊沃比', 'Alex Iwobi', 'MID', 'CAM', 30, '尼日利亚', 148, 17],
    ['哈里·威尔逊', 'Harry Wilson', 'FWD', 'RW', 29, '威尔士', 146, 8, 'L'],
    ['阿达马·特劳雷', 'Adama Traoré', 'FWD', 'RW', 30, '西班牙', 144, 11],
    ['凯文', 'Kevin', 'FWD', 'LW', 23, '巴西', 144, 22],
    ['塞缪尔·丘库埃泽', 'Samuel Chukwueze', 'FWD', 'RW', 27, '尼日利亚', 146, 19, 'L'],
    ['罗德里戈·穆尼斯', 'Rodrigo Muniz', 'FWD', 'ST', 25, '巴西', 144, 9],
    ['劳尔·希门尼斯', 'Raúl Jiménez', 'FWD', 'ST', 35, '墨西哥', 144, 7]
  ]),
  sunderland: rows([
    ['罗宾·罗夫斯', 'Robin Roefs', 'GK', 'GK', 23, '荷兰', 146, 22],
    ['安东尼·帕特森', 'Anthony Patterson', 'GK', 'GK', 26, '英格兰', 138, 1],
    ['特雷·休姆', 'Trai Hume', 'DEF', 'RB', 24, '北爱尔兰', 142, 32],
    ['诺尔迪·穆基勒', 'Nordi Mukiele', 'DEF', 'RB', 29, '法国', 146, 20],
    ['丹·巴拉德', 'Dan Ballard', 'DEF', 'CB', 27, '北爱尔兰', 144, 5],
    ['奥马尔·阿尔德雷特', 'Omar Alderete', 'DEF', 'CB', 30, '巴拉圭', 146, 15, 'L'],
    ['卢克·奥尼恩', "Luke O'Nien", 'DEF', 'CB', 32, '英格兰', 138, 13],
    ['雷尼尔多', 'Reinildo', 'DEF', 'LB', 32, '莫桑比克', 142, 17, 'L'],
    ['亚瑟·马苏亚库', 'Arthur Masuaku', 'DEF', 'LB', 33, '民主刚果', 138, 26, 'L'],
    ['丹尼斯·西尔金', 'Dennis Cirkin', 'DEF', 'LB', 24, '英格兰', 136, 3, 'L'],
    ['格拉尼特·扎卡', 'Granit Xhaka', 'MID', 'DM', 34, '瑞士', 152, 34, 'L'],
    ['诺亚·萨迪基', 'Noah Sadiki', 'MID', 'CM', 22, '民主刚果', 144, 27],
    ['哈比卜·迪亚拉', 'Habib Diarra', 'MID', 'CM', 23, '塞内加尔', 146, 19],
    ['恩佐·勒费', 'Enzo Le Fée', 'MID', 'CAM', 26, '法国', 146, 28],
    ['丹·尼尔', 'Dan Neil', 'MID', 'CM', 25, '英格兰', 140, 4],
    ['西蒙·阿丁格拉', 'Simon Adingra', 'FWD', 'LW', 24, '科特迪瓦', 144, 24],
    ['谢姆斯丁·塔尔比', 'Chemsdine Talbi', 'FWD', 'RW', 21, '摩洛哥', 142, 7],
    ['贝特朗·特劳雷', 'Bertrand Traoré', 'FWD', 'RW', 31, '布基纳法索', 142, 25, 'L'],
    ['埃利泽尔·马延达', 'Eliezer Mayenda', 'FWD', 'ST', 21, '西班牙', 140, 12],
    ['威尔逊·伊西多尔', 'Wilson Isidor', 'FWD', 'ST', 26, '法国', 142, 18],
    ['布赖恩·布罗比', 'Brian Brobbey', 'FWD', 'ST', 24, '荷兰', 144, 9],
    ['罗曼·芒德尔', 'Romaine Mundle', 'FWD', 'LW', 23, '英格兰', 138, 14]
  ]),
  ipswich: rows([
    ['亚历克斯·帕尔默', 'Alex Palmer', 'GK', 'GK', 30, '英格兰', 140, 1],
    ['克里斯蒂安·沃尔顿', 'Christian Walton', 'GK', 'GK', 31, '英格兰', 134, 28],
    ['达拉·奥谢', "Dara O'Shea", 'DEF', 'CB', 27, '爱尔兰', 144, 26],
    ['雅各布·格里夫斯', 'Jacob Greaves', 'DEF', 'CB', 26, '英格兰', 142, 24, 'L'],
    ['塞德里克·基普雷', 'Cedric Kipré', 'DEF', 'CB', 30, '科特迪瓦', 140, 4],
    ['本·约翰逊', 'Ben Johnson', 'DEF', 'RB', 26, '英格兰', 140, 18],
    ['哈里·克拉克', 'Harry Clarke', 'DEF', 'RB', 25, '英格兰', 136, 2],
    ['利夫·戴维斯', 'Leif Davis', 'DEF', 'LB', 27, '英格兰', 142, 3, 'L'],
    ['康纳·汤森', 'Conor Townsend', 'DEF', 'LB', 33, '英格兰', 134, 22, 'L'],
    ['阿什利·扬', 'Ashley Young', 'DEF', 'RB', 41, '英格兰', 134, 15],
    ['阿佐尔·马图西瓦', 'Azor Matusiwa', 'MID', 'DM', 28, '荷兰', 142, 5],
    ['延斯·卡尤斯特', 'Jens Cajuste', 'MID', 'CM', 27, '瑞典', 142, 12],
    ['杰克·泰勒', 'Jack Taylor', 'MID', 'CM', 28, '爱尔兰', 136, 14],
    ['马塞利诺·努涅斯', 'Marcelino Núñez', 'MID', 'CAM', 26, '智利', 142, 32],
    ['萨米·斯莫迪克斯', 'Sammie Szmodics', 'MID', 'CAM', 31, '爱尔兰', 142, 23],
    ['楚巴·阿克蓬', 'Chuba Akpom', 'MID', 'CAM', 31, '英格兰', 140, 29],
    ['杰登·菲洛根', 'Jaden Philogene', 'FWD', 'LW', 24, '英格兰', 144, 11],
    ['杰克·克拉克', 'Jack Clarke', 'FWD', 'LW', 26, '英格兰', 144, 47],
    ['卡塞·麦卡蒂尔', 'Kasey McAteer', 'FWD', 'RW', 25, '爱尔兰', 138, 20],
    ['乔治·赫斯特', 'George Hirst', 'FWD', 'ST', 27, '苏格兰', 140, 9],
    ['伊万·阿松', 'Ivan Azón', 'FWD', 'ST', 24, '西班牙', 138, 31],
    ['辛德雷·瓦勒·埃格利', 'Sindre Walle Egeli', 'FWD', 'RW', 20, '挪威', 136, 27, 'L'],
    ['韦斯·伯恩斯', 'Wes Burns', 'FWD', 'RW', 32, '威尔士', 136, 7]
  ]),
  crystal_palace: rows([
    ['沃尔特·贝尼特斯', 'Walter Benítez', 'GK', 'GK', 33, '阿根廷', 144, 44],
    ['丹尼尔·穆尼奥斯', 'Daniel Muñoz', 'DEF', 'RB', 30, '哥伦比亚', 150, 2],
    ['克里斯·理查兹', 'Chris Richards', 'DEF', 'CB', 26, '美国', 148, 26],
    ['杰迪·坎沃特', 'Jaydee Canvot', 'DEF', 'CB', 20, '法国', 138, 23],
    ['沙迪·里亚德', 'Chadi Riad', 'DEF', 'CB', 23, '摩洛哥', 140, 34, 'L'],
    ['泰里克·米切尔', 'Tyrick Mitchell', 'DEF', 'LB', 27, '英格兰', 144, 3, 'L'],
    ['博尔纳·索萨', 'Borna Sosa', 'DEF', 'LB', 28, '克罗地亚', 140, 24, 'L'],
    ['纳撒尼尔·克莱因', 'Nathaniel Clyne', 'DEF', 'RB', 35, '英格兰', 136, 17],
    ['杰弗森·莱尔马', 'Jefferson Lerma', 'MID', 'DM', 32, '哥伦比亚', 144, 8],
    ['威尔·休斯', 'Will Hughes', 'MID', 'CM', 31, '英格兰', 142, 19, 'L'],
    ['镰田大地', 'Daichi Kamada', 'MID', 'CM', 30, '日本', 146, 18],
    ['谢克·杜库雷', 'Cheick Doucouré', 'MID', 'DM', 26, '马里', 142, 28],
    ['贾斯汀·德文尼', 'Justin Devenny', 'MID', 'CAM', 23, '北爱尔兰', 138, 55],
    ['欣多洛·穆斯塔法', 'Hindolo Mustapha', 'MID', 'CM', 20, '英格兰', 132, 36],
    ['伊斯梅拉·萨尔', 'Ismaïla Sarr', 'FWD', 'RW', 28, '塞内加尔', 150, 7],
    ['耶雷米·皮诺', 'Yeremy Pino', 'FWD', 'RW', 24, '西班牙', 148, 10],
    ['埃迪·恩凯蒂亚', 'Eddie Nketiah', 'FWD', 'ST', 27, '英格兰', 142, 9],
    ['克里斯坦图斯·乌切', 'Christantus Uche', 'FWD', 'ST', 23, '尼日利亚', 140, 12],
    ['罗曼·埃塞', 'Romain Esse', 'FWD', 'RW', 21, '英格兰', 138, 21, 'L'],
    ['扎克·马什', 'Zach Marsh', 'FWD', 'ST', 20, '英格兰', 130, 48]
  ])
};

/** Anchored real senior seeds for a club: curated stars + REQ-A5 supplement. */
export function anchoredStarsForClub(clubId: string, stars: RealPlayerSeed[]): RealPlayerSeed[] {
  const extra = PREMIER_LEAGUE_SUPPLEMENT[clubId];
  if (!extra?.length) return stars;
  const seen = new Set(stars.map((s) => (s.englishName ?? s.name).toLowerCase()));
  return [...stars, ...extra.filter((s) => !seen.has((s.englishName ?? s.name).toLowerCase()))];
}
