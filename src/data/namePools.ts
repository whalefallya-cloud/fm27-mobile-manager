/**
 * REQ-C3: nationality-matched paired name pools.
 *
 * Every entry is a [zh, en] pair for the SAME given name / surname, so a
 * generated person's Chinese and English names always agree, and the
 * nationality is chosen first so names match the passport. Surname pools
 * are ordinary family names of each country — no celebrity composites.
 */

export type NamePair = [string, string];

export const NAME_POOLS: Record<string, { first: NamePair[]; last: NamePair[] }> = {
  英格兰: {
    first: [['詹姆斯','James'],['奥利弗','Oliver'],['哈里','Harry'],['乔治','George'],['杰克','Jack'],['查理','Charlie'],['托马斯','Thomas'],['威廉','William'],['阿尔菲','Alfie'],['亨利','Henry'],['阿瑟','Arthur'],['利奥','Leo'],['诺亚','Noah'],['卢卡斯','Lucas'],['弗雷迪','Freddie'],['阿奇','Archie'],['西奥','Theo'],['伊桑','Ethan'],['芬利','Finley'],['哈里森','Harrison'],['鲁本','Reuben'],['塞巴斯蒂安','Sebastian'],['路易','Louis'],['奥斯卡','Oscar']],
    last: [['史密斯','Smith'],['琼斯','Jones'],['泰勒','Taylor'],['布朗','Brown'],['威廉姆斯','Williams'],['威尔逊','Wilson'],['约翰逊','Johnson'],['戴维斯','Davies'],['罗宾逊','Robinson'],['赖特','Wright'],['汤普森','Thompson'],['怀特','White'],['休斯','Hughes'],['爱德华兹','Edwards'],['格林','Green'],['霍尔','Hall'],['伍德','Wood'],['哈里斯','Harris'],['马丁','Martin'],['克拉克','Clarke'],['刘易斯','Lewis'],['沃克','Walker'],['安德森','Anderson'],['贝克','Baker']]
  },
  苏格兰: {
    first: [['卡勒姆','Callum'],['芬利','Finlay'],['哈里斯','Harris'],['刘易斯','Lewis'],['罗里','Rory'],['阿拉斯代尔','Alasdair'],['邓肯','Duncan'],['尤安','Euan'],['弗格斯','Fergus'],['戈登','Gordon'],['哈米什','Hamish'],['伊恩','Iain'],['杰米','Jamie'],['基思','Keith'],['拉克兰','Lachlan'],['马尔科姆','Malcolm'],['尼尔','Neil'],['罗斯','Ross'],['斯图尔特','Stuart'],['塔姆','Tam'],['安格斯','Angus'],['布鲁斯','Bruce'],['卡梅伦','Cameron'],['道格拉斯','Douglas']],
    last: [['麦克唐纳','MacDonald'],['坎贝尔','Campbell'],['斯图尔特','Stewart'],['罗伯逊','Robertson'],['安德森','Anderson'],['麦克劳德','MacLeod'],['罗斯','Ross'],['默里','Murray'],['泰勒','Taylor'],['克拉克','Clark'],['米切尔','Mitchell'],['沃森','Watson'],['弗雷泽','Fraser'],['里德','Reid'],['摩根','Morgan'],['汉密尔顿','Hamilton'],['格雷厄姆','Graham'],['麦肯齐','Mackenzie'],['麦金托什','Macintosh'],['亨德森','Henderson'],['辛普森','Simpson'],['弗格森','Ferguson'],['麦克尼尔','McNeil'],['肯尼迪','Kennedy']]
  },
  威尔士: {
    first: [['欧文','Owain'],['罗德里','Rhodri'],['伊欧安','Ioan'],['格里菲斯','Griffith'],['伊德里斯','Idris'],['埃姆里斯','Emrys'],['布林','Bryn'],['卡拉多克','Caradoc'],['戴维','Dafydd'],['埃文','Evan'],['加雷斯','Gareth'],['伊沃','Ifor'],['卢埃林','Llewelyn'],['梅里克','Meurig'],['奥斯温','Oswyn'],['普赖斯','Pryce'],['里斯','Rhys'],['休','Huw'],['托马斯','Tomas'],['沃恩','Vaughan'],['温','Wyn'],['阿伦','Arwyn'],['布莱恩','Blaen'],['塞里','Ceri']],
    last: [['琼斯','Jones'],['威廉姆斯','Williams'],['戴维斯','Davies'],['埃文斯','Evans'],['托马斯','Thomas'],['罗伯茨','Roberts'],['休斯','Hughes'],['摩根','Morgan'],['格里菲斯','Griffiths'],['詹金斯','Jenkins'],['普赖斯','Price'],['刘易斯','Lewis'],['菲利普斯','Phillips'],['里斯','Rees'],['鲍威尔','Powell'],['沃特金斯','Watkins'],['哈里斯','Harris'],['埃德蒙兹','Edmunds'],['普罗伯特','Probert'],['鲍恩','Bowen'],['帕里','Parry'],['奥利弗','Oliver'],['梅雷迪思','Meredith'],['威廉斯','Williams']]
  },
  爱尔兰: {
    first: [['肖恩','Sean'],['帕特里克','Patrick'],['利亚姆','Liam'],['康纳','Conor'],['奥伊辛','Oisin'],['芬恩','Finn'],['锡安','Cian'],['达拉','Dara'],['伊蒙','Eamon'],['费格尔','Fearghal'],['加文','Gavin'],['休','Hugh'],['科尔姆','Colm'],['德克兰','Declan'],['布伦丹','Brendan'],['基兰','Kieran'],['洛肯','Lorcan'],['迈克尔','Michael'],['尼亚尔','Niall'],['奥兰','Oran'],['帕德里格','Padraig'],['罗南','Ronan'],['塔德格','Tadhg'],['芬坦','Fintan']],
    last: [['墨菲','Murphy'],['凯利','Kelly'],['奥沙利文','O Sullivan'],['沃尔什','Walsh'],['奥布莱恩','O Brien'],['伯恩','Byrne'],['瑞安','Ryan'],['奥康纳','O Connor'],['奥尼尔','O Neill'],['赖利','Reilly'],['多伊尔','Doyle'],['麦卡锡','McCarthy'],['加拉格尔','Gallagher'],['奥多尔蒂','O Doherty'],['肯尼迪','Kennedy'],['林奇','Lynch'],['默里','Murray'],['奎因','Quinn'],['摩尔','Moore'],['麦克劳克林','McLoughlin'],['卡罗尔','Carroll'],['康诺利','Connolly'],['达利','Daly'],['康威','Conway']]
  },
  西班牙: {
    first: [['胡安','Juan'],['安东尼奥','Antonio'],['曼努埃尔','Manuel'],['弗朗西斯科','Francisco'],['戴维','David'],['何塞','Jose'],['哈维尔','Javier'],['丹尼尔','Daniel'],['卡洛斯','Carlos'],['亚历杭德罗','Alejandro'],['米格尔','Miguel'],['拉斐尔','Rafael'],['佩德罗','Pedro'],['安赫尔','Angel'],['费尔南多','Fernando'],['巴勃罗','Pablo'],['豪尔赫','Jorge'],['塞尔吉奥','Sergio'],['阿尔瓦罗','Alvaro'],['阿德里安','Adrian'],['迭戈','Diego'],['劳尔','Raul'],['伊万','Ivan'],['鲁本','Ruben']],
    last: [['加西亚','Garcia'],['罗德里格斯','Rodriguez'],['冈萨雷斯','Gonzalez'],['费尔南德斯','Fernandez'],['洛佩斯','Lopez'],['马丁内斯','Martinez'],['桑切斯','Sanchez'],['佩雷斯','Perez'],['戈麦斯','Gomez'],['马丁','Martin'],['希门尼斯','Jimenez'],['鲁伊斯','Ruiz'],['埃尔南德斯','Hernandez'],['迪亚斯','Diaz'],['莫雷诺','Moreno'],['阿尔瓦雷斯','Alvarez'],['穆尼奥斯','Munoz'],['罗梅罗','Romero'],['阿隆索','Alonso'],['古铁雷斯','Gutierrez'],['纳瓦罗','Navarro'],['托雷斯','Torres'],['多明格斯','Dominguez'],['巴斯克斯','Vazquez']]
  },
  葡萄牙: {
    first: [['若昂','Joao'],['安东尼奥','Antonio'],['曼努埃尔','Manuel'],['弗朗西斯科','Francisco'],['何塞','Jose'],['卡洛斯','Carlos'],['保罗','Paulo'],['佩德罗','Pedro'],['米格尔','Miguel'],['路易斯','Luis'],['努诺','Nuno'],['鲁伊','Rui'],['豪尔赫','Jorge'],['费尔南多','Fernando'],['里卡多','Ricardo'],['布鲁诺','Bruno'],['蒂亚戈','Tiago'],['安德烈','Andre'],['迪奥戈','Diogo'],['贡萨洛','Goncalo'],['瓦斯科','Vasco'],['菲利佩','Filipe'],['雨果','Hugo'],['塞尔吉奥','Sergio']],
    last: [['席尔瓦','Silva'],['桑托斯','Santos'],['费雷拉','Ferreira'],['佩雷拉','Pereira'],['奥利维拉','Oliveira'],['科斯塔','Costa'],['罗德里格斯','Rodrigues'],['马丁斯','Martins'],['热苏斯','Jesus'],['索萨','Sousa'],['费尔南德斯','Fernandes'],['贡萨尔维斯','Goncalves'],['戈梅斯','Gomes'],['洛佩斯','Lopes'],['马克斯','Marques'],['阿尔维斯','Alves'],['阿尔梅达','Almeida'],['里贝罗','Ribeiro'],['平托','Pinto'],['卡瓦略','Carvalho'],['特谢拉','Teixeira'],['莫雷拉','Moreira'],['科雷亚','Correia'],['门德斯','Mendes']]
  },
  德国: {
    first: [['卢卡斯','Lukas'],['马克西米利安','Maximilian'],['保罗','Paul'],['埃利亚斯','Elias'],['费利克斯','Felix'],['约纳斯','Jonas'],['利昂','Leon'],['诺亚','Noah'],['本','Ben'],['路易斯','Luis'],['芬恩','Finn'],['亨利','Henry'],['雅各布','Jakob'],['蒂姆','Tim'],['扬','Jan'],['托比亚斯','Tobias'],['丹尼尔','Daniel'],['斯特凡','Stefan'],['安德烈亚斯','Andreas'],['马库斯','Markus'],['托马斯','Thomas'],['米夏埃尔','Michael'],['克里斯蒂安','Christian'],['约翰内斯','Johannes']],
    last: [['穆勒','Muller'],['施密特','Schmidt'],['施耐德','Schneider'],['菲舍尔','Fischer'],['韦伯','Weber'],['迈耶','Meyer'],['瓦格纳','Wagner'],['贝克尔','Becker'],['霍夫曼','Hoffmann'],['舒尔茨','Schulz'],['科赫','Koch'],['鲍尔','Bauer'],['里希特','Richter'],['克莱因','Klein'],['沃尔夫','Wolf'],['诺伊曼','Neumann'],['施瓦茨','Schwarz'],['齐默尔曼','Zimmermann'],['克鲁格','Kruger'],['布劳恩','Braun'],['弗里德里希','Friedrich'],['朗格','Lange'],['凯勒','Keller'],['弗赖','Frey']]
  },
  奥地利: {
    first: [['卢卡斯','Lukas'],['托比亚斯','Tobias'],['马克西米利安','Maximilian'],['大卫','David'],['西蒙','Simon'],['弗洛里安','Florian'],['丹尼尔','Daniel'],['菲利普','Philipp'],['塞巴斯蒂安','Sebastian'],['斯特凡','Stefan'],['马库斯','Markus'],['安德烈亚斯','Andreas'],['克里斯托弗','Christoph'],['马丁','Martin'],['托马斯','Thomas'],['米夏埃尔','Michael'],['格奥尔格','Georg'],['约瑟夫','Josef'],['弗朗茨','Franz'],['沃尔夫冈','Wolfgang'],['卡尔','Karl'],['赫尔穆特','Helmut'],['君特','Gunter'],['瓦尔特','Walter']],
    last: [['格鲁伯','Gruber'],['胡贝尔','Huber'],['鲍尔','Bauer'],['瓦格纳','Wagner'],['穆勒','Muller'],['皮希勒','Pichler'],['施泰纳','Steiner'],['莫泽','Moser'],['迈尔','Mayer'],['霍费尔','Hofer'],['莱特纳','Leitner'],['贝尔格','Berger'],['富克斯','Fuchs'],['埃德尔','Eder'],['菲舍尔','Fischer'],['韦伯','Weber'],['施密特','Schmidt'],['温克勒','Winkler'],['韦伯','Weber'],['施瓦茨','Schwarz'],['迈尔','Mair'],['埃格尔','Egger'],['布鲁纳','Brunner'],['兰格','Lang']]
  },
  荷兰: {
    first: [['达安','Daan'],['卢卡斯','Lucas'],['米兰','Milan'],['列维','Levi'],['卢克','Luuk'],['布拉姆','Bram'],['塞姆','Sem'],['杰西','Jesse'],['芬恩','Finn'],['蒂姆','Tim'],['汤姆','Tom'],['桑德','Sander'],['约斯特','Joost'],['巴斯','Bas'],['马腾','Maarten'],['约翰','Johan'],['彼得','Pieter'],['扬','Jan'],['威廉','Willem'],['赫里特','Gerrit'],['科内利斯','Cornelis'],['亨德里克','Hendrik'],['迪克','Dirk'],['罗布','Rob']],
    last: [['德容','de Jong'],['扬森','Jansen'],['德弗里斯','de Vries'],['范登伯格','van den Berg'],['范戴克','van Dijk'],['巴克','Bakker'],['扬森','Janssen'],['维瑟','Visser'],['斯米特','Smit'],['梅耶尔','Meijer'],['德波尔','de Boer'],['穆德','Mulder'],['德格罗特','de Groot'],['博斯','Bos'],['沃斯','Vos'],['彼得斯','Peters'],['亨德里克斯','Hendriks'],['范莱文','van Leeuwen'],['德克尔','Dekker'],['布劳威尔','Brouwer'],['德维特','de Wit'],['戴克斯特拉','Dijkstra'],['斯梅茨','Smits'],['德格拉夫','de Graaf']]
  },
  意大利: {
    first: [['亚历山德罗','Alessandro'],['洛伦佐','Lorenzo'],['马泰奥','Matteo'],['安德烈亚','Andrea'],['弗朗切斯科','Francesco'],['朱塞佩','Giuseppe'],['安东尼奥','Antonio'],['乔瓦尼','Giovanni'],['罗伯托','Roberto'],['斯特凡诺','Stefano'],['马可','Marco'],['卢卡','Luca'],['达维德','Davide'],['西蒙尼','Simone'],['法比奥','Fabio'],['里卡尔多','Riccardo'],['达尼埃莱','Daniele'],['费德里科','Federico'],['加布里埃莱','Gabriele'],['尼科洛','Nicolo'],['埃马努埃莱','Emanuele'],['马西莫','Massimo'],['克劳迪奥','Claudio'],['保罗','Paolo']],
    last: [['罗西','Rossi'],['鲁索','Russo'],['费拉里','Ferrari'],['格雷科','Greco'],['马里诺','Marino'],['莫雷蒂','Moretti'],['布鲁诺','Bruno'],['加洛','Gallo'],['孔蒂','Conti'],['莱奥内','Leone'],['曼奇尼','Mancini'],['科斯塔','Costa'],['焦尔达诺','Giordano'],['里佐','Rizzo'],['隆巴尔迪','Lombardi'],['莫雷蒂','Moretti'],['巴尔比耶里','Barbieri'],['丰塔纳','Fontana'],['桑托罗','Santoro'],['马里亚尼','Mariani'],['里纳尔迪','Rinaldi'],['卡鲁索','Caruso'],['费拉拉','Ferrara'],['加利','Galli']]
  },
  法国: {
    first: [['加布里埃尔','Gabriel'],['拉斐尔','Raphael'],['朱尔','Jules'],['路易','Louis'],['亚当','Adam'],['于戈','Hugo'],['马埃尔','Mael'],['利亚姆','Liam'],['诺亚','Noah'],['埃唐','Ethan'],['保罗','Paul'],['安托万','Antoine'],['克莱芒','Clement'],['蒂博','Thibault'],['纪尧姆','Guillaume'],['尼古拉','Nicolas'],['皮埃尔','Pierre'],['让','Jean'],['弗朗索瓦','Francois'],['米歇尔','Michel'],['菲利普','Philippe'],['洛朗','Laurent'],['克里斯托夫','Christophe'],['斯特凡','Stephane']],
    last: [['马丁','Martin'],['贝尔纳','Bernard'],['迪布瓦','Dubois'],['托马','Thomas'],['罗贝尔','Robert'],['里夏尔','Richard'],['佩蒂','Petit'],['迪朗','Durand'],['勒鲁瓦','Leroy'],['莫罗','Moreau'],['西蒙','Simon'],['洛朗','Laurent'],['勒费弗尔','Lefebvre'],['米歇尔','Michel'],['加西亚','Garcia'],['达维德','David'],['贝特朗','Bertrand'],['鲁','Roux'],['文森特','Vincent'],['富尼耶','Fournier'],['莫雷尔','Morel'],['吉拉尔','Girard'],['博内','Bonnet'],['迪波','Dupont']]
  },
  巴西: {
    first: [['米格尔','Miguel'],['阿图尔','Arthur'],['贝尔纳多','Bernardo'],['海托尔','Heitor'],['达维','Davi'],['洛伦佐','Lorenzo'],['特奥','Theo'],['佩德罗','Pedro'],['加布里埃尔','Gabriel'],['卢卡斯','Lucas'],['马特乌斯','Matheus'],['拉斐尔','Rafael'],['古斯塔沃','Gustavo'],['费利佩','Felipe'],['安德烈','Andre'],['布鲁诺','Bruno'],['卡约','Caio'],['迭戈','Diego'],['埃德森','Edson'],['法比奥','Fabio'],['吉列尔梅','Guilherme'],['恩里克','Henrique'],['伊戈尔','Igor'],['若昂','Joao']],
    last: [['席尔瓦','Silva'],['桑托斯','Santos'],['奥利维拉','Oliveira'],['索萨','Souza'],['佩雷拉','Pereira'],['科斯塔','Costa'],['罗德里格斯','Rodrigues'],['阿尔梅达','Almeida'],['纳西门托','Nascimento'],['利马','Lima'],['阿劳若','Araujo'],['费尔南德斯','Fernandes'],['卡瓦略','Carvalho'],['戈梅斯','Gomes'],['马丁斯','Martins'],['罗查','Rocha'],['里贝罗','Ribeiro'],['迪亚斯','Dias'],['特谢拉','Teixeira'],['莫雷拉','Moreira'],['科雷亚','Correia'],['卡多索','Cardoso'],['弗雷塔斯','Freitas'],['平托','Pinto']]
  },
  阿根廷: {
    first: [['圣地亚哥','Santiago'],['马特奥','Mateo'],['胡安','Juan'],['本哈明','Benjamin'],['巴蒂斯塔','Bautista'],['费利佩','Felipe'],['华金','Joaquin'],['卢卡斯','Lucas'],['马丁','Martin'],['尼古拉斯','Nicolas'],['阿古斯丁','Agustin'],['托马斯','Tomas'],['马蒂亚斯','Matias'],['塞巴斯蒂安','Sebastian'],['加布里埃尔','Gabriel'],['法昆多','Facundo'],['伊格纳西奥','Ignacio'],['拉米罗','Ramiro'],['贡萨洛','Gonzalo'],['埃塞基耶尔','Ezequiel'],['莱安德罗','Leandro'],['马克西米利亚诺','Maximiliano'],['埃尔南','Hernan'],['达米安','Damian']],
    last: [['冈萨雷斯','Gonzalez'],['罗德里格斯','Rodriguez'],['戈麦斯','Gomez'],['费尔南德斯','Fernandez'],['洛佩斯','Lopez'],['迪亚斯','Diaz'],['马丁内斯','Martinez'],['佩雷斯','Perez'],['加西亚','Garcia'],['桑切斯','Sanchez'],['罗梅罗','Romero'],['索萨','Sosa'],['托雷斯','Torres'],['阿尔瓦雷斯','Alvarez'],['鲁伊斯','Ruiz'],['拉米雷斯','Ramirez'],['弗洛雷斯','Flores'],['贝尼特斯','Benitez'],['阿科斯塔','Acosta'],['梅迪纳','Medina'],['埃雷拉','Herrera'],['苏亚雷斯','Suarez'],['阿吉雷','Aguirre'],['佩雷拉','Pereyra']]
  },
  克罗地亚: {
    first: [['伊万','Ivan'],['马尔科','Marko'],['约瑟普','Josip'],['安特','Ante'],['卢卡','Luka'],['马特','Mate'],['尼古拉','Nikola'],['克雷希米尔','Kresimir'],['达米尔','Damir'],['兹沃尼米尔','Zvonimir'],['托米斯拉夫','Tomislav'],['戈兰','Goran'],['德拉甘','Dragan'],['布兰科','Branko'],['伊维察','Ivica'],['马林','Marin'],['多马戈伊','Domagoj'],['克里斯蒂安','Kristijan'],['达里奥','Dario'],['罗伯特','Robert'],['伊戈尔','Igor'],['博扬','Bojan'],['韦德兰','Vedran'],['姆拉登','Mladen']],
    last: [['霍尔瓦特','Horvat'],['科瓦切维奇','Kovacevic'],['巴比奇','Babic'],['马里奇','Maric'],['尤里奇','Juric'],['诺瓦克','Novak'],['科瓦奇','Kovac'],['武科维奇','Vukovic'],['克内热维奇','Knezevic'],['马尔科维奇','Markovic'],['佩特罗维奇','Petrovic'],['姆利纳尔','Mlinar'],['拉迪奇','Radic'],['托米奇','Tomic'],['帕夫洛维奇','Pavlovic'],['布拉热维奇','Blazevic'],['格兰迪奇','Grandic'],['兹拉塔尔','Zlatar'],['塞萨尔','Sesar'],['武克','Vuk'],['克拉列维奇','Kraljevic'],['巴里奇','Baric'],['杜达','Duda'],['利维奇','Livic']]
  },
  丹麦: {
    first: [['诺亚','Noah'],['威廉','William'],['奥斯卡','Oscar'],['卢卡斯','Lucas'],['阿尔弗雷德','Alfred'],['卡尔','Carl'],['奥利弗','Oliver'],['埃米尔','Emil'],['维克多','Victor'],['马格努斯','Magnus'],['弗雷德里克','Frederik'],['米克尔','Mikkel'],['拉斯穆斯','Rasmus'],['约纳斯','Jonas'],['卡斯帕','Kasper'],['莫滕','Morten'],['拉斯','Lars'],['彼得','Peter'],['托马斯','Thomas'],['马丁','Martin'],['亨里克','Henrik'],['耶斯佩','Jesper'],['克里斯蒂安','Christian'],['尼尔斯','Niels']],
    last: [['尼尔森','Nielsen'],['延森','Jensen'],['汉森','Hansen'],['佩德森','Pedersen'],['安德森','Andersen'],['克里斯滕森','Christensen'],['拉森','Larsen'],['索伦森','Sorensen'],['拉斯穆森','Rasmussen'],['约根森','Jorgensen'],['佩特森','Petersen'],['马德森','Madsen'],['克里斯蒂安森','Kristensen'],['奥尔森','Olsen'],['汤姆森','Thomsen'],['波尔森','Poulsen'],['约翰森','Johansen'],['莫勒','Moller'],['莫滕森','Mortensen'],['尼尔森','Nielsen'],['克努森','Knudsen'],['雅各布森','Jakobsen'],['延森','Jensen'],['弗雷德里克森','Frederiksen']]
  },
  瑞典: {
    first: [['威廉','William'],['利亚姆','Liam'],['诺亚','Noah'],['奥利弗','Oliver'],['卢卡斯','Lucas'],['胡戈','Hugo'],['奥斯卡','Oscar'],['埃利亚斯','Elias'],['亚当','Adam'],['马特奥','Matteo'],['尼尔斯','Nils'],['卡尔','Karl'],['埃里克','Erik'],['安德斯','Anders'],['约翰','Johan'],['佩尔','Per'],['拉斯','Lars'],['米卡埃尔','Mikael'],['弗雷德里克','Fredrik'],['马丁','Martin'],['丹尼尔','Daniel'],['马库斯','Marcus'],['克里斯蒂安','Christian'],['约纳斯','Jonas']],
    last: [['安德森','Andersson'],['约翰松','Johansson'],['卡尔松','Karlsson'],['尼尔松','Nilsson'],['埃里克松','Eriksson'],['拉松','Larsson'],['奥尔松','Olsson'],['佩尔松','Persson'],['斯文松','Svensson'],['古斯塔夫松','Gustafsson'],['佩特松','Pettersson'],['琼松','Jonsson'],['扬松','Jansson'],['汉松','Hansson'],['本特松','Bengtsson'],['约恩松','Jonsson'],['林德贝里','Lindberg'],['雅各布松','Jakobsson'],['马格努松','Magnusson'],['奥洛夫松','Olofsson'],['林德斯特伦','Lindstrom'],['林德奎斯特','Lindqvist'],['林德格伦','Lindgren'],['贝里','Berg']]
  },
  挪威: {
    first: [['诺亚','Noah'],['利亚姆','Liam'],['奥利弗','Oliver'],['卢卡斯','Lucas'],['威廉','William'],['埃米尔','Emil'],['奥斯卡','Oscar'],['菲利普','Filip'],['亚历山大','Alexander'],['雅各布','Jakob'],['马格努斯','Magnus'],['克里斯蒂安','Kristian'],['安德烈亚斯','Andreas'],['托马斯','Thomas'],['拉斯','Lars'],['扬','Jan'],['佩尔','Per'],['奥勒','Ole'],['埃里克','Erik'],['比约恩','Bjorn'],['特龙德','Trond'],['斯韦恩','Svein'],['哈拉尔德','Harald'],['西居尔','Sigurd']],
    last: [['汉森','Hansen'],['约翰森','Johansen'],['奥尔森','Olsen'],['拉森','Larsen'],['安德森','Andersen'],['佩德森','Pedersen'],['尼尔森','Nilsen'],['克里斯蒂安森','Kristiansen'],['延森','Jensen'],['卡尔森','Karlsen'],['约翰森','Johnsen'],['佩特森','Pettersen'],['埃里克森','Eriksen'],['贝里','Berg'],['豪根','Haugen'],['哈根','Hagen'],['约翰森','Johannessen'],['安德烈亚森','Andreassen'],['雅各布森','Jacobsen'],['哈尔沃森','Halvorsen'],['伦德','Lund'],['索伦森','Sorensen'],['雅各布森','Jakobsen'],['莫恩','Moen']]
  },
  比利时: {
    first: [['诺亚','Noah'],['利亚姆','Liam'],['卢卡斯','Lucas'],['路易斯','Louis'],['亚当','Adam'],['于勒','Jules'],['拉斐尔','Raphael'],['阿图尔','Arthur'],['维克多','Victor'],['胡戈','Hugo'],['托马斯','Thomas'],['尼古拉','Nicolas'],['皮埃尔','Pierre'],['让','Jean'],['米歇尔','Michel'],['菲利普','Philippe'],['马克','Marc'],['迪迪埃','Didier'],['帕特里克','Patrick'],['斯特凡','Stephane'],['扬','Jan'],['彼得','Peter'],['迪克','Dirk'],['巴特','Bart']],
    last: [['佩特斯','Peeters'],['扬森斯','Janssens'],['马斯','Maes'],['雅各布斯','Jacobs'],['默滕斯','Mertens'],['威廉姆斯','Willems'],['克拉埃斯','Claes'],['古森斯','Goossens'],['沃特斯','Wouters'],['德斯梅特','De Smet'],['杜布瓦','Dubois'],['兰伯特','Lambert'],['马丁','Martin'],['杜蒙','Dumont'],['勒鲁瓦','Leroy'],['西蒙','Simon'],['米歇尔','Michel'],['勒克莱尔','Leclercq'],['勒罗伊','Leroy'],['勒费弗尔','Lefebvre'],['勒布伦','Lebrun'],['勒热纳','Lejeune'],['勒马尔','Lemaire'],['勒格朗','Legrand']]
  },
  美国: {
    first: [['利亚姆','Liam'],['诺亚','Noah'],['奥利弗','Oliver'],['詹姆斯','James'],['以利亚','Elijah'],['威廉','William'],['亨利','Henry'],['卢卡斯','Lucas'],['本杰明','Benjamin'],['西奥多','Theodore'],['杰克','Jack'],['莱维','Levi'],['亚历山大','Alexander'],['杰克逊','Jackson'],['马特奥','Mateo'],['丹尼尔','Daniel'],['迈克尔','Michael'],['伊桑','Ethan'],['梅森','Mason'],['洛根','Logan'],['卢克','Luke'],['瑞安','Ryan'],['凯文','Kevin'],['布莱恩','Brian']],
    last: [['史密斯','Smith'],['约翰逊','Johnson'],['威廉姆斯','Williams'],['布朗','Brown'],['琼斯','Jones'],['加西亚','Garcia'],['米勒','Miller'],['戴维斯','Davis'],['罗德里格斯','Rodriguez'],['马丁内斯','Martinez'],['埃尔南德斯','Hernandez'],['洛佩斯','Lopez'],['冈萨雷斯','Gonzalez'],['威尔逊','Wilson'],['安德森','Anderson'],['托马斯','Thomas'],['泰勒','Taylor'],['摩尔','Moore'],['杰克逊','Jackson'],['马丁','Martin'],['李','Lee'],['佩雷斯','Perez'],['汤普森','Thompson'],['怀特','White']]
  },
  日本: {
    first: [['莲','Ren'],['悠真','Yuma'],['阳翔','Haruto'],['凑','Minato'],['苍','Ao'],['树','Itsuki'],['翔','Sho'],['大和','Yamato'],['颯太','Sota'],['阳向','Hinata'],['健太','Kenta'],['翔太','Shota'],['拓海','Takumi'],['直树','Naoki'],['和也','Kazuya'],['达也','Tatsuya'],['浩二','Koji'],['正人','Masato'],['雄太','Yuta'],['亮','Ryo'],['聪','Satoshi'],['武','Takeshi'],['宏','Hiroshi'],['博','Hiroshi']],
    last: [['佐藤','Sato'],['铃木','Suzuki'],['高桥','Takahashi'],['田中','Tanaka'],['伊藤','Ito'],['渡边','Watanabe'],['山本','Yamamoto'],['中村','Nakamura'],['小林','Kobayashi'],['加藤','Kato'],['吉田','Yoshida'],['山田','Yamada'],['佐佐木','Sasaki'],['山口','Yamaguchi'],['松本','Matsumoto'],['井上','Inoue'],['木村','Kimura'],['林','Hayashi'],['斋藤','Saito'],['清水','Shimizu'],['山崎','Yamazaki'],['森','Mori'],['池田','Ikeda'],['桥本','Hashimoto']]
  },
  韩国: {
    first: [['民俊','Minjun'],['瑞俊','Seojun'],['道允','Doyoon'],['艺俊','Yejun'],['时宇','Siwoo'],['河俊','Hajun'],['朱元','Juwon'],['智浩','Jiho'],['俊宇','Junwoo'],['宇镇','Woojin'],['贤宇','Hyunwoo'],['建宇','Geonwoo'],['泰阳','Taeyang'],['俊赫','Junhyuk'],['敏哲','Mincheol'],['东贤','Donghyun'],['成民','Sungmin'],['在勋','Jaehoon'],['英洙','Youngsoo'],['正浩','Jungho'],['泰民','Taemin'],['俊永','Junyoung'],['浩俊','Hojun'],['志勋','Jihoon']],
    last: [['金','Kim'],['李','Lee'],['朴','Park'],['崔','Choi'],['郑','Jung'],['姜','Kang'],['赵','Cho'],['尹','Yoon'],['张','Jang'],['林','Lim'],['韩','Han'],['吴','Oh'],['徐','Seo'],['申','Shin'],['权','Kwon'],['黄','Hwang'],['安','Ahn'],['宋','Song'],['杨','Yang'],['孙','Son'],['裴','Bae'],['曹','Cho'],['许','Heo'],['柳','Yoo']]
  },
  中国: {
    first: [['伟','Wei'],['强','Qiang'],['磊','Lei'],['洋','Yang'],['俊','Jun'],['勇','Yong'],['杰','Jie'],['涛','Tao'],['明','Ming'],['超','Chao'],['俊杰','Junjie'],['华','Hua'],['玉龙','Yulong'],['建国','Jianguo'],['建军','Jianjun'],['建平','Jianping'],['志强','Zhiqiang'],['志明','Zhiming'],['海涛','Haitao'],['海峰','Haifeng'],['文博','Wenbo'],['子涵','Zihan'],['子轩','Zixuan'],['浩然','Haoran']],
    last: [['王','Wang'],['李','Li'],['张','Zhang'],['刘','Liu'],['陈','Chen'],['杨','Yang'],['黄','Huang'],['赵','Zhao'],['周','Zhou'],['吴','Wu'],['徐','Xu'],['孙','Sun'],['胡','Hu'],['朱','Zhu'],['郭','Guo'],['何','He'],['林','Lin'],['罗','Luo'],['梁','Liang'],['郑','Zheng'],['谢','Xie'],['宋','Song'],['唐','Tang'],['冯','Feng']]
  },
  尼日利亚: {
    first: [['奇迪','Chidi'],['埃梅卡','Emeka'],['奥卢瓦塞恩','Oluwaseun'],['阿德巴约','Adebayo'],['易卜拉欣','Ibrahim'],['穆萨','Musa'],['优素福','Yusuf'],['阿卜杜拉希','Abdullahi'],['奇内杜','Chinedu'],['奥比纳','Obinna'],['特米托普','Temitope'],['奥拉通吉','Olatunji'],['巴巴通德','Babatunde'],['塞贡','Segun'],['凯欣德','Kehinde'],['塔约','Tayo'],['乌切','Uche'],['恩纳姆迪','Nnamdi'],['奥克丘库','Okechukwu'],['奇布佐','Chibuzo'],['阿德瓦莱','Adewale'],['奥卢费米','Olufemi'],['易卜拉希姆','Ibrahim'],['萨尼','Sani']],
    last: [['奥卡福','Okafor'],['阿德耶米','Adeyemi'],['巴洛贡','Balogun'],['奥耶莱克','Oyeleke'],['穆罕默德','Mohammed'],['伊布拉欣','Ibrahim'],['阿巴斯','Abbas'],['奥贡莱耶','Ogunleye'],['阿金耶米','Akinyemi'],['奥拉尼佩昆','Olanipekun'],['埃泽','Eze'],['恩沃苏','Nwosu'],['奥比','Obi'],['阿德莱克','Adeleke'],['奥耶德勒','Oyedele'],['阿金托拉','Akintola'],['奥杜杜瓦','Oduduwa'],['阿贾伊','Ajayi'],['奥耶巴米吉','Oyebamiji'],['阿金拉德','Akinlade'],['奥耶坎','Oyekan'],['阿金索托','Akinsoto'],['奥耶泰德','Oyetade'],['阿金博拉','Akinbola']]
  },
  塞内加尔: {
    first: [['穆萨','Moussa'],['马马杜','Mamadou'],['易卜拉希马','Ibrahima'],['阿卜杜拉耶','Abdoulaye'],['谢赫','Cheikh'],['奥斯曼','Ousmane'],['阿马杜','Amadou'],['穆罕默德','Mohamed'],['阿利乌','Aliou'],['巴巴卡尔','Babacar'],['塞里涅','Serigne'],['帕佩','Pape'],['拉明','Lamine'],['穆斯塔法','Moustapha'],['哈桑','Hassane'],['伊德里萨','Idrissa'],['阿桑','Assane'],['迪乌夫','Diouf'],['法鲁','Fallou'],['莫杜','Modou'],['萨利乌','Saliou'],['优素福','Youssouf'],['阿卜杜','Abdou'],['马利克','Malick']],
    last: [['恩迪亚耶','Ndiaye'],['迪奥普','Diop'],['法尔','Fall'],['萨尔','Sarr'],['盖伊','Gueye'],['恩多耶','Ndoye'],['巴','Ba'],['西','Sy'],['迪亚洛','Diallo'],['卡马拉','Camara'],['巴里','Barry'],['索乌','Sow'],['迪亚涅','Diagne'],['塞克','Seck'],['姆巴耶','Mbaye'],['法耶','Faye'],['恩贡','Ngom'],['萨涅','Sagne'],['迪乌夫','Diouf'],['盖伊','Gueye'],['萨尔','Sarr'],['巴','Ba'],['迪奥普','Diop'],['恩迪亚耶','Ndiaye']]
  },
  摩洛哥: {
    first: [['穆罕默德','Mohammed'],['优素福','Youssef'],['艾哈迈德','Ahmed'],['哈桑','Hassan'],['奥马尔','Omar'],['哈立德','Khalid'],['拉希德','Rachid'],['萨米尔','Samir'],['卡里姆','Karim'],['纳比尔','Nabil'],['哈基姆','Hakim'],['阿明','Amine'],['梅赫迪','Mehdi'],['索菲安','Sofiane'],['阿纳斯','Anas'],['伊利亚斯','Ilyas'],['哈姆扎','Hamza'],['阿尤布','Ayoub'],['奥特曼','Othmane'],['扎卡里亚','Zakaria'],['阿卜杜勒','Abdel'],['穆拉德','Mourad'],['塔里克','Tarik'],['希沙姆','Hicham']],
    last: [['本萨利赫','Bensalah'],['阿拉维','Alaoui'],['本纳尼','Bennani'],['塔齐','Tazi'],['法西','Fassi'],['本基兰','Benkirane'],['切拉比','Cherkaoui'],['哈吉','Hajji'],['本奥马尔','Benomar'],['拉米','Rami'],['哈达德','Haddad'],['纳赛里','Nasseri'],['本穆萨','Benmoussa'],['卡德里','Kadri'],['哈利勒','Khalil'],['阿齐兹','Aziz'],['哈比比','Habibi'],['萨巴希','Sabahi'],['哈米迪','Hamidi'],['拉希迪','Rachidi'],['萨米里','Samiri'],['卡里米','Karimi'],['纳比利','Nabili'],['哈基米','Hakimi']]
  },
  乌拉圭: {
    first: [['圣地亚哥','Santiago'],['马特奥','Mateo'],['胡安','Juan'],['费利佩','Felipe'],['本哈明','Benjamin'],['华金','Joaquin'],['卢卡斯','Lucas'],['马丁','Martin'],['尼古拉斯','Nicolas'],['阿古斯丁','Agustin'],['托马斯','Tomas'],['马蒂亚斯','Matias'],['塞巴斯蒂安','Sebastian'],['加布里埃尔','Gabriel'],['法昆多','Facundo'],['伊格纳西奥','Ignacio'],['贡萨洛','Gonzalo'],['埃塞基耶尔','Ezequiel'],['莱安德罗','Leandro'],['埃尔南','Hernan'],['达米安','Damian'],['迭戈','Diego'],['费德里科','Federico'],['布鲁诺','Bruno']],
    last: [['冈萨雷斯','Gonzalez'],['罗德里格斯','Rodriguez'],['戈麦斯','Gomez'],['费尔南德斯','Fernandez'],['洛佩斯','Lopez'],['迪亚斯','Diaz'],['马丁内斯','Martinez'],['佩雷斯','Perez'],['加西亚','Garcia'],['桑切斯','Sanchez'],['罗梅罗','Romero'],['索萨','Sosa'],['托雷斯','Torres'],['阿尔瓦雷斯','Alvarez'],['鲁伊斯','Ruiz'],['拉米雷斯','Ramirez'],['弗洛雷斯','Flores'],['贝尼特斯','Benitez'],['阿科斯塔','Acosta'],['梅迪纳','Medina'],['埃雷拉','Herrera'],['苏亚雷斯','Suarez'],['阿吉雷','Aguirre'],['佩雷拉','Pereyra']]
  },
  哥伦比亚: {
    first: [['圣地亚哥','Santiago'],['塞巴斯蒂安','Sebastian'],['马特奥','Mateo'],['尼古拉斯','Nicolas'],['萨穆埃尔','Samuel'],['亚历杭德罗','Alejandro'],['胡安','Juan'],['达尼埃尔','Daniel'],['加布里埃尔','Gabriel'],['安德烈斯','Andres'],['卡米洛','Camilo'],['费利佩','Felipe'],['胡利安','Julian'],['大卫','David'],['卡洛斯','Carlos'],['豪尔赫','Jorge'],['路易斯','Luis'],['米格尔','Miguel'],['拉斐尔','Rafael'],['奥斯卡','Oscar'],['伊万','Ivan'],['埃德温','Edwin'],['哈梅斯','James'],['埃斯泰班','Esteban']],
    last: [['罗德里格斯','Rodriguez'],['戈麦斯','Gomez'],['冈萨雷斯','Gonzalez'],['马丁内斯','Martinez'],['加西亚','Garcia'],['洛佩斯','Lopez'],['埃尔南德斯','Hernandez'],['桑切斯','Sanchez'],['拉米雷斯','Ramirez'],['托雷斯','Torres'],['迪亚斯','Diaz'],['巴尔加斯','Vargas'],['卡斯特罗','Castro'],['奥尔蒂斯','Ortiz'],['戈麦斯','Gomez'],['梅迪纳','Medina'],['埃雷拉','Herrera'],['苏亚雷斯','Suarez'],['阿吉雷','Aguirre'],['佩雷拉','Pereyra'],['罗哈斯','Rojas'],['莫雷诺','Moreno'],['希门尼斯','Jimenez'],['穆尼奥斯','Munoz']]
  }
};

