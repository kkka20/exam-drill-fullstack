import html
import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from settings import database_config
import pymysql


DOCS = ROOT / "docs"
DIAGRAMS = DOCS / "diagrams"
TABLES = ["users", "question_banks", "questions", "question_options", "answer_records", "user_question_states"]
NAMES = {"users": "用户表", "question_banks": "题库表", "questions": "题目表",
         "question_options": "选项表", "answer_records": "作答记录表", "user_question_states": "学习状态表"}


def font(size, bold=False):
    return ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc" if bold else "C:/Windows/Fonts/msyh.ttc", size)


def box(draw, bounds, title, lines):
    left, top, right, bottom = bounds
    draw.rounded_rectangle(bounds, radius=16, fill="white", outline="#9eb9ab", width=2)
    draw.rounded_rectangle((left + 1, top + 1, right - 1, top + 62), radius=15, fill="#e6f2ea")
    draw.text((left + 18, top + 14), title, font=font(24, True), fill="#174e3b")
    for position, line in enumerate(lines):
        draw.text((left + 18, top + 82 + position * 35), line, font=font(21), fill="#304c40")


def relation(draw, points, label, at):
    draw.line(points, fill="#557d69", width=3, joint="curve")
    start, second = points[:2]
    end, before = points[-1], points[-2]
    if start[0] == second[0]:
        draw.line((start[0] - 9, start[1] + 13, start[0] + 9, start[1] + 13), fill="#557d69", width=3)
    else:
        draw.line((start[0] + 13, start[1] - 9, start[0] + 13, start[1] + 9), fill="#557d69", width=3)
    if end[0] == before[0]:
        direction = -1 if end[1] > before[1] else 1
        for shift in (-10, 0, 10):
            draw.line((end[0] + shift, end[1], end[0], end[1] + direction * 21), fill="#557d69", width=3)
    else:
        direction = -1 if end[0] > before[0] else 1
        for shift in (-10, 0, 10):
            draw.line((end[0], end[1] + shift, end[0] + direction * 21, end[1]), fill="#557d69", width=3)
    bounds = draw.textbbox(at, label, font=font(20))
    draw.rectangle((bounds[0] - 7, bounds[1] - 5, bounds[2] + 7, bounds[3] + 5), fill="#f7faf7")
    draw.text(at, label, font=font(20), fill="#416451")


