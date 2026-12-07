# 特殊情况报价因素

这些是条件因素，不是每个项目的费用清单。只有当前需求或用户明确提到时才启用。每个因素记录：触发事实、增加的工作、是否已包含、待确认条件。没有证据的可能性只作内部假设，不自动显示给客户或加价。

| 因素 | 触发事实 | 评估内容 |
| --- | --- | --- |
| 跨境交付 | 国外现场、设备出口/进口、境外驻场或跨境数据访问 | 运输保险、清关、型号合规、当地施工、人员资格、税费、结算、数据访问、质保 |
| 特殊现场环境 | 明确高压清洗、腐蚀、低温、防爆、粉尘等 | 相应设备和安装防护、维护条件、现场测试；仅有行业名称还不足以确定全部要求 |
| 多现场或异地 | 多站点、多城市、固定驻场要求 | 实际地点数、部署复制、交通、现场人日、远程条件 |
| 赶工或特定窗口 | 明确期限且短于经评估的正常周期，或只能夜间/停产施工 | 可并行工作、加班/协调支出、关键路径；不要默认固定加价比例 |
| 高不确定性接口 | 老旧或私有协议、缺文档、不可用测试环境 | 勘查、适配、验证、设备方支持；常规接口仍留在基础预算 |
| AI研发不确定性 | 新颖行为、缺数据、精细识别、严格时延或效果要求 | 数据权利、样本收集/标注、原型验证、算力、阶段验收 |
| 历史数据治理 | 明确迁移、清洗、去重、纸质/OCR、语义统一 | 数据体量与质量、人工复核、映射规则、迁移回退 |
| 专项服务与合规 | 明确24×7、极短恢复、专项认证/审计、敏感数据要求 | 备件、服务覆盖、证据及责任；不能把行业常规笼统放大成额外合规包 |

## 计算与表达

- 先查基础预算是否已覆盖。一个费用只计一次；子项使用 included_in 标记所属顶层项。
- 不用“国家×倍数”“医院加价20%”等无依据系数。
- 能估工时/采购就分项估；不能估的明确暂估假设或待核范围。
- 压缩范围或服务等级需要明确写出改变，不暗中删去已答应的内容。
- 客户简讯只保留对价格有实质影响的1—2句。普通国内软件项目不出现本文件内容。

## 跨境分支（仅当触发）

按实际项目所在地判断；境外纯软件远程交付不自动加入设备运输、RCM、当地布线或两人两次出差。

分别明确：供货方、进口方、适用的合规责任方、现场施工方、数据控制/处理职责、税费缴付和合同币种。不要默认全部由客户承担，也不要无依据承诺我方可以办理所有事务。

原始视频、位置记录等按客户确认的部署环境和授权处理；远程可看数据不等于默认允许跨境训练、标注或再使用。引用具体法规、税率、签证等事实前，核查当前官方资料。

### 澳大利亚查询入口（线索，不是固定法律结论或费率库）

维护日期：2026-12-07。每次涉及具体规则时重新核查适用性和现行版本。

- 设备供应和标签：ACMA https://www.acma.gov.au/know-what-you-must-do
- 责任供应商：ACMA https://www.acma.gov.au/step-4-register-responsible-supplier
- 电气设备范围：EESS https://www.eess.gov.au/equipment/not-in-scope/
- 进口税：ABF https://www.abf.gov.au/importing-exporting-and-manufacturing/importing/cost-of-importing-goods/gst-and-other-taxes
- 企业进口：ATO https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/in-detail/rules-for-specific-transactions/international-transactions/gst-and-imported-goods
- 当地布线：ACMA https://www.acma.gov.au/cabling-provider-rules
- 现场活动签证：Home Affairs https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/visitor-600/business-visitor-stream
- 员工监控：OAIC https://www.oaic.gov.au/privacy/your-privacy-rights/surveillance-and-monitoring/workplace-monitoring-and-surveillance
- 跨境个人信息：OAIC https://www.oaic.gov.au/privacy/australian-privacy-principles/australian-privacy-principles-guidelines/chapter-8-app-8-cross-border-disclosure-of-personal-information

未取得核价时不要写“RCM固定6—9万”。不要对整个软硬件合同统一乘进口税率，也不要因未来可能抵扣就删除当期税费付款需求。不要把商务访客签证默认用于安装调试。AAWCS等行业认证仅在实际适用并确认后评估。
