#!/usr/bin/env node
/**
 * Deterministic quote arithmetic. No prices, taxes or special-factor uplifts
 * are invented here. All monetary arithmetic uses integer hundredths of a yuan.
 * Public amounts are returned as decimal strings in the input unit.
 */
import { readFileSync, readSync, realpathSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const UNITS = Object.freeze({ '元': 2, '万元': 6 });
const BASES = new Set(['supplier_quote', 'user_provided', 'historical_reference', 'engineering_assumption']);
const TAX_BASES = new Set(['exclusive', 'inclusive', 'to_confirm']);
const RATE_SCALE = 1_000_000n;
const INPUT_LIMIT = 1024 * 1024;
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

class QuoteInputError extends Error {
  constructor(code, field, message, details = {}) {
    super(message);
    this.issue = { code, field, message, ...details };
  }
}

function fail(code, field, message, details) {
  throw new QuoteInputError(code, field, message, details);
}

function text(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    fail('INVALID_TEXT', field, `${field} 必须为非空字符串。`);
  }
  return value.trim();
}

function decimal(value, digits, field) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    fail('INVALID_AMOUNT', field, `${field} 必须为非负十进制数字或字符串。`);
  }
  if (typeof value === 'number' && (!Number.isFinite(value) || value < 0)) {
    fail('INVALID_AMOUNT', field, `${field} 必须为有限的非负数。`);
  }
  if (typeof value === 'number' && value > Number.MAX_SAFE_INTEGER / 10 ** digits) {
    fail('UNSAFE_NUMERIC_AMOUNT', field, `${field} 数值过大，可能丢失精度；请改用十进制字符串。`);
  }
  const raw = String(value).trim();
  if (!/^\d+(?:\.\d+)?$/.test(raw)) {
    fail('INVALID_AMOUNT', field, `${field} 请使用非负普通十进制格式，不要带单位、分隔符或指数。`);
  }
  let [whole, fraction = ''] = raw.split('.');
  fraction = fraction.replace(/0+$/, '');
  if (whole.length > 30 || fraction.length > digits) {
    fail('AMOUNT_PRECISION', field, `${field} 精度过高；当前单位最多支持 ${digits} 位小数。`);
  }
  return BigInt(whole) * 10n ** BigInt(digits) + BigInt(fraction.padEnd(digits, '0') || '0');
}

function format(value, digits) {
  const scale = 10n ** BigInt(digits);
  const whole = value / scale;
  const fractional = (value % scale).toString().padStart(digits, '0').replace(/0+$/, '');
  return fractional ? `${whole}.${fractional}` : whole.toString();
}

function range(value, digits, field) {
  if (!isObject(value)) fail('INVALID_RANGE', field, `${field} 必须包含 low 和 high。`);
  const low = decimal(value.low, digits, `${field}.low`);
  const high = decimal(value.high, digits, `${field}.high`);
  if (low > high) fail('REVERSED_RANGE', field, `${field} 下限不能大于上限。`);
  return { low, high };
}

function formatRange(value, digits) {
  return value === null ? null : { low: format(value.low, digits), high: format(value.high, digits) };
}

function ceilDiv(numerator, denominator) {
  return (numerator + denominator - 1n) / denominator;
}

/**
 * @param {object} input See resources/math-input.md in the plugin package.
 * @returns {object} Validation and calculation result. Invalid input returns
 * ok:false; a claimed-total mismatch still includes the correctly computed sum.
 */