def diagrams():
    DIAGRAMS.mkdir(parents=True, exist_ok=True)
    image = Image.new("RGB", (1660, 1170), "#f7faf7")
    draw = ImageDraw.Draw(image)
    draw.text((55, 25), "刷题宝典数据库 E-R 图", font=font(33, True), fill="#174e3b")
    nodes = [
        ((55, 115, 465, 365), "users 用户", ["PK  id", "username  [UNIQUE]", "password_hash / role"]),
        ((625, 115, 1035, 365), "question_banks 题库", ["PK  id", "FK  created_by → users.id", "name / status / description", "visibility  [shared / private]"]),
        ((1195, 115, 1605, 400), "questions 题目", ["PK  id", "FK  bank_id → question_banks.id", "type / question / answer", "analysis / status / version"]),
        ((55, 800, 465, 1080), "user_question_states 状态", ["PK  id    FK  user_id / question_id", "UNIQUE(user_id, question_id)", "is_wrong / is_bookmarked", "is_mastered / draft"]),
        ((625, 800, 1035, 1080), "answer_records 作答历史", ["PK  id    FK  user_id / question_id", "UNIQUE(user_id, request_id)", "submitted_answer / is_correct", "question_snapshot / submitted_at"]),
        ((1195, 800, 1605, 1080), "question_options 选项", ["PK  id", "FK  question_id → questions.id", "option_label / content / is_correct", "UNIQUE(question_id, option_label)"]),
    ]
    for bounds, title, lines in nodes:
        box(draw, bounds, title, lines)
    relation(draw, [(465, 205), (625, 205)], "创建 1:N", (493, 167))
    relation(draw, [(1035, 205), (1195, 205)], "包含 1:N", (1064, 167))
    relation(draw, [(1535, 400), (1535, 800)], "包含选项 1:N", (1450, 589))
    relation(draw, [(170, 365), (170, 800)], "当前状态 1:N", (80, 570))
    relation(draw, [(360, 365), (360, 475), (730, 475), (730, 800)], "提交作答 1:N", (459, 438))
    relation(draw, [(1280, 400), (1280, 655), (925, 655), (925, 800)], "历史归属 1:N", (1063, 617))
    relation(draw, [(1390, 400), (1390, 565), (360, 565), (360, 800)], "题目状态 1:N", (916, 526))
    draw.text((55, 1120), "六个实体，七条外键。直线单端为一，分叉端为多；全部外键类型与主键保持 BIGINT 一致。", font=font(22), fill="#5c7164")
    image.save(DIAGRAMS / "er.png")
    mermaid = """erDiagram
    users ||--o{ question_banks : creates
    question_banks ||--o{ questions : contains
    questions ||--o{ question_options : has
    users ||--o{ answer_records : submits
    questions ||--o{ answer_records : receives
    users ||--o{ user_question_states : owns
    questions ||--o{ user_question_states : tracks
    question_banks {
        BIGINT id PK
        BIGINT created_by FK
        VARCHAR visibility "shared/private"
    }
"""
    (DIAGRAMS / "er.mmd").write_text(mermaid, encoding="utf-8")
    image = Image.new("RGB", (1600, 760), "#f7faf7")
    draw = ImageDraw.Draw(image)
    box(draw, (510, 35, 1090, 180), "题库管理与学生刷题系统", ["统一会话 / 角色鉴权 / MySQL 数据访问"])
    box(draw, (110, 265, 700, 425), "管理员 admin", ["维护共享题库，查看共享练习统计"])
    box(draw, (900, 265, 1490, 425), "学生 student", ["练习共享题库，导入并维护私有题库"])
    draw.line([(800, 180), (800, 220), (405, 220), (405, 265)], fill="#557d69", width=3)
    draw.line([(800, 220), (1195, 220), (1195, 265)], fill="#557d69", width=3)
    left = ["题库增删改查 / 发布草稿", "题目增删改查 / 版本停用", "文件导入预览 / 全体统计"]
    right = ["私有题库导入维护 / 仅本人可见", "顺序随机练习 / 草稿标记错题", "个人历史 / 条件查询与统计"]
    for position, (first, second) in enumerate(zip(left, right)):
        top = 465 + position * 86
        draw.rounded_rectangle((110, top, 700, top + 62), radius=12, fill="white", outline="#b9cdbf", width=2)
        draw.rounded_rectangle((900, top, 1490, top + 62), radius=12, fill="white", outline="#b9cdbf", width=2)
        draw.text((135, top + 15), first, font=font(25), fill="#315541")
        draw.text((925, top + 15), second, font=font(25), fill="#315541")
    image.save(DIAGRAMS / "functions.png")