export const NAME_POOL_NATIONALITIES = Object.keys(NAME_POOLS);

/** Deterministic-ish draw of a paired name for a nationality, avoiding used names. */
export function drawPairedName(
  nationality: string,
  usedNames: Set<string> | undefined,
  rand: () => number
): { name: string; englishName: string } {
  const pool = NAME_POOLS[nationality] ?? NAME_POOLS['英格兰'];
  for (let attempt = 0; attempt < 80; attempt++) {
    const first = pool.first[Math.floor(rand() * pool.first.length)];
    const last = pool.last[Math.floor(rand() * pool.last.length)];
    const name = `${first[0]}·${last[0]}`;
    const englishName = `${first[1]} ${last[1]}`;
    if (!usedNames || (!usedNames.has(name) && !usedNames.has(englishName))) {
      usedNames?.add(name);
      usedNames?.add(englishName);
      return { name, englishName };
    }
  }
  // Extremely defensive fallback: three-part name stays unique.
  const first = pool.first[Math.floor(rand() * pool.first.length)];
  const mid = pool.first[Math.floor(rand() * pool.first.length)];
  const last = pool.last[Math.floor(rand() * pool.last.length)];
  const name = `${first[0]}·${mid[0]}·${last[0]}`;
  const englishName = `${first[1]} ${mid[1]} ${last[1]}`;
  usedNames?.add(name);
  usedNames?.add(englishName);
  return { name, englishName };
}