export function calculateQuote(input) {
  try {
    if (!isObject(input)) fail('INVALID_INPUT', 'input', '报价输入必须是 JSON 对象。');
    const currency = input.currency === undefined ? 'CNY' : text(input.currency, 'currency');
    if (!/^[A-Z]{3}$/.test(currency)) fail('INVALID_CURRENCY', 'currency', '币种请使用 CNY、AUD 等三位大写代码。');
    const unit = input.unit === undefined ? '万元' : input.unit;
    if (typeof unit !== 'string' || !has(UNITS, unit)) fail('INVALID_UNIT', 'unit', '金额单位仅支持“元”或“万元”。');
    const digits = UNITS[unit];
    if (!TAX_BASES.has(input.tax_basis)) fail('TAX_BASIS_REQUIRED', 'tax_basis', '请明确 exclusive、inclusive 或 to_confirm 税费口径。');
    if (!['sales', 'cost'].includes(input.price_type)) fail('PRICE_TYPE_REQUIRED', 'price_type', '请明确 sales（销售报价）或 cost（内部成本）。');
    if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 500) {
      fail('INVALID_ITEMS', 'items', 'items 必须包含 1—500 个报价分项。');
    }
    const marginPresent = has(input, 'target_margin');
    const markupPresent = has(input, 'markup_rate');
    if (marginPresent && markupPresent) fail('CONFLICTING_PRICING', 'pricing', '目标毛利率与成本加成率只能使用其中一种。');
    if (input.price_type === 'sales' && (marginPresent || markupPresent)) {
      fail('DOUBLE_PROFIT', 'pricing', '销售报价已包含销售定价，不能再按成本公式重复增加利润。');
    }

    const warnings = [];
    const byId = new Map();
    const items = input.items.map((item, index) => {
      const field = `items[${index}]`;
      if (!isObject(item)) fail('INVALID_ITEM', field, '每个分项必须是对象。');
      const id = text(item.id, `${field}.id`);
      if (byId.has(id)) fail('DUPLICATE_ID', `${field}.id`, `分项编号 ${id} 重复。`);
      const name = text(item.name, `${field}.name`);
      const amounts = range(item, digits, field);
      if (!BASES.has(item.price_basis)) fail('PRICE_BASIS_REQUIRED', `${field}.price_basis`, '每项金额必须明确供应商报价、用户提供、历史参考或工程估算依据。');
      for (const [key, expected] of [['currency', currency], ['unit', unit], ['tax_basis', input.tax_basis], ['price_type', input.price_type]]) {
        if (has(item, key) && item[key] !== expected) {
          fail('MIXED_BASIS', `${field}.${key}`, `所有分项的 ${key} 必须一致；请先统一币种、单位、税费和价格性质。`);
        }
      }
      const normalized = {
        id, name, ...amounts, price_basis: item.price_basis,
        evidence: has(item, 'evidence') ? text(item.evidence, `${field}.evidence`) : undefined,
        included_in: has(item, 'included_in') ? text(item.included_in, `${field}.included_in`) : undefined,
        charge_key: has(item, 'charge_key') ? text(item.charge_key, `${field}.charge_key`) : undefined,
      };
      byId.set(id, normalized);
      if (item.price_basis === 'supplier_quote' && !normalized.evidence) {
        warnings.push({ code: 'SUPPLIER_EVIDENCE_MISSING', item_id: id, message: '该项标为供应商报价，但未给出可核对的报价单、日期或来源信息。' });
      }
      return normalized;
    });

    const topItems = items.filter((item) => !item.included_in);
    const children = new Map();
    const chargeKeys = new Map();
    for (const item of items) {
      if (item.included_in) {
        const parent = byId.get(item.included_in);
        if (!parent) fail('UNKNOWN_PARENT', item.id, `已包含项 ${item.id} 的父项 ${item.included_in} 不存在。`);
        if (parent.id === item.id || parent.included_in) fail('NESTED_INCLUSION', item.id, '已包含明细必须直接指向顶层分项，不能自引用、嵌套或循环。');
        const sum = children.get(parent.id) ?? { low: 0n, high: 0n };
        sum.low += item.low;
        sum.high += item.high;
        children.set(parent.id, sum);
      } else if (item.charge_key) {
        if (chargeKeys.has(item.charge_key)) {
          fail('DUPLICATE_CHARGE', item.id, `费用标识 ${item.charge_key} 在顶层重复，可能发生重复计费。`, { other_item_id: chargeKeys.get(item.charge_key) });
        }
        chargeKeys.set(item.charge_key, item.id);
      }
    }
    for (const [parentId, sum] of children) {
      const parent = byId.get(parentId);
      if (sum.low > parent.low || sum.high > parent.high) {
        fail('CHILDREN_EXCEED_PARENT', parentId, '已包含明细的下限或上限合计超过父项；请核对口径。', {
          parent: formatRange(parent, digits), children: formatRange(sum, digits),
        });
      }
    }
    if (!topItems.length) fail('NO_TOP_LEVEL_ITEMS', 'items', '至少需要一个参与合计的顶层分项。');
    const base = topItems.reduce((sum, item) => ({ low: sum.low + item.low, high: sum.high + item.high }), { low: 0n, high: 0n });
    let sales = input.price_type === 'sales' ? { ...base } : null;
    let pricingMethod = input.price_type === 'sales' ? 'sum_sales' : 'sum_cost';
    let appliedRate = null;
    if (marginPresent || markupPresent) {
      const rateName = marginPresent ? 'target_margin' : 'markup_rate';
      const rate = decimal(input[rateName], 6, rateName);
      if (marginPresent && rate >= RATE_SCALE) fail('INVALID_MARGIN', rateName, '目标毛利率必须大于等于 0 且小于 1。');
      const numeratorFactor = marginPresent ? RATE_SCALE : RATE_SCALE + rate;
      const denominator = marginPresent ? RATE_SCALE - rate : RATE_SCALE;
      sales = {
        low: base.low * numeratorFactor / denominator,
        high: ceilDiv(base.high * numeratorFactor, denominator),
      };
      pricingMethod = marginPresent ? 'cost_divided_by_one_minus_margin' : 'cost_times_one_plus_markup';
      appliedRate = { type: rateName, value: format(rate, 6) };
    }
    const effective = sales ?? base;
    const errors = [];
    let recommended = null;
    if (has(input, 'recommended_budget')) {
      recommended = decimal(input.recommended_budget, digits, 'recommended_budget');
      if (recommended < effective.low || recommended > effective.high) {
        errors.push({ code: 'RECOMMENDATION_OUTSIDE_RANGE', field: 'recommended_budget', message: '建议沟通金额必须位于计算得到的有效总价区间内。', range: formatRange(effective, digits), actual: format(recommended, digits) });
      }
    }
    let claimed = null;
    if (has(input, 'claimed_total')) {
      claimed = range(input.claimed_total, digits, 'claimed_total');
      if (claimed.low !== effective.low || claimed.high !== effective.high) {
        errors.push({ code: 'TOTAL_MISMATCH', field: 'claimed_total', message: '声明的总价与分项计算结果不一致。', expected: formatRange(effective, digits), actual: formatRange(claimed, digits) });
      }
    }
    if (input.price_type === 'cost' && sales === null) warnings.push({ code: 'COST_ONLY', message: '当前仅得到内部成本；未指定定价方式，不能将此结果直接称为销售报价。' });
    if (items.some((item) => item.price_basis === 'engineering_assumption')) warnings.push({ code: 'ENGINEERING_ESTIMATE', message: '包含工程预算假设，计算校验不等于市场价格或供应商报价核实。' });
    if (items.some((item) => item.price_basis === 'historical_reference')) warnings.push({ code: 'HISTORICAL_REFERENCE', message: '包含历史参考价；应核对日期、范围和配置，不应直接视为当前市场价。' });
    if (input.tax_basis === 'to_confirm') warnings.push({ code: 'TAX_UNCONFIRMED', message: '税费口径尚未确认；本工具不会自动加税、减税或计算进口税。' });
    if (items.some((item) => item.included_in)) warnings.push({ code: 'EMBEDDED_DETAILS_NOT_ADDED', message: 'included_in 明细已包含在父项中，仅展示一次，不再加入总价。' });
    return {
      ok: errors.length === 0,
      currency, unit, tax_basis: input.tax_basis, price_type: input.price_type,
      base_total: formatRange(base, digits),
      sales_total: formatRange(sales, digits),
      effective_total: formatRange(effective, digits),
      total_basis: sales === null ? 'cost' : 'sales',
      pricing_method: pricingMethod, applied_rate: appliedRate,
      recommended_budget: recommended === null ? null : format(recommended, digits),
      claimed_total: formatRange(claimed, digits),
      counted_item_ids: topItems.map((item) => item.id),
      embedded_item_ids: items.filter((item) => item.included_in).map((item) => item.id),
      items: items.map((item) => ({ ...item, low: format(item.low, digits), high: format(item.high, digits) })),
      rounding: '使用整数分进行运算；利润换算出现不足一分时，下限向下、上限向上取整。金额字符串使用输入单位。',
      warnings, errors,
    };
  } catch (error) {
    if (error instanceof QuoteInputError) return { ok: false, errors: [error.issue], warnings: [] };
    throw error;
  }
}