def dictionary():
    connection = pymysql.connect(**database_config(), cursorclass=pymysql.cursors.DictCursor)
    parts = []
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME "
                           "FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=%s "
                           "AND REFERENCED_TABLE_NAME IS NOT NULL", (database_config()["database"],))
            references = {(row["TABLE_NAME"], row["COLUMN_NAME"]):
                          row["REFERENCED_TABLE_NAME"] + "." + row["REFERENCED_COLUMN_NAME"] for row in cursor.fetchall()}
            for table in TABLES:
                cursor.execute("SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_KEY,COLUMN_DEFAULT,COLUMN_COMMENT "
                               "FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=%s AND TABLE_NAME=%s "
                               "ORDER BY ORDINAL_POSITION", (database_config()["database"], table))
                parts.append(f"### {table}：{NAMES[table]}\n\n| 字段 | 数据类型 | 可空 | 键或引用 | 默认值 | 字段含义 |\n| --- | --- | --- | --- | --- | --- |")
                for row in cursor.fetchall():
                    key = "PK" if row["COLUMN_KEY"] == "PRI" else "UNIQUE" if row["COLUMN_KEY"] == "UNI" else ""
                    if (table, row["COLUMN_NAME"]) in references:
                        key = "FK → " + references[table, row["COLUMN_NAME"]]
                    default = "无" if row["COLUMN_DEFAULT"] is None else str(row["COLUMN_DEFAULT"])
                    if row["COLUMN_NAME"] == "id":
                        default = "自增"
                    parts.append("| " + " | ".join([row["COLUMN_NAME"], row["COLUMN_TYPE"],
                                                       "是" if row["IS_NULLABLE"] == "YES" else "否",
                                                       key or "—", default, row["COLUMN_COMMENT"]]) + " |")
                parts.append("")
    finally:
        connection.close()
    result = "\n".join(parts)
    design = "# 数据库设计与数据字典\n\n六张表、七条外键。此文件从实际 MySQL 表结构生成。\n\n![数据库 E-R 图](diagrams/er.png)\n\n" + result
    design += "\n## 复合唯一约束\n\n- question_options(question_id, option_label)：每题选项字母唯一。\n- answer_records(user_id, request_id)：提交幂等。\n- user_question_states(user_id, question_id)：每用户每题一份当前状态。\n\n## 其他约束与语义\n\n选择题正确答案存选项表，不在题目表重复；作答快照保留提交时内容，属于历史凭据。主键、外键、非空、唯一、默认值及 CHECK 约束参见 backend/schema.sql。\n"
    (DOCS / "数据库设计.md").write_text(design, encoding="utf-8")
    return result


def set_font(style, size):
    style.font.name = "Times New Roman"
    style.font.size = Pt(size)
    style.font.color.rgb = RGBColor(0, 0, 0)
    style.element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), "宋体")


