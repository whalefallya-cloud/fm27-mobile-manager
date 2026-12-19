import type { ClubTrophyGroup } from '../../types/game';

/**
 * Verified historical major trophy honors across European clubs (through 2025/26 season).
 * Prevents placeholder years from showing up on clubs like AC Milan or incomplete totals on Barcelona/Real Madrid.
 */
export const REAL_CLUB_HONOURS: Record<string, ClubTrophyGroup[]> = {
  // ================= ENGLAND =================
  liverpool: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 6, years: ['2018/19', '2004/05', '1983/84', '1980/81', '1977/78', '1976/77'] },
    { competitionName: '世界俱乐部杯冠军', category: 'cwc', totalCount: 1, years: ['2019'] },
    { competitionName: '欧联杯冠军', category: 'uel', totalCount: 3, years: ['2000/01', '1975/76', '1972/73'] },
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 20, years: ['2024/25', '2019/20', '1989/90', '1987/88', '1985/86', '1983/84', '1982/83', '1981/82'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 8, years: ['2021/22', '2005/06', '2000/01', '1991/92', '1988/89', '1985/86'] }
  ],
  man_utd: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 3, years: ['2007/08', '1998/99', '1967/68'] },
    { competitionName: '欧联杯冠军', category: 'uel', totalCount: 1, years: ['2016/17'] },
    { competitionName: '世界俱乐部杯冠军', category: 'cwc', totalCount: 2, years: ['2008', '1999'] },
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 20, years: ['2012/13', '2010/11', '2008/09', '2007/08', '2006/07', '2002/03', '2000/01', '1999/00'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 13, years: ['2023/24', '2015/16', '2003/04', '1998/99', '1995/96', '1993/94'] }
  ],
  arsenal: [
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 14, years: ['2025/26', '2003/04', '2001/02', '1997/98', '1990/91', '1988/89', '1970/71', '1952/53'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 14, years: ['2019/20', '2016/17', '2014/15', '2013/14', '2004/05', '2002/03', '2001/02'] }
  ],
  man_city: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 1, years: ['2022/23'] },
    { competitionName: '世界俱乐部杯冠军', category: 'cwc', totalCount: 1, years: ['2023'] },
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 10, years: ['2023/24', '2022/23', '2021/22', '2020/21', '2018/19', '2017/18', '2013/14', '2011/12'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 7, years: ['2022/23', '2018/19', '2010/11', '1968/69', '1955/56'] }
  ],
  chelsea: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 2, years: ['2020/21', '2011/12'] },
    { competitionName: '世界俱乐部杯冠军', category: 'cwc', totalCount: 2, years: ['2025', '2021'] },
    { competitionName: '欧联杯冠军', category: 'uel', totalCount: 2, years: ['2018/19', '2012/13'] },
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 6, years: ['2016/17', '2014/15', '2009/10', '2005/06', '2004/05', '1954/55'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 8, years: ['2017/18', '2011/12', '2009/10', '2008/09', '2006/07', '1999/00'] }
  ],
  tottenham: [
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 3, years: ['2024/25', '1983/84', '1971/72'] },
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 2, years: ['1960/61', '1950/51'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 8, years: ['1990/91', '1981/82', '1980/81', '1966/67', '1961/62', '1960/61'] }
  ],
  aston_villa: [
    { competitionName: '欧冠 / 冠军杯冠军', category: 'ucl', totalCount: 1, years: ['1981/82'] },
    { competitionName: '欧联杯冠军', category: 'uel', totalCount: 1, years: ['2025/26'] },
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 7, years: ['1980/81', '1909/10', '1899/00', '1898/99', '1896/97', '1895/96', '1893/94'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 7, years: ['1956/57', '1919/20', '1912/13', '1904/05'] }
  ],
  everton: [
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 9, years: ['1986/87', '1984/85', '1969/70', '1962/63', '1938/39', '1931/32'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 5, years: ['1994/95', '1983/84', '1965/66', '1932/33', '1905/06'] }
  ],
  newcastle: [
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 4, years: ['1926/27', '1908/09', '1906/07', '1904/05'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 6, years: ['1954/55', '1951/52', '1950/51', '1931/32', '1923/24', '1909/10'] }
  ],
  nottingham_forest: [
    { competitionName: '欧冠 / 冠军杯冠军', category: 'ucl', totalCount: 2, years: ['1979/80', '1978/79'] },
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 1, years: ['1977/78'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 2, years: ['1958/59', '1897/98'] }
  ],
  leicester: [
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 1, years: ['2015/16'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 1, years: ['2020/21'] }
  ],
  west_ham: [
    { competitionName: '欧协联冠军', category: 'uel', totalCount: 1, years: ['2022/23'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 3, years: ['1979/80', '1974/75', '1963/64'] }
  ],
  wolves: [
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 3, years: ['1958/59', '1957/58', '1953/54'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 4, years: ['1959/60', '1948/49', '1907/08', '1892/93'] }
  ],
  sunderland: [
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 6, years: ['1935/36', '1912/13', '1901/02', '1894/95', '1892/93', '1891/92'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 2, years: ['1972/73', '1936/37'] }
  ],
  leeds: [
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 3, years: ['1991/92', '1973/74', '1968/69'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 1, years: ['1971/72'] }
  ],
  blackburn: [
    { competitionName: '英格兰顶级联赛冠军', category: 'league', totalCount: 3, years: ['1994/95', '1913/14', '1911/12'] },
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 6, years: ['1927/28', '1890/91', '1889/90', '1885/86'] }
  ],
  crystal_palace: [
    { competitionName: '英格兰足总杯冠军', category: 'cup', totalCount: 1, years: ['2024/25'] }
  ],

  // ================= SPAIN =================
  real_madrid: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 15, years: ['2023/24', '2021/22', '2017/18', '2016/17', '2015/16', '2013/14', '2001/02', '1999/00', '1997/98', '1965/66'] },
    { competitionName: '世界俱乐部杯冠军', category: 'cwc', totalCount: 5, years: ['2022', '2018', '2017', '2016', '2014'] },
    { competitionName: '西班牙甲级联赛冠军', category: 'league', totalCount: 36, years: ['2023/24', '2021/22', '2019/20', '2016/17', '2011/12', '2007/08', '2006/07', '2002/03'] },
    { competitionName: '西班牙国王杯冠军', category: 'cup', totalCount: 20, years: ['2022/23', '2013/14', '2010/11', '1992/93', '1988/89'] }
  ],
  barcelona: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 5, years: ['2014/15', '2010/11', '2008/09', '2005/06', '1991/92'] },
    { competitionName: '世界俱乐部杯冠军', category: 'cwc', totalCount: 3, years: ['2015', '2011', '2009'] },
    { competitionName: '西班牙甲级联赛冠军', category: 'league', totalCount: 29, years: ['2025/26', '2024/25', '2022/23', '2018/19', '2017/18', '2015/16', '2014/15', '2012/13'] },
    { competitionName: '西班牙国王杯冠军', category: 'cup', totalCount: 32, years: ['2024/25', '2020/21', '2017/18', '2016/17', '2015/16', '2014/15'] }
  ],
  atletico: [
    { competitionName: '欧联杯冠军', category: 'uel', totalCount: 3, years: ['2017/18', '2011/12', '2009/10'] },
    { competitionName: '西班牙甲级联赛冠军', category: 'league', totalCount: 11, years: ['2020/21', '2013/14', '1995/96', '1976/77', '1972/73', '1969/70'] },
    { competitionName: '西班牙国王杯冠军', category: 'cup', totalCount: 10, years: ['2012/13', '1995/96', '1991/92', '1990/91', '1984/85'] }
  ],
  athletic_bilbao: [
    { competitionName: '西班牙甲级联赛冠军', category: 'league', totalCount: 8, years: ['1983/84', '1982/83', '1955/56', '1942/43', '1935/36', '1933/34'] },
    { competitionName: '西班牙国王杯冠军', category: 'cup', totalCount: 24, years: ['2023/24', '1983/84', '1972/73', '1968/69', '1957/58', '1955/56'] }
  ],
  valencia: [
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 1, years: ['2003/04'] },
    { competitionName: '西班牙甲级联赛冠军', category: 'league', totalCount: 6, years: ['2003/04', '2001/02', '1970/71', '1946/47', '1943/44', '1941/42'] },
    { competitionName: '西班牙国王杯冠军', category: 'cup', totalCount: 8, years: ['2018/19', '2007/08', '1998/99', '1978/79', '1966/67'] }
  ],
  sevilla: [
    { competitionName: '欧联杯冠军', category: 'uel', totalCount: 7, years: ['2022/23', '2019/20', '2015/16', '2014/15', '2013/14', '2006/07', '2005/06'] },
    { competitionName: '西班牙甲级联赛冠军', category: 'league', totalCount: 1, years: ['1945/46'] },
    { competitionName: '西班牙国王杯冠军', category: 'cup', totalCount: 5, years: ['2009/10', '2006/07', '1947/48', '1939', '1935'] }
  ],
  villarreal: [
    { competitionName: '欧联杯冠军', category: 'uel', totalCount: 1, years: ['2020/21'] }
  ],
  real_sociedad: [
    { competitionName: '西班牙甲级联赛冠军', category: 'league', totalCount: 2, years: ['1981/82', '1980/81'] },
    { competitionName: '西班牙国王杯冠军', category: 'cup', totalCount: 3, years: ['2019/20', '1986/87', '1909'] }
  ],
  real_betis: [
    { competitionName: '西班牙甲级联赛冠军', category: 'league', totalCount: 1, years: ['1934/35'] },
    { competitionName: '西班牙国王杯冠军', category: 'cup', totalCount: 3, years: ['2021/22', '2004/05', '1976/77'] }
  ],
  deportivo: [
    { competitionName: '西班牙甲级联赛冠军', category: 'league', totalCount: 1, years: ['1999/00'] },
    { competitionName: '西班牙国王杯冠军', category: 'cup', totalCount: 2, years: ['2001/02', '1994/95'] }
  ],

  // ================= ITALY =================
  juventus: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 2, years: ['1995/96', '1984/85'] },
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 3, years: ['1992/93', '1989/90', '1976/77'] },
    { competitionName: '意大利甲级联赛冠军', category: 'league', totalCount: 36, years: ['2019/20', '2018/19', '2017/18', '2016/17', '2015/16', '2014/15', '2013/14', '2012/13'] },
    { competitionName: '意大利杯冠军', category: 'cup', totalCount: 15, years: ['2023/24', '2020/21', '2017/18', '2016/17', '2015/16', '2014/15'] }
  ],
  inter: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 3, years: ['2009/10', '1964/65', '1963/64'] },
    { competitionName: '世界俱乐部杯冠军', category: 'cwc', totalCount: 1, years: ['2010'] },
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 3, years: ['1997/98', '1993/94', '1990/91'] },
    { competitionName: '意大利甲级联赛冠军', category: 'league', totalCount: 21, years: ['2025/26', '2023/24', '2020/21', '2009/10', '2008/09', '2007/08', '2006/07', '2005/06'] },
    { competitionName: '意大利杯冠军', category: 'cup', totalCount: 9, years: ['2022/23', '2021/22', '2010/11', '2009/10', '2005/06', '2004/05'] }
  ],
  ac_milan: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 7, years: ['2006/07', '2002/03', '1993/94', '1989/90', '1988/89', '1968/69', '1962/63'] },
    { competitionName: '世界俱乐部杯冠军', category: 'cwc', totalCount: 1, years: ['2007'] },
    { competitionName: '意大利甲级联赛冠军', category: 'league', totalCount: 19, years: ['2021/22', '2010/11', '2003/04', '1998/99', '1995/96', '1993/94', '1992/93', '1991/92'] },
    { competitionName: '意大利杯冠军', category: 'cup', totalCount: 5, years: ['2002/03', '1976/77', '1972/73', '1971/72', '1966/67'] }
  ],
  napoli: [
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 1, years: ['1988/89'] },
    { competitionName: '意大利甲级联赛冠军', category: 'league', totalCount: 4, years: ['2024/25', '2022/23', '1989/90', '1986/87'] },
    { competitionName: '意大利杯冠军', category: 'cup', totalCount: 6, years: ['2019/20', '2013/14', '2011/12', '1986/87', '1975/76', '1961/62'] }
  ],
  roma: [
    { competitionName: '欧协联冠军', category: 'uel', totalCount: 1, years: ['2021/22'] },
    { competitionName: '意大利甲级联赛冠军', category: 'league', totalCount: 3, years: ['2000/01', '1982/83', '1941/42'] },
    { competitionName: '意大利杯冠军', category: 'cup', totalCount: 9, years: ['2007/08', '2006/07', '1990/91', '1985/86', '1983/84'] }
  ],
  lazio: [
    { competitionName: '意大利甲级联赛冠军', category: 'league', totalCount: 2, years: ['1999/00', '1973/74'] },
    { competitionName: '意大利杯冠军', category: 'cup', totalCount: 7, years: ['2018/19', '2012/13', '2008/09', '2003/04', '1999/00'] }
  ],
  fiorentina: [
    { competitionName: '意大利甲级联赛冠军', category: 'league', totalCount: 2, years: ['1968/69', '1955/56'] },
    { competitionName: '意大利杯冠军', category: 'cup', totalCount: 6, years: ['2000/01', '1995/96', '1974/75', '1965/66', '1960/61'] }
  ],
  bologna: [
    { competitionName: '意大利甲级联赛冠军', category: 'league', totalCount: 7, years: ['1963/64', '1940/41', '1938/39', '1936/37', '1935/36'] },
    { competitionName: '意大利杯冠军', category: 'cup', totalCount: 3, years: ['2024/25', '1973/74', '1969/70'] }
  ],
  atalanta: [
    { competitionName: '欧联杯冠军', category: 'uel', totalCount: 1, years: ['2023/24'] },
    { competitionName: '意大利杯冠军', category: 'cup', totalCount: 1, years: ['1962/63'] }
  ],
  torino: [
    { competitionName: '意大利甲级联赛冠军', category: 'league', totalCount: 7, years: ['1975/76', '1948/49', '1947/48', '1946/47', '1945/46'] },
    { competitionName: '意大利杯冠军', category: 'cup', totalCount: 5, years: ['1992/93', '1970/71', '1967/68', '1942/43', '1935/36'] }
  ],
  parma: [
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 2, years: ['1998/99', '1994/95'] },
    { competitionName: '意大利杯冠军', category: 'cup', totalCount: 3, years: ['2001/02', '1998/99', '1991/92'] }
  ],

  // ================= GERMANY =================
  bayern: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 6, years: ['2019/20', '2012/13', '2000/01', '1975/76', '1974/75', '1973/74'] },
    { competitionName: '世界俱乐部杯冠军', category: 'cwc', totalCount: 2, years: ['2020', '2013'] },
    { competitionName: '德国甲级联赛冠军', category: 'league', totalCount: 35, years: ['2025/26', '2024/25', '2022/23', '2021/22', '2020/21', '2019/20', '2018/19', '2017/18'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 20, years: ['2019/20', '2018/19', '2015/16', '2013/14', '2012/13', '2009/10'] }
  ],
  dortmund: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 1, years: ['1996/97'] },
    { competitionName: '德国甲级联赛冠军', category: 'league', totalCount: 8, years: ['2011/12', '2010/11', '2001/02', '1995/96', '1994/95', '1962/63'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 5, years: ['2020/21', '2016/17', '2011/12', '1988/89', '1964/65'] }
  ],
  leverkusen: [
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 1, years: ['1987/88'] },
    { competitionName: '德国甲级联赛冠军', category: 'league', totalCount: 1, years: ['2023/24'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 2, years: ['2023/24', '1992/93'] }
  ],
  gladbach: [
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 2, years: ['1978/79', '1974/75'] },
    { competitionName: '德国甲级联赛冠军', category: 'league', totalCount: 5, years: ['1976/77', '1975/76', '1974/75', '1970/71', '1969/70'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 3, years: ['1994/95', '1972/73', '1959/60'] }
  ],
  werder_bremen: [
    { competitionName: '德国甲级联赛冠军', category: 'league', totalCount: 4, years: ['2003/04', '1992/93', '1987/88', '1964/65'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 6, years: ['2008/09', '2003/04', '1998/99', '1993/94', '1990/91'] }
  ],
  stuttgart: [
    { competitionName: '德国甲级联赛冠军', category: 'league', totalCount: 5, years: ['2006/07', '1991/92', '1983/84', '1951/52', '1949/50'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 4, years: ['2024/25', '1996/97', '1957/58', '1953/54'] }
  ],
  hsv: [
    { competitionName: '欧冠 / 冠军杯冠军', category: 'ucl', totalCount: 1, years: ['1982/83'] },
    { competitionName: '德国甲级联赛冠军', category: 'league', totalCount: 6, years: ['1982/83', '1981/82', '1978/79', '1959/60'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 3, years: ['1986/87', '1975/76', '1962/63'] }
  ],
  schalke: [
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 1, years: ['1996/97'] },
    { competitionName: '德国顶级联赛冠军', category: 'league', totalCount: 7, years: ['1957/58', '1941/42', '1939/40', '1938/39', '1936/37'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 5, years: ['2010/11', '2001/02', '2000/01', '1971/72', '1937'] }
  ],
  frankfurt: [
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 2, years: ['2021/22', '1979/80'] },
    { competitionName: '德国顶级联赛冠军', category: 'league', totalCount: 1, years: ['1958/59'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 5, years: ['2017/18', '1987/88', '1980/81', '1974/75', '1973/74'] }
  ],
  koln: [
    { competitionName: '德国甲级联赛冠军', category: 'league', totalCount: 3, years: ['1977/78', '1963/64', '1961/62'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 4, years: ['1982/83', '1977/78', '1976/77', '1967/68'] }
  ],
  nurnberg: [
    { competitionName: '德国顶级联赛冠军', category: 'league', totalCount: 9, years: ['1967/68', '1960/61', '1947/48', '1935/36', '1926/27'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 4, years: ['2006/07', '1961/62', '1939', '1935'] }
  ],
  kaiserslautern: [
    { competitionName: '德国甲级联赛冠军', category: 'league', totalCount: 4, years: ['1997/98', '1990/91', '1952/53', '1950/51'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 2, years: ['1995/96', '1989/90'] }
  ],
  rb_leipzig: [
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 2, years: ['2022/23', '2021/22'] }
  ],
  wolfsburg: [
    { competitionName: '德国甲级联赛冠军', category: 'league', totalCount: 1, years: ['2008/09'] },
    { competitionName: '德国杯冠军', category: 'cup', totalCount: 1, years: ['2014/15'] }
  ],

  // ================= FRANCE =================
  psg: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 2, years: ['2025/26', '2024/25'] },
    { competitionName: '法国甲级联赛冠军', category: 'league', totalCount: 14, years: ['2025/26', '2024/25', '2023/24', '2022/23', '2021/22', '2019/20', '2018/19', '2017/18'] },
    { competitionName: '法国杯冠军', category: 'cup', totalCount: 16, years: ['2024/25', '2023/24', '2020/21', '2019/20', '2017/18', '2016/17'] }
  ],
  marseille: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 1, years: ['1992/93'] },
    { competitionName: '法国甲级联赛冠军', category: 'league', totalCount: 9, years: ['2009/10', '1991/92', '1990/91', '1989/90', '1988/89', '1971/72'] },
    { competitionName: '法国杯冠军', category: 'cup', totalCount: 10, years: ['1988/89', '1975/76', '1971/72', '1968/69'] }
  ],
  lyon: [
    { competitionName: '法国甲级联赛冠军', category: 'league', totalCount: 7, years: ['2007/08', '2006/07', '2005/06', '2004/05', '2003/04', '2002/03', '2001/02'] },
    { competitionName: '法国杯冠军', category: 'cup', totalCount: 5, years: ['2011/12', '2007/08', '1972/73', '1966/67', '1963/64'] }
  ],
  monaco: [
    { competitionName: '法国甲级联赛冠军', category: 'league', totalCount: 8, years: ['2016/17', '1999/00', '1996/97', '1987/88', '1981/82', '1977/78'] },
    { competitionName: '法国杯冠军', category: 'cup', totalCount: 5, years: ['1990/91', '1984/85', '1979/80', '1962/63', '1959/60'] }
  ],
  saint_etienne: [
    { competitionName: '法国甲级联赛冠军', category: 'league', totalCount: 10, years: ['1980/81', '1975/76', '1974/75', '1973/74', '1969/70', '1968/69'] },
    { competitionName: '法国杯冠军', category: 'cup', totalCount: 6, years: ['1976/77', '1974/75', '1973/74', '1969/70', '1967/68', '1961/62'] }
  ],
  lille: [
    { competitionName: '法国甲级联赛冠军', category: 'league', totalCount: 4, years: ['2020/21', '2010/11', '1953/54', '1945/46'] },
    { competitionName: '法国杯冠军', category: 'cup', totalCount: 6, years: ['2010/11', '1954/55', '1952/53', '1947/48', '1946/47', '1945/46'] }
  ],
  nantes: [
    { competitionName: '法国甲级联赛冠军', category: 'league', totalCount: 8, years: ['2000/01', '1994/95', '1982/83', '1979/80', '1976/77', '1972/73'] },
    { competitionName: '法国杯冠军', category: 'cup', totalCount: 4, years: ['2021/22', '1999/00', '1998/99', '1978/79'] }
  ],
  reims: [
    { competitionName: '法国甲级联赛冠军', category: 'league', totalCount: 6, years: ['1961/62', '1959/60', '1957/58', '1954/55', '1952/53', '1948/49'] },
    { competitionName: '法国杯冠军', category: 'cup', totalCount: 2, years: ['1957/58', '1949/50'] }
  ],

  // ================= NETHERLANDS =================
  ajax: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 4, years: ['1994/95', '1972/73', '1971/72', '1970/71'] },
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 1, years: ['1991/92'] },
    { competitionName: '荷兰甲级联赛冠军', category: 'league', totalCount: 36, years: ['2021/22', '2020/21', '2018/19', '2013/14', '2012/13', '2011/12', '2010/11', '2003/04'] },
    { competitionName: '荷兰杯冠军', category: 'cup', totalCount: 20, years: ['2020/21', '2018/19', '2009/10', '2006/07', '2005/06', '2001/02'] }
  ],
  psv: [
    { competitionName: '欧冠 / 冠军杯冠军', category: 'ucl', totalCount: 1, years: ['1987/88'] },
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 1, years: ['1977/78'] },
    { competitionName: '荷兰甲级联赛冠军', category: 'league', totalCount: 27, years: ['2025/26', '2024/25', '2023/24', '2017/18', '2015/16', '2014/15', '2007/08', '2006/07'] },
    { competitionName: '荷兰杯冠军', category: 'cup', totalCount: 11, years: ['2022/23', '2021/22', '2011/12', '2004/05', '1995/96'] }
  ],
  feyenoord: [
    { competitionName: '欧冠 / 冠军杯冠军', category: 'ucl', totalCount: 1, years: ['1969/70'] },
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 2, years: ['2001/02', '1973/74'] },
    { competitionName: '荷兰甲级联赛冠军', category: 'league', totalCount: 16, years: ['2022/23', '2016/17', '1998/99', '1992/93', '1983/84', '1973/74'] },
    { competitionName: '荷兰杯冠军', category: 'cup', totalCount: 14, years: ['2023/24', '2017/18', '2015/16', '2007/08', '1994/95'] }
  ],
  az_alkmaar: [
    { competitionName: '荷兰甲级联赛冠军', category: 'league', totalCount: 2, years: ['2008/09', '1980/81'] },
    { competitionName: '荷兰杯冠军', category: 'cup', totalCount: 4, years: ['2012/13', '1981/82', '1980/81', '1977/78'] }
  ],
  twente: [
    { competitionName: '荷兰甲级联赛冠军', category: 'league', totalCount: 1, years: ['2009/10'] },
    { competitionName: '荷兰杯冠军', category: 'cup', totalCount: 3, years: ['2010/11', '2000/01', '1976/77'] }
  ],

  // ================= PORTUGAL =================
  benfica: [
    { competitionName: '欧冠 / 冠军杯冠军', category: 'ucl', totalCount: 2, years: ['1961/62', '1960/61'] },
    { competitionName: '葡萄牙超级联赛冠军', category: 'league', totalCount: 38, years: ['2022/23', '2018/19', '2016/17', '2015/16', '2014/15', '2013/14', '2009/10', '2004/05'] },
    { competitionName: '葡萄牙杯冠军', category: 'cup', totalCount: 26, years: ['2016/17', '2013/14', '2003/04', '1995/96', '1992/93'] }
  ],
  porto: [
    { competitionName: '欧冠冠军', category: 'ucl', totalCount: 2, years: ['2003/04', '1986/87'] },
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 2, years: ['2010/11', '2002/03'] },
    { competitionName: '葡萄牙超级联赛冠军', category: 'league', totalCount: 31, years: ['2025/26', '2021/22', '2019/20', '2017/18', '2012/13', '2011/12', '2010/11', '2008/09'] },
    { competitionName: '葡萄牙杯冠军', category: 'cup', totalCount: 20, years: ['2023/24', '2022/23', '2021/22', '2019/20', '2010/11'] }
  ],
  sporting_cp: [
    { competitionName: '葡萄牙超级联赛冠军', category: 'league', totalCount: 21, years: ['2024/25', '2023/24', '2020/21', '2001/02', '1999/00', '1981/82'] },
    { competitionName: '葡萄牙杯冠军', category: 'cup', totalCount: 18, years: ['2024/25', '2018/19', '2014/15', '2007/08', '2006/07'] }
  ],
  braga: [
    { competitionName: '葡萄牙杯冠军', category: 'cup', totalCount: 3, years: ['2020/21', '2015/16', '1965/66'] }
  ],
  boavista: [
    { competitionName: '葡萄牙超级联赛冠军', category: 'league', totalCount: 1, years: ['2000/01'] },
    { competitionName: '葡萄牙杯冠军', category: 'cup', totalCount: 5, years: ['1996/97', '1991/92', '1978/79', '1975/76', '1974/75'] }
  ],

  // ================= OTHER EUROPEAN POWERHOUSES =================
  celtic: [
    { competitionName: '欧冠 / 冠军杯冠军', category: 'ucl', totalCount: 1, years: ['1966/67'] },
    { competitionName: '苏格兰顶级联赛冠军', category: 'league', totalCount: 55, years: ['2024/25', '2023/24', '2022/23', '2021/22', '2019/20', '2018/19'] }
  ],
  rangers: [
    { competitionName: '苏格兰顶级联赛冠军', category: 'league', totalCount: 55, years: ['2020/21', '2010/11', '2009/10', '2008/09', '2004/05'] }
  ],
  galatasaray: [
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 1, years: ['1999/00'] },
    { competitionName: '土耳其超级联赛冠军', category: 'league', totalCount: 25, years: ['2024/25', '2023/24', '2022/23', '2018/19', '2017/18'] }
  ],
  fenerbahce: [
    { competitionName: '土耳其超级联赛冠军', category: 'league', totalCount: 19, years: ['2013/14', '2010/11', '2006/07', '2004/05'] }
  ],
  crvena_zvezda: [
    { competitionName: '欧冠 / 冠军杯冠军', category: 'ucl', totalCount: 1, years: ['1990/91'] },
    { competitionName: '塞尔维亚顶级联赛冠军', category: 'league', totalCount: 36, years: ['2024/25', '2023/24', '2022/23', '2021/22', '2020/21'] }
  ],
  fcsb: [
    { competitionName: '欧冠 / 冠军杯冠军', category: 'ucl', totalCount: 1, years: ['1985/86'] },
    { competitionName: '罗马尼亚顶级联赛冠军', category: 'league', totalCount: 28, years: ['2024/25', '2023/24', '2014/15', '2013/14', '2012/13'] }
  ],
  shakhtar: [
    { competitionName: '欧联杯 / 联盟杯冠军', category: 'uel', totalCount: 1, years: ['2008/09'] },
    { competitionName: '乌克兰超级联赛冠军', category: 'league', totalCount: 15, years: ['2023/24', '2022/23', '2019/20', '2018/19'] }
  ],
  olympiacos: [
    { competitionName: '欧协联冠军', category: 'uel', totalCount: 1, years: ['2023/24'] },
    { competitionName: '希腊超级联赛冠军', category: 'league', totalCount: 48, years: ['2024/25', '2021/22', '2020/21', '2019/20'] }
  ]
};
