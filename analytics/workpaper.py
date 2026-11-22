"""Excel workpaper: what an auditor files with the engagement, not a screenshot of a dashboard."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from openpyxl import Workbook
from openpyxl.chart import BarChart, LineChart, Reference
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from .controls import Finding
from .db import LOCAL_TZ, from_ms

INK = "1F2A44"
RULE = Side(style="thin", color="C9CED6")
HEAD_FILL = PatternFill("solid", fgColor="EEF1F5")
SEVERITY_FILL = {"HIGH": "F8D7D3", "MEDIUM": "FBEACB", "LOW": "E3E8EF"}


def _header(ws, row: int, labels: list[str]) -> None:
    for col, label in enumerate(labels, start=1):
        cell = ws.cell(row=row, column=col, value=label)
        cell.font = Font(bold=True, color=INK)
        cell.fill = HEAD_FILL
        cell.border = Border(bottom=RULE)
    ws.freeze_panes = ws.cell(row=row + 1, column=1)


def _widths(ws, widths: list[int]) -> None:
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w


def write(path: Path, findings: list[Finding], summary: dict[str, Any], db_file: str) -> Path:
    wb = Workbook()
    ws = wb.active
    ws.title = "Summary"
    now = datetime.now(timezone.utc).astimezone(LOCAL_TZ)
    pop = summary["population"]
    period = ""
    if pop["from"] and pop["to"]:
        period = f"{from_ms(pop['from']).date()} to {from_ms(pop['to']).date()}"
    lines = [
        ("FlowControl: control analytics workpaper", None),
        ("Prepared", now.strftime("%Y-%m-%d %H:%M (Casablanca)")),
        ("Source database", db_file),
        ("Population", f"{pop['documents']:,} requests, {pop['amount']:,} MAD"),
        ("Period", period),
        ("Audit trail", ("intact" if summary["auditChain"]["valid"] else "BROKEN")
         + f", {summary['auditChain']['events']} events re-hashed independently"),
        ("Latest chain hash", summary["auditChain"]["latestHash"] or "-"),
    ]
    for i, (k, v) in enumerate(lines, start=1):
        ws.cell(row=i, column=1, value=k).font = Font(bold=(i == 1), size=14 if i == 1 else 11, color=INK)
        if v is not None:
            ws.cell(row=i, column=2, value=v)
    start = len(lines) + 2
    _header(ws, start, ["Test", "Title", "Severity", "Engine", "Findings", "Rationale", "Reviewer", "Conclusion"])
    for r, t in enumerate(summary["tests"], start=start + 1):
        values = [t["code"], t["title"], t["severity"], t["engine"].upper(), t["findings"], t["why"], "", ""]
        for c, v in enumerate(values, start=1):
            cell = ws.cell(row=r, column=c, value=v)
            cell.alignment = Alignment(vertical="top", wrap_text=c in (2, 6))
        if t["findings"]:
            ws.cell(row=r, column=3).fill = PatternFill("solid", fgColor=SEVERITY_FILL.get(t["severity"], "FFFFFF"))
    _widths(ws, [28, 44, 10, 8, 9, 70, 14, 30])

    by_test: dict[str, list[Finding]] = {}
    for f in findings:
        by_test.setdefault(f.test, []).append(f)
    for t in summary["tests"]:
        items = by_test.get(t["code"])
        if not items:
            continue
        sheet = wb.create_sheet(t["code"][:31])
        sheet.cell(row=1, column=1, value=t["title"]).font = Font(bold=True, size=12, color=INK)
        sheet.cell(row=2, column=1, value=t["why"]).alignment = Alignment(wrap_text=True)
        sheet.merge_cells(start_row=2, start_column=1, end_row=2, end_column=6)
        sheet.row_dimensions[2].height = 45
        _header(sheet, 4, ["Reference", "Group", "Amount (MAD)", "Score", "Finding", "Follow-up"])
        for r, f in enumerate(sorted(items, key=lambda x: (x.group_key or "", -x.score)), start=5):
            sheet.cell(row=r, column=1, value=f.reference or "-")
            sheet.cell(row=r, column=2, value=f.group_key)
            amount = sheet.cell(row=r, column=3, value=f.amount)
            amount.number_format = "#,##0"
            score = sheet.cell(row=r, column=4, value=round(f.score, 2))
            score.number_format = "0.00"
            sheet.cell(row=r, column=5, value=f.message).alignment = Alignment(wrap_text=True, vertical="top")
        _widths(sheet, [17, 26, 14, 8, 80, 30])

    _benford_sheet(wb, summary["benford"])
    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)
    return path


def _benford_sheet(wb: Workbook, benford: dict[str, Any]) -> None:
    ws = wb.create_sheet("Benford")
    first, two = benford["firstDigit"], benford["firstTwoDigits"]
    ws.cell(row=1, column=1, value="Benford's law").font = Font(bold=True, size=12, color=INK)
    ws.cell(row=2, column=1, value=(
        f"First digit: n = {first['n']}, MAD = {first['mad']:.4f} ({first['conformity']}), "
        f"chi2 = {first['chi2']:.1f} on {first['dof']} df"))
    ws.cell(row=3, column=1, value=(
        f"First two digits: MAD = {two['mad']:.5f} ({two['conformity']}), chi2 = {two['chi2']:.1f} on {two['dof']} df"))
    ws.cell(row=4, column=1, value="Conformity ranges: Nigrini (2012), mean absolute deviation.")
    _header(ws, 6, ["First digit", "Count", "Actual", "Benford", "z"])
    for r, row in enumerate(first["rows"], start=7):
        ws.cell(row=r, column=1, value=row["digit"])
        ws.cell(row=r, column=2, value=row["count"])
        ws.cell(row=r, column=3, value=row["actual"]).number_format = "0.0%"
        ws.cell(row=r, column=4, value=row["expected"]).number_format = "0.0%"
        ws.cell(row=r, column=5, value=round(row["z"], 2))
    chart = BarChart()
    chart.title = "First digit: actual vs Benford"
    chart.y_axis.numFmt = "0%"
    chart.add_data(Reference(ws, min_col=3, min_row=6, max_row=15), titles_from_data=True)
    chart.set_categories(Reference(ws, min_col=1, min_row=7, max_row=15))
    expected = LineChart()
    expected.add_data(Reference(ws, min_col=4, min_row=6, max_row=15), titles_from_data=True)
    chart += expected
    chart.height, chart.width = 8, 16
    ws.add_chart(chart, "G6")

    start = 18
    _header(ws, start, ["First two digits", "Count", "Actual", "Benford", "z"])
    ws.freeze_panes = None
    for r, row in enumerate(two["rows"], start=start + 1):
        ws.cell(row=r, column=1, value=row["digit"])
        ws.cell(row=r, column=2, value=row["count"])
        ws.cell(row=r, column=3, value=row["actual"]).number_format = "0.00%"
        ws.cell(row=r, column=4, value=row["expected"]).number_format = "0.00%"
        z = ws.cell(row=r, column=5, value=round(row["z"], 2))
        if row["z"] > 2.57 and row["actual"] > row["expected"]:
            z.fill = PatternFill("solid", fgColor=SEVERITY_FILL["HIGH"])
    _widths(ws, [16, 8, 9, 9, 8])
