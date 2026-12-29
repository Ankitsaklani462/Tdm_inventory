// Item numbers and models as printed on the press-line plan sheets.
const t1000 = `59121-55T00|YTA MC+YTB+YED HB
59411-68P00|YED HB
59461-68P00|YED HB
72381-74T00|YTB
61316-68P00|YED HB
61326-68P00|YED HB
63222|YED HB
63622|YED HB
58621-58U00|YY8
62126-62Q00|YTA MC
62326-62Q00|YTA MC
62721 YTB JAPAN|YTB JPN
62722 YTB JAPAN|YTB JPN
62126 EXP|EXP
62326 EXP|EXP
58725-58U00|YY8
59121-55T10|EXP
58721-58U00|YY8
58626-58U00|YY8
58726-58U00|YY8
58751|YY8
58651|YY8
58642-58U00|YY8
58625-58U00|YY8
58412-58U00|YY8
58312-58U00|YY8
58736-58U00(I)|YY8
58636-58U00 (R)|YY8
62621-58U00|YY8
61216-58U00|YY8
61215-58U00|YY8
61271-58U00|YY8`;
// code|model|opening stock|day requirement (plan sheet snapshot)
const t630 = `59232 NON COATED|YTB|280|1280
59282 NON COATED|YTB|1500|1280
46515-55T10|YED AXLE|1000|1486
46513-55T10|YED AXLE|2353|1486
46521-55T10|YED AXLE|2450|1486
46522-55T10|YED AXLE|2450|1486
46514-55T10|YED AXLE|300|1486
59232 COATED|EXP|0|75
46516-55T10|YED AXLE|2550|1486
59282 COATED|EXP|800|75`;
const parse = (text, line) => text.split('\n').map((l) => {
  const [code, model, open, req] = l.split('|');
  return { code, model, line, open: open ? Number(open) : null, req: req ? Number(req) : null };
});
// Every part is listed twice: the normal code, then its WIP (work in progress) code.
export const PARTS = [...parse(t630, '630T'), ...parse(t1000, '1000T')]
  .flatMap((p) => [p, { ...p, code: `${p.code} WIP`, open: null, req: null }]);
