# 报价计算输入与输出

脚本：`scripts/quote-math.mjs`。需要Node.js 20及以上，可从文件或stdin读取不超过1MiB的JSON。脚本只算已提供数字，不查价、不生成工作量、不自动加特殊因素或税费。

## 最小示例

```json
{
  "currency": "CNY",
  "unit": "万元",
  "tax_basis": "exclusive",
  "price_type": "sales",
  "items": [
    {"id":"software","name":"约定软件功能","low":20,"high":30,"price_basis":"engineering_assumption"},
    {"id":"implementation","name":"实施培训","low":3,"high":5,"price_basis":"engineering_assumption"}
  ],
  "claimed_total": {"low":23,"high":35},
  "recommended_budget": 28
}
```

数字只是格式示例，不是软件市场参考价。

## 字段

| 字段 | 含义 |
| --- | --- |
| currency | ISO币种代码，默认CNY；本工具不换汇 |
| unit | “元”或“万元”，默认万元；对应所选币种的基本单位或其一万倍 |
| tax_basis | 必填 exclusive未税、inclusive含税或to_confirm待确认；不自动计算税 |
| price_type | 必填 sales销售报价或cost内部成本 |
| items | 1—500项，每项id/name/low/high/price_basis必填 |
| price_basis | supplier_quote、user_provided、historical_reference、engineering_assumption |
| evidence | 可核对的报价单、日期、用户提供说明或历史案例依据；供应商价缺证据时提示 |
| included_in | 某项已包含在另一顶层项中时填写父项id，防止重复加总；不支持多层嵌套 |
| charge_key | 同一收费的稳定标识；顶层重复时拒绝计算 |
| target_margin | 可选目标毛利率，例如0.25；只能用于cost，销售价=成本/(1-毛利率) |
| markup_rate | 可选成本加成率，例如0.25；只能用于cost，不能和target_margin同时使用 |
| claimed_total | 可选声明总价；与精确计算结果不一致时返回错误及正确合计 |
| recommended_budget | 可选沟通金额，必须处于有效总价区间内 |

分项可携带currency/unit/tax_basis/price_type，但必须与顶层相同。其他业务字段可由模型另行维护，脚本不会推断其含义。特别是special_factors只作为背景，不会自动增加任何费用。

low/high支持普通十进制数或字符串，不接受负数、逗号、货币符号或指数形式。以元计最多2位小数，以万元计最多6位小数；统一保留到基础货币单位的百分之一。极大数字请用字符串。最终合计也返回十进制字符串。

## 已含明细

若“现场实施10—15万”已经包含“差旅3—5万”，把差旅行设置为`included_in: "现场实施行的id"`，差旅不会再次相加。各子项上下限合计不得超过父项对应区间。同一费用不同命名造成的重复仍需人工判断，不能声称脚本可识别全部语义重复。

## 输出

`base_total`为顶层分项和；`sales_total`为销售金额（成本没有定价参数时为null）；`effective_total`为当前有效金额；`total_basis`明确cost/sales。`warnings`提示依据、税口径等限制，`errors`表示结构或合计问题。

CLI成功返回0，错误返回2。声明合计错误时仍返回正确总额。不要只看stdout有内容就视为校验通过，必须核对`ok`及退出码。

毛利换算出现不足一分时，低值向下、高值向上取整。80万元成本按25%毛利测算约106.666666—106.666667万元；展示可写“约106.67万元”，但这属于呈现取整，不应把取整后的数字作为精确claimed_total重新校验。

## 安全使用

将预算JSON写入当前授权工作区的临时文件后传路径，或使用stdin。不要拼接客户原文执行shell；不要用`eval`。输出只验证算术与结构，不验证行情、法规、税率、设备性能、供应商真实性或交付能力。
