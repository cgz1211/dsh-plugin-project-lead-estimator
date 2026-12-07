import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { calculateQuote } from '../scripts/quote-math.mjs';

const make = (ranges, overrides = {}) => ({
  currency: 'CNY', unit: '万元', tax_basis: 'exclusive', price_type: 'sales',
  items: ranges.map(([low, high], i) => ({ id: `line-${i}`, name: `项目 ${i}`, low, high, price_basis: 'engineering_assumption' })),
  ...overrides,
});

test('旧报价八项正确合计为106—139，保留错误声明供审计', () => {
  const out = calculateQuote(make([[38,48],[26,30],[8,12],[7,10],[8,12],[6,9],[8,10],[5,8]], { claimed_total: { low: 106, high: 129 } }));
  assert.equal(out.ok, false);
  assert.deepEqual(out.effective_total, { low: '106', high: '139' });
  assert.equal(out.errors[0].code, 'TOTAL_MISMATCH');
  assert.deepEqual(out.errors[0].actual, { low: '106', high: '129' });
});

test('案例六项合计100—150，120为区间内建议数而非中点', () => {
  const out = calculateQuote(make([[35,50],[20,30],[12,20],[8,12],[20,28],[5,10]], { recommended_budget: 120 }));
  assert.equal(out.ok, true);
  assert.deepEqual(out.sales_total, { low: '100', high: '150' });
  assert.equal(out.recommended_budget, '120');
  assert.equal(out.counted_item_ids.length, 6);
});

test('跨境包内的运输、差旅明细不再次加入总额', () => {
  const data = make([[80,122],[20,28]]);
  data.items.push({ id: 'travel', name: '差旅明细', low: 8, high: 10, price_basis: 'engineering_assumption', included_in: 'line-1' });
  data.items.push({ id: 'freight', name: '运输明细', low: 3, high: 5, price_basis: 'engineering_assumption', included_in: 'line-1' });
  const out = calculateQuote(data);
  assert.equal(out.ok, true);
  assert.deepEqual(out.effective_total, { low: '100', high: '150' });
  assert.deepEqual(out.embedded_item_ids, ['travel', 'freight']);
});

test('80万元成本的25%毛利与25%成本加成不同', () => {
  const margin = calculateQuote(make([[80,80]], { price_type: 'cost', target_margin: 0.25 }));
  const markup = calculateQuote(make([[80,80]], { price_type: 'cost', markup_rate: '0.25' }));
  assert.equal(margin.ok, true);
  assert.equal(markup.ok, true);
  assert.deepEqual(margin.base_total, { low: '80', high: '80' });
  assert.deepEqual(margin.sales_total, { low: '106.666666', high: '106.666667' });
  assert.deepEqual(markup.sales_total, { low: '100', high: '100' });
});

test('销售报价禁止重复加利润；成本没有利润参数时保持成本性质', () => {
  assert.equal(calculateQuote(make([[80,80]], { target_margin: 0.25 })).errors[0].code, 'DOUBLE_PROFIT');
  const cost = calculateQuote(make([[80,80]], { price_type: 'cost' }));
  assert.equal(cost.ok, true);
  assert.equal(cost.sales_total, null);
  assert.equal(cost.total_basis, 'cost');
});

test('禁止混合金额单位、币种和税费口径', () => {
  for (const [field, value] of [['unit','元'], ['currency','AUD'], ['tax_basis','inclusive'], ['price_type','cost']]) {
    const data = make([[10,20]]);
    data.items[0][field] = value;
    assert.equal(calculateQuote(data).errors[0].code, 'MIXED_BASIS');
  }
});

test('拒绝负数、非有限数、反向区间及精度溢出', () => {
  for (const value of [-1, NaN, Infinity, '-0.1', '12万元', '1e6']) {
    assert.equal(calculateQuote(make([[value,20]])).ok, false);
  }
  assert.equal(calculateQuote(make([[21,20]])).errors[0].code, 'REVERSED_RANGE');
  assert.equal(calculateQuote(make([['0.0000001',1]])).errors[0].code, 'AMOUNT_PRECISION');
});

test('十进制金额相加无浮点误差，支持元单位', () => {
  const data = make([['0.1','0.1'],['0.2','0.2']], { unit: '元' });
  assert.deepEqual(calculateQuote(data).effective_total, { low: '0.3', high: '0.3' });
});