function readStdin() {
  const buffers = [];
  let size = 0;
  while (true) {
    const buffer = Buffer.alloc(64 * 1024);
    const read = readSync(0, buffer, 0, buffer.length, null);
    if (!read) break;
    size += read;
    if (size > INPUT_LIMIT) throw new Error('输入 JSON 不能超过 1 MiB。');
    buffers.push(buffer.subarray(0, read));
  }
  return Buffer.concat(buffers).toString('utf8');
}

export function main(args = process.argv.slice(2)) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    process.stdout.write('用法: node scripts/quote-math.mjs [报价.json|-]\n省略路径时从标准输入读取 JSON；校验成功返回 0，失败返回 2。\n');
    return 0;
  }
  try {
    if (args.length > 1) throw new Error('只接受一个 JSON 文件路径或 -。');
    const file = args[0] ?? '-';
    let raw;
    if (file === '-') raw = readStdin();
    else {
      const stat = statSync(file);
      if (!stat.isFile() || stat.size > INPUT_LIMIT) throw new Error('输入必须为不超过 1 MiB 的普通 JSON 文件。');
      raw = readFileSync(file, 'utf8');
    }
    let input;
    try { input = JSON.parse(raw.replace(/^\uFEFF/, '')); }
    catch { throw new Error('输入不是有效的 JSON。'); }
    const result = calculateQuote(input);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return result.ok ? 0 : 2;
  } catch (error) {
    process.stdout.write(`${JSON.stringify({ ok: false, errors: [{ code: 'INPUT_READ_ERROR', message: error.message }], warnings: [] }, null, 2)}\n`);
    return 2;
  }
}

let invokedDirectly = false;
try { invokedDirectly = Boolean(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); }
catch { /* Imported by a host without a normal argv path. */ }
if (invokedDirectly) process.exitCode = main();
