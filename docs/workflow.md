# 协作流程

以下示例假设项目已经初始化，任务号尚未使用。署名、文件、测试结果均为演示。实际操作须由对应参与者完成，并如实填写结果。

## 1. 建单与认领

```powershell
awb list
awb new T101 -u Morgan --title "导入空行处理" -m "忽略空行并保留原始行号" -f src/parser.py -f tests/test_parser.py
awb claim T101 -r 1 -u Ada -m "先检查空输入"
awb pulse T101 -r 2 -u Ada -m "已补空行用例" --next "执行回归测试"
```

编号由 T 或 W 加 3 到 8 位数字组成，可追加短横线和大写字母数字后缀。`-f` 可重复，每次变更范围需提供完整清单。未认领任务可以先排队。认领时校验文件与父子目录冲突。

`--after T101` 要求前置成果通过核验后才能认领。`--join T101` 允许先准备，提交前再核验前置。执行 `awb plan T101` 可查看等待条件。L1 自检归档需经独立抽查才属于已验证成果。

## 2. 接续和讨论

```powershell
awb handoff T101
awb show T101
awb inbox T101
awb discuss T101 -r 2 --seq 1 -u Quinn --topic "边界" -m "建议覆盖连续空行" --next "核对输出行号"
awb discussion T101
```

正式版本 `-r` 与活动序号 `--seq` 分开计数。每次写入前核对最新版本。讨论不转移负责人或授予改写权限。收到暂停后停止相关工作。补证用 `reply`，需要人工判断用 `escalate` 并写清 `--impact` 和 `--advice`。

## 3. 提交和独立核验

完成实际修改并运行测试后，执行者登记交付。下面两条核验命令由独立复核者执行。

```powershell
awb submit T101 -r 2 -u Ada -m "保留原始行号" --test "空输入和连续空行通过" --version v1 --evidence tests/test_parser.py
awb take T101 -r 3 -u Bob -m "独立复测"
awb accept T101 -r 4 -u Bob -m "核对完毕" --method "重跑测试并抽查数据" --evidence tests/test_parser.py --major 0 --minor 0
```

| 等级 | 完成条件 |
| --- | --- |
| L1 | 自检归档，可由另一人抽查 |
| L2 | 独立核验。创建时加 `--human` 可追加终审 |
| L3 | 需要版本和证据，独立核验通过后归档 |
| L4 | 另需专项方向和边界核查，最后由人终审 |

如果发现问题，复核者在 r4 改用以下命令退修。保留确实通过的部分及其证据。

```powershell
awb return T101 -r 4 -u Bob -m "修复行号偏移" --method "复测" --evidence tests/test_parser.py --major 0 --minor 1 --issue "新增|连续空行后行号偏移，请复测" --passed "空输入用例通过"
```

整改后再次提交时，局部修改可加 `--change local --impact "影响行号计算"`。公共改动和正式发布分别使用 `shared` 和 `release`。用 `--dep-file` 声明只读依赖。系统比较上次提交的文件摘要，缺少基线、缺少通过项或依赖变化时建议全面核验。增量建议不等于验收。提交后内容变化会阻止通过。

同一个问题再次出现时用 `--issue "遗留|原问题编号|复测结果"`。连续两次退修后，由独立第三人查看 `brief`，再用 `arb-take`、`arb-report` 给出意见。仲裁不代替验收。

## 4. 操作授权

执行人通过 `request` 登记对象、版本、影响和回退方案。项目负责人在本机网页核对版本和活动记录后决定。批准针对一次申请，执行前须重查范围和时限。操作后用 `record` 回填结果。风险变更需要重新申请。即使任务已通过核验，也不代表允许对外发布。