test('非法单位对象不会绕过校验；大金额必须用精确字符串', () => {
  assert.equal(calculateQuote(make([[1,2]], { unit: {} })).errors[0].code, 'INVALID_UNIT');
  assert.equal(calculateQuote(make([[100000000000,100000000000]])).errors[0].code, 'UNSAFE_NUMERIC_AMOUNT');
  const precise = calculateQuote(make([['100000000000','100000000000']]));
  assert.equal(precise.ok, true);
  assert.equal(precise.effective_total.low, '100000000000');
});

test('重复分项编号和顶层费用标识会报错', () => {
  const dupId = make([[1,2],[3,4]]);
  dupId.items[1].id = dupId.items[0].id;
  assert.equal(calculateQuote(dupId).errors[0].code, 'DUPLICATE_ID');
  const dupCharge = make([[1,2],[3,4]]);
  dupCharge.items.forEach((item) => item.charge_key = 'same-delivery');
  assert.equal(calculateQuote(dupCharge).errors[0].code, 'DUPLICATE_CHARGE');
});

test('父项不存在、嵌套与明细超过父项均报错', () => {
  const absent = make([[1,2]]);
  absent.items[0].included_in = 'missing';
  assert.equal(calculateQuote(absent).errors[0].code, 'UNKNOWN_PARENT');
  const nested = make([[10,20],[1,2],[1,2]]);
  nested.items[1].included_in = 'line-0';
  nested.items[2].included_in = 'line-1';
  assert.equal(calculateQuote(nested).errors[0].code, 'NESTED_INCLUSION');
  const exceed = make([[2,3],[3,4]]);
  exceed.items[1].included_in = 'line-0';
  assert.equal(calculateQuote(exceed).errors[0].code, 'CHILDREN_EXCEED_PARENT');
});

test('缺少税口径或金额依据时不自动推定', () => {
  const data = make([[1,2]]);
  delete data.tax_basis;
  assert.equal(calculateQuote(data).errors[0].code, 'TAX_BASIS_REQUIRED');
  const data2 = make([[1,2]]);
  delete data2.items[0].price_basis;
  assert.equal(calculateQuote(data2).errors[0].code, 'PRICE_BASIS_REQUIRED');
});

test('毛利参数互斥且毛利率不能达到100%', () => {
  assert.equal(calculateQuote(make([[1,2]], { price_type: 'cost', target_margin: 1 })).errors[0].code, 'INVALID_MARGIN');
  assert.equal(calculateQuote(make([[1,2]], { price_type: 'cost', target_margin: 0.2, markup_rate: 0.2 })).errors[0].code, 'CONFLICTING_PRICING');
});

test('建议金额超出区间时保留计算结果并报错', () => {
  const out = calculateQuote(make([[10,20]], { recommended_budget: 30 }));
  assert.equal(out.ok, false);
  assert.equal(out.errors[0].code, 'RECOMMENDATION_OUTSIDE_RANGE');
  assert.deepEqual(out.effective_total, { low: '10', high: '20' });
});

test('普通国内软件项目不会自动加入跨境、税费或其他加价', () => {
  const out = calculateQuote(make([[4,8],[2,3]], { tax_basis: 'to_confirm' }));
  assert.equal(out.ok, true);
  assert.deepEqual(out.effective_total, { low: '6', high: '11' });
  assert.equal(out.items.length, 2);
  assert.equal(out.applied_rate, null);
});

test('CLI通过标准输入计算；错误声明用退出码2返回正确合计', () => {
  const script = new URL('../scripts/quote-math.mjs', import.meta.url);
  const correct = spawnSync(process.execPath, [script.pathname, '-'], { input: JSON.stringify(make([[10,20]])), encoding: 'utf8' });
  assert.equal(correct.status, 0, correct.stderr);
  assert.equal(JSON.parse(correct.stdout).effective_total.high, '20');
  const wrong = spawnSync(process.execPath, [script.pathname, '-'], { input: JSON.stringify(make([[10,20]], { claimed_total: { low: 10, high: 19 } })), encoding: 'utf8' });
  assert.equal(wrong.status, 2);
  assert.equal(JSON.parse(wrong.stdout).effective_total.high, '20');
  const malformed = spawnSync(process.execPath, [script.pathname, '-'], { input: '{invalid', encoding: 'utf8' });
  assert.equal(malformed.status, 2);
  assert.equal(JSON.parse(malformed.stdout).errors[0].code, 'INPUT_READ_ERROR');
});