def build_report():
    diagrams()
    data_dictionary = dictionary()
    source = (ROOT / "scripts" / "report_template.md").read_text(encoding="utf-8").replace("{{DATA_DICTIONARY}}", data_dictionary)
    document = Document()
    section = document.sections[0]
    section.page_width, section.page_height = Inches(8.5), Inches(11)
    section.top_margin = section.bottom_margin = Inches(0.85)
    section.left_margin = section.right_margin = Inches(0.8)
    for name, size in (("Normal", 11), ("Title", 19), ("Heading 1", 16), ("Heading 2", 13), ("Heading 3", 12)):
        set_font(document.styles[name], size)
    normal = document.styles["Normal"].paragraph_format
    normal.line_spacing = 1.15
    normal.space_after = Pt(6)
    title_border = document.styles["Title"].element.find(".//" + qn("w:pBdr"))
    if title_border is not None:
        title_border.getparent().remove(title_border)
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer.add_run("项目综合实训2  ·  ")
    page = OxmlElement("w:fldSimple")
    page.set(qn("w:instr"), "PAGE")
    footer._p.append(page)
    parts = []
    lines = source.splitlines()
    position = 0
    cover = True
    while position < len(lines):
        line = lines[position].strip()
        position += 1
        if not line:
            continue
        if line.startswith("# "):
            paragraph = document.add_paragraph(line[2:], "Title")
            paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            paragraph.paragraph_format.space_before = Pt(95)
            paragraph.paragraph_format.space_after = Pt(45)
            parts.append("<h1>" + html.escape(line[2:]) + "</h1>")
        elif line.startswith("## "):
            if cover:
                document.add_page_break()
                cover = False
            document.add_heading(line[3:], 1)
            parts.append("<h2>" + html.escape(line[3:]) + "</h2>")
        elif line.startswith("### "):
            document.add_heading(line[4:], 2)
            parts.append("<h3>" + html.escape(line[4:]) + "</h3>")
        elif line.startswith("| "):
            table_lines = [line]
            while position < len(lines) and lines[position].strip().startswith("|"):
                table_lines.append(lines[position].strip())
                position += 1
            rows = [[cell.strip() for cell in row.strip("|").split("|")] for row in table_lines]
            rows = [row for row in rows if not all(re.fullmatch(r"[-: ]+", cell) for cell in row)]
            table = document.add_table(rows=1, cols=len(rows[0]))
            table.style = "Table Grid"
            table.autofit = False
            widths = [1.17, 0.92, 0.37, 1.72, 1.10, 1.62] if len(rows[0]) == 6 else [1.2, 5.7]
            for column, width in zip(table.columns, widths):
                column.width = Inches(width)
            parts.append("<table>")
            for row_index, values in enumerate(rows):
                cells = table.rows[0].cells if row_index == 0 else table.add_row().cells
                parts.append("<tr>" + "".join(("<th>" if row_index == 0 else "<td>") + html.escape(value) + ("</th>" if row_index == 0 else "</td>") for value in values) + "</tr>")
                for cell, value, width in zip(cells, values, widths):
                    cell.width = Inches(width)
                    cell.text = value
                    for paragraph in cell.paragraphs:
                        paragraph.paragraph_format.space_after = Pt(3)
                        paragraph.paragraph_format.space_before = Pt(3)
                        for run in paragraph.runs:
                            run.font.size = Pt(9 if len(values) == 6 else 10)
                            run.bold = row_index == 0
                    if row_index == 0:
                        shade = OxmlElement("w:shd")
                        shade.set(qn("w:fill"), "ECEFEC")
                        cell._tc.get_or_add_tcPr().append(shade)
                properties = cells[0]._tc.getparent().get_or_add_trPr()
                properties.append(OxmlElement("w:cantSplit"))
                if row_index == 0:
                    properties.append(OxmlElement("w:tblHeader"))
            parts.append("</table>")
            document.add_paragraph()
        elif line.startswith("!["):
            match = re.fullmatch(r"!\[(.*?)\]\((.*?)\)", line)
            caption, path = match.groups()
            target = DOCS / path
            with Image.open(target) as picture:
                width, height = picture.size
            display_width = min(6.6, 3.75 * width / height)
            paragraph = document.add_paragraph()
            paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            paragraph.paragraph_format.keep_with_next = True
            paragraph.add_run().add_picture(str(target), width=Inches(display_width))
            paragraph = document.add_paragraph(caption)
            paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            paragraph.paragraph_format.space_after = Pt(12)
            for run in paragraph.runs:
                run.font.size = Pt(10)
            parts.append(f'<figure><img src="{html.escape(path)}"><figcaption>{html.escape(caption)}</figcaption></figure>')
        else:
            paragraph = document.add_paragraph(line)
            if cover:
                paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
                paragraph.paragraph_format.space_after = Pt(25)
                for run in paragraph.runs:
                    run.font.size = Pt(14)
            parts.append("<p>" + html.escape(line) + "</p>")
    document.save(DOCS / "实训报告.docx")
    stylesheet = "body{max-width:920px;margin:40px auto;color:#17261c;font:16px/1.8 'Microsoft YaHei',sans-serif;padding:0 25px}h1{text-align:center;font-size:27px;margin:60px 0}h2{margin-top:36px}h3{margin-top:24px}table{width:100%;border-collapse:collapse;font-size:12px}td,th{border:1px solid #ced8d0;padding:7px;text-align:left;overflow-wrap:anywhere}th{background:#f0f4f0}figure{text-align:center;margin:24px 0;break-inside:avoid}img{max-width:100%;max-height:600px}figcaption{font-size:13px;color:#536556}p{white-space:pre-wrap}thead{display:table-header-group}@media print{body{max-width:none;margin:0;font-size:11pt}h2,h3{break-after:avoid}table{font-size:9pt}img{max-height:85mm}tr{break-inside:avoid}}"
    (DOCS / "实训报告.html").write_text('<!DOCTYPE html><html lang="zh-CN"><meta charset="UTF-8"><title>项目综合实训2 实习报告</title><style>' + stylesheet + "</style><body>" + "\n".join(parts) + "</body></html>", encoding="utf-8")
    (DOCS / "实训报告.md").write_text(source, encoding="utf-8")
    print("已生成数据库数据字典、两张设计图、Word 报告及 HTML 预览。")


if __name__ == "__main__":
    build_report()
